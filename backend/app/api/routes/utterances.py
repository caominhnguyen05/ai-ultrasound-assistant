import logging
import time
import uuid
from typing import Annotated

from fastapi import APIRouter, File, Form, Response, UploadFile
from fastapi.responses import FileResponse, RedirectResponse
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.ai.asr.base import ASRError, AsrResult
from app.api.deps import AsrDep, AudioStoreDep, Db, Owner, RegistryDep, SettingsDep
from app.api.schemas import InclusionRequest, SessionDetail, UtteranceOut
from app.core.errors import AppError
from app.services.extraction import rebuild_locked
from app.storage import repositories as repo
from app.storage.models import UtteranceRow
from app.storage.usage import take_daily_slot

router = APIRouter()
logger = logging.getLogger("app.utterance")

NO_SPEECH_THRESHOLD = 0.6
EXTENSIONS = {
    "audio/webm": "webm",
    "audio/mp4": "m4a",
    "audio/ogg": "ogg",
    "audio/mpeg": "mp3",
    "audio/wav": "wav",
}


def _existing(db: Db, session_id: uuid.UUID, seq: int) -> UtteranceRow | None:
    return db.scalar(
        select(UtteranceRow).where(UtteranceRow.session_id == session_id, UtteranceRow.seq == seq)
    )


@router.get(
    "/sessions/{session_id}/utterances/{utterance_id}/audio",
    response_class=Response,
    responses={
        200: {"description": "Recording from local storage"},
        307: {"description": "S3 URL"},
    },
)
def play_utterance(
    session_id: uuid.UUID, utterance_id: uuid.UUID, db: Db, store: AudioStoreDep, owner: Owner
) -> Response:
    repo.get_session_row(db, session_id, owner_sub=owner)
    row = db.scalar(
        select(UtteranceRow).where(
            UtteranceRow.session_id == session_id, UtteranceRow.id == utterance_id
        )
    )
    if row is None or row.asr_status == "pending" or row.error_code == "storage_failed":
        raise AppError("audio_not_found", "Không tìm thấy bản ghi âm.", 404)
    try:
        source = store.playback(row.audio_key)
    except FileNotFoundError:
        raise AppError("audio_not_found", "Không tìm thấy bản ghi âm.", 404) from None
    headers = {"Cache-Control": "private, no-store"}
    if isinstance(source, str):
        return RedirectResponse(source, headers=headers)
    return FileResponse(source, media_type=row.mime, headers=headers)


@router.post("/sessions/{session_id}/utterances", status_code=201, response_model=UtteranceOut)
def upload_utterance(
    session_id: uuid.UUID,
    seq: Annotated[int, Form(ge=1)],
    audio: Annotated[UploadFile, File()],
    response: Response,
    db: Db,
    asr: AsrDep,
    store: AudioStoreDep,
    settings: SettingsDep,
    owner: Owner,
) -> UtteranceOut:
    repo.get_session_row(db, session_id, owner_sub=owner)
    if (row := _existing(db, session_id, seq)) is not None:
        response.status_code = 200
        return repo.utterance_out(row)

    mime = (audio.content_type or "").split(";")[0].strip().lower()
    ext = EXTENSIONS.get(mime)
    if ext is None:
        raise AppError("unsupported_audio", "Định dạng ghi âm không được hỗ trợ.", 415)
    data = audio.file.read(settings.max_audio_bytes + 1)
    if not data:
        raise AppError("audio_empty", "Tệp ghi âm trống.", 422)
    if len(data) > settings.max_audio_bytes:
        raise AppError("audio_too_large", "Tệp ghi âm quá lớn.", 413)

    if not take_daily_slot(db, repo.today_vn(), settings.daily_utterance_cap):
        raise AppError(
            "daily_cap_reached",
            "Đã đạt giới hạn số lượt ghi âm trong ngày. Vui lòng thử lại vào ngày mai.",
            429,
        )

    utterance_id = uuid.uuid4()
    key = f"sessions/{session_id}/utterances/{utterance_id}.{ext}"
    row = UtteranceRow(
        id=utterance_id,
        session_id=session_id,
        seq=seq,
        audio_key=key,
        mime=mime,
        asr_status="pending",
        asr_meta={},
        included=True,
        no_speech_flag=False,
    )
    db.add(row)
    try:
        db.commit()
    except IntegrityError:  # concurrent duplicate seq
        db.rollback()
        existing = _existing(db, session_id, seq)
        assert existing is not None
        response.status_code = 200
        return repo.utterance_out(existing)

    try:
        store.put(key, data, mime)
    except Exception:
        row.asr_status, row.error_code = "failed", "storage_failed"
        db.commit()
        logger.error("utterance seq=%s storage failed", seq)
        return repo.utterance_out(row)
    try:
        result = asr.transcribe(data, f"{utterance_id}.{ext}", mime)
    except ASRError as exc:
        row.asr_status, row.error_code = "failed", "asr_failed"
        db.commit()
        logger.warning("utterance seq=%s asr failed code=%s", seq, exc.code)
        return repo.utterance_out(row)

    _finish_asr(row, result)
    db.commit()
    logger.info(
        "utterance seq=%s asr done latency_ms=%s no_speech=%s",
        seq,
        result.latency_ms,
        row.no_speech_flag,
    )
    return repo.utterance_out(row)


