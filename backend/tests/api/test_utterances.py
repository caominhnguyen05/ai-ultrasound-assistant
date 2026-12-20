import logging
import uuid

import pytest
from sqlalchemy import text

from app.ai.asr.mock import MockASR
from app.storage.audio_store import LocalAudioStore

BODY = {"patient_name": "Nguyễn Văn Thử", "patient_code": "BN001", "synthetic_confirmed": True}
SENTENCE = "LVIDd 48 mm, LVIDs 32 mm, EF 62%"


@pytest.fixture
def env(db_app, db_client, tmp_path):
    db_app.state.asr = MockASR()
    db_app.state.audio_store = LocalAudioStore(tmp_path)
    sid = db_client.post("/api/sessions", json=BODY).json()["id"]
    return db_app, db_client, sid, tmp_path


def upload(client, sid, seq=1, content=b"fake-audio", ctype="audio/webm"):
    return client.post(
        f"/api/sessions/{sid}/utterances",
        data={"seq": str(seq)},
        files={"audio": ("rec.webm", content, ctype)},
    )


def test_upload_returns_transcript(env):
    app, client, sid, root = env
    r = upload(client, sid)
    assert r.status_code == 201
    body = r.json()
    assert body["asr_status"] == "done" and body["asr_text"] == SENTENCE
    assert body["seq"] == 1 and body["included"] is True and body["no_speech_flag"] is False
    assert (root / "sessions" / sid / "utterances" / f"{body['id']}.webm").read_bytes() == (
        b"fake-audio"
    )


def test_play_audio_supports_ranges_and_checks_session(env):
    _, client, sid, _ = env
    uid = upload(client, sid, content=b"fake-audio").json()["id"]
    url = f"/api/sessions/{sid}/utterances/{uid}/audio"

    response = client.get(url, headers={"Range": "bytes=0-3"})
    assert response.status_code == 206
    assert response.content == b"fake"
    assert response.headers["content-type"] == "audio/webm"
    assert response.headers["cache-control"] == "private, no-store"
    other_session = client.post("/api/sessions", json=BODY).json()["id"]
    assert client.get(f"/api/sessions/{other_session}/utterances/{uid}/audio").status_code == 404


def test_play_audio_redirects_to_s3(env, monkeypatch):
    app, client, sid, _ = env
    uid = upload(client, sid).json()["id"]
    monkeypatch.setattr(app.state.audio_store, "playback", lambda _: "https://example.test/audio")

    response = client.get(f"/api/sessions/{sid}/utterances/{uid}/audio", follow_redirects=False)
    assert response.status_code == 307
    assert response.headers["location"] == "https://example.test/audio"
    assert response.headers["cache-control"] == "private, no-store"


def test_same_seq_twice_is_idempotent(env):
    app, client, sid, root = env
    first = upload(client, sid)
    second = upload(client, sid)
    assert second.status_code == 200 and second.json()["id"] == first.json()["id"]
    assert app.state.asr.calls == 1
    assert len(list(root.rglob("*.webm"))) == 1
    with app.state.engine.connect() as conn:
        assert conn.execute(text("SELECT count(*) FROM utterances")).scalar() == 1


def test_asr_failure_marks_failed_and_keeps_report(env):
    app, client, sid, _ = env
    app.state.asr = MockASR(fail=True)
    r = upload(client, sid)
    assert r.status_code == 201
    assert r.json()["asr_status"] == "failed" and r.json()["error_code"] == "asr_failed"
    assert r.json()["asr_text"] is None
    assert client.get(f"/api/sessions/{sid}").json()["report"]["version"] == 1


def test_blank_transcript_is_flagged_and_excluded(env):
    app, client, sid, _ = env
    app.state.asr = MockASR([""])
    body = upload(client, sid).json()
    assert body["no_speech_flag"] is True and body["included"] is False


def test_high_no_speech_prob_is_flagged(env):
    app, client, sid, _ = env
    app.state.asr = MockASR(["ừm"], no_speech_prob=0.9)
    body = upload(client, sid).json()
    assert body["no_speech_flag"] is True and body["included"] is False


def test_codecs_parameter_accepted(env):
    _, client, sid, root = env
    r = upload(client, sid, ctype="audio/webm;codecs=opus")
    assert r.status_code == 201
    assert len(list(root.rglob("*.webm"))) == 1


def test_unsupported_empty_and_oversize(env):
    app, client, sid, _ = env
    r = upload(client, sid, ctype="text/plain")
    assert r.status_code == 415
    assert r.json() == {
        "code": "unsupported_audio",
        "message_vi": "Định dạng ghi âm không được hỗ trợ.",
    }
    r = upload(client, sid, seq=2, content=b"")
    assert r.status_code == 422
    assert r.json() == {"code": "audio_empty", "message_vi": "Tệp ghi âm trống."}
    app.state.settings.max_audio_bytes = 10
    r = upload(client, sid, seq=3, content=b"x" * 11)
    assert r.status_code == 413
    assert r.json() == {"code": "audio_too_large", "message_vi": "Tệp ghi âm quá lớn."}


def test_seq_zero_422(env):
    _, client, sid, _ = env
    assert upload(client, sid, seq=0).status_code == 422


def test_unknown_session_404(env):
    _, client, _, _ = env
    assert upload(client, str(uuid.uuid4())).status_code == 404


def test_utterance_listed_in_session_detail(env):
    _, client, sid, _ = env
    upload(client, sid)
    items = client.get(f"/api/sessions/{sid}").json()["utterances"]
    assert [i["seq"] for i in items] == [1] and items[0]["asr_text"] == SENTENCE


def test_logs_contain_no_transcript(env, caplog):
    _, client, sid, _ = env
    with caplog.at_level(logging.DEBUG):
        upload(client, sid)
    assert "LVIDd" not in caplog.text and "Nguyễn" not in caplog.text


def test_new_utterance_awaits_extraction(env):
    app, client, sid, _ = env
    assert upload(client, sid).status_code == 201
    with app.state.engine.connect() as conn:
        row = conn.execute(text("SELECT extract_status, extract_result FROM utterances")).one()
    assert tuple(row) == ("pending", None)
