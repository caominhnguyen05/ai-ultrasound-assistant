import logging
import uuid
from typing import Annotated

from fastapi import APIRouter, File, Form, Response, UploadFile
from fastapi.responses import FileResponse, RedirectResponse
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.ai.asr.base import ASRError
from app.api.deps import AsrDep, AudioStoreDep, Db, SettingsDep
from app.api.schemas import UtteranceOut
from app.core.errors import AppError
from app.storage import repositories as repo
from app.storage.models import UtteranceRow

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
    session_id: uuid.UUID, utterance_id: uuid.UUID, db: Db, store: AudioStoreDep
) -> Response:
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
) -> UtteranceOut:
    repo.get_session_row(db, session_id)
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
    row.included = not flagged
    db.commit()
    logger.info(
        "utterance seq=%s asr done latency_ms=%s no_speech=%s", seq, result.latency_ms, flagged
    )
    return repo.utterance_out(row)