def _finish_asr(row: UtteranceRow, result: AsrResult) -> None:
    flagged = result.text.strip() == "" or (
        result.max_no_speech_prob is not None and result.max_no_speech_prob >= NO_SPEECH_THRESHOLD
    )
    row.asr_status = "done"
    row.asr_text = result.text
    row.asr_meta = {
        "model": result.model,
        "latency_ms": result.latency_ms,
        "duration_s": result.duration_s,
        "max_no_speech_prob": result.max_no_speech_prob,
    }
    row.duration_ms = int(result.duration_s * 1000) if result.duration_s is not None else None
    row.no_speech_flag = flagged
    row.included = row.included and not flagged


def _locked_utterance(db: Db, session_id: uuid.UUID, uid: uuid.UUID) -> UtteranceRow:
    row = db.scalar(
        select(UtteranceRow)
        .where(UtteranceRow.session_id == session_id, UtteranceRow.id == uid)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if row is None:
        raise AppError("utterance_not_found", "Không tìm thấy lượt ghi âm.", 404)
    return row


@router.patch("/sessions/{session_id}/utterances/{utterance_id}")
def set_inclusion(
    session_id: uuid.UUID,
    utterance_id: uuid.UUID,
    patch: InclusionRequest,
    db: Db,
    registry: RegistryDep,
    owner: Owner,
) -> SessionDetail:
    with db.begin():
        report = repo.lock_report(db, session_id, patch.expected_version, owner_sub=owner)
        row = _locked_utterance(db, session_id, utterance_id)
        if row.included != patch.included:
            if patch.included and (row.asr_status != "done" or not (row.asr_text or "").strip()):
                raise AppError("missing_transcript", "Chưa có lời đọc để đưa vào báo cáo.", 409)
            row.included = patch.included
            rebuild_locked(db, report, registry, force_version=True)
        return repo.load_detail(db, session_id, owner_sub=owner)


RETRY_LEASE_SECONDS = 120


@router.post("/sessions/{session_id}/utterances/{utterance_id}/retry")
def retry_asr(
    session_id: uuid.UUID,
    utterance_id: uuid.UUID,
    db: Db,
    asr: AsrDep,
    store: AudioStoreDep,
    settings: SettingsDep,
    owner: Owner,
) -> UtteranceOut:
    attempt = str(uuid.uuid4())
    with db.begin():
        repo.get_session_row(db, session_id, owner_sub=owner)
        row = _locked_utterance(db, session_id, utterance_id)
        expired = repo.retry_expired(row)
        if row.error_code == "storage_failed":
            raise AppError("audio_not_found", "Không tìm thấy bản ghi âm. Vui lòng ghi lại.", 404)
        if row.asr_status != "failed" and not expired:
            raise AppError("retry_unavailable", "Không thể thử lại lượt này ngay bây giờ.", 409)
        row.asr_status = "pending"
        row.error_code = None
        row.asr_meta = {"retry_id": attempt, "retry_until": time.time() + RETRY_LEASE_SECONDS}
        key, mime = row.audio_key, row.mime

    # No database transaction held while downloading or calling the provider.
    result = None
    try:
        data = store.read(key, settings.max_audio_bytes)
    except (FileNotFoundError, ValueError):
        failure = "storage_failed"
    except Exception:
        failure = "audio_read_failed"
    else:
        try:
            result = asr.transcribe(data, key.rsplit("/", 1)[-1], mime)
        except ASRError:
            failure = "asr_failed"
    with db.begin():
        row = _locked_utterance(db, session_id, utterance_id)
        if row.asr_meta.get("retry_id") != attempt:
            raise AppError("retry_superseded", "Lượt ghi âm đã được xử lý lại.", 409)
        if result is None:
            row.asr_status, row.error_code, row.asr_meta = "failed", failure, {}
        else:
            _finish_asr(row, result)
        return repo.utterance_out(row)
