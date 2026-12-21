import uuid
from datetime import timedelta

import pytest
from sqlalchemy import text

from app.ai.asr.mock import MockASR
from app.storage import repositories
from app.storage.audio_store import LocalAudioStore

BODY = {"patient_name": "Giới Hạn", "patient_code": "CAP-1", "synthetic_confirmed": True}
CAP_MESSAGE = "Đã đạt giới hạn số lượt ghi âm trong ngày. Vui lòng thử lại vào ngày mai."


@pytest.fixture
def capped(db_client, db_app, tmp_path):
    db_app.state.audio_store = LocalAudioStore(tmp_path)
    db_app.state.asr = MockASR()
    db_app.state.settings.daily_utterance_cap = 2
    sid = db_client.post("/api/sessions", json=BODY).json()["id"]
    return db_client, db_app, sid, tmp_path


def post(client, sid, seq, data=b"sample", mime="audio/webm"):
    return client.post(
        f"/api/sessions/{sid}/utterances",
        data={"seq": seq},
        files={"audio": ("r.webm", data, mime)},
    )


def used(db_app, day=None):
    day = day or repositories.today_vn()
    with db_app.state.engine.connect() as conn:
        return (
            conn.execute(
                text("SELECT utterance_count FROM usage_counters WHERE day = :d"), {"d": day}
            ).scalar()
            or 0
        )


def rows(db_app, sid):
    with db_app.state.engine.connect() as conn:
        return conn.execute(
            text("SELECT count(*) FROM utterances WHERE session_id = :s"), {"s": uuid.UUID(sid)}
        ).scalar_one()


def objects(root):
    return [p for p in root.rglob("*") if p.is_file()]


def test_over_cap_makes_no_asr_call(capped):
    client, db_app, sid, root = capped
    assert post(client, sid, 1).status_code == 201
    assert post(client, sid, 2).status_code == 201
    asr_calls = db_app.state.asr.calls

    r = post(client, sid, 3)

    assert r.status_code == 429
    assert r.json() == {"code": "daily_cap_reached", "message_vi": CAP_MESSAGE}
    assert db_app.state.asr.calls == asr_calls == 2
    assert rows(db_app, sid) == 2 and len(objects(root)) == 2
    assert used(db_app) == 2


def test_rejected_uploads_do_not_count(capped):
    client, db_app, sid, _ = capped
    assert post(client, sid, 1, mime="text/plain").status_code == 415
    assert post(client, sid, 2, data=b"").status_code == 422
    db_app.state.settings.max_audio_bytes = 4
    assert post(client, sid, 3, data=b"too big").status_code == 413
    assert used(db_app) == 0
    db_app.state.settings.max_audio_bytes = 10_000_000
    assert post(client, sid, 4).status_code == 201 and used(db_app) == 1


def test_repeat_seq_is_not_counted_or_blocked(capped):
    client, db_app, sid, _ = capped
    assert post(client, sid, 1).status_code == 201
    assert post(client, sid, 2).status_code == 201
    again = post(client, sid, 1)
    assert again.status_code == 200
    assert used(db_app) == 2


def test_duplicate_seq_race_does_not_count_twice(capped, monkeypatch):
    client, db_app, sid, _ = capped
    assert post(client, sid, 1).status_code == 201
    from app.api.routes import utterances

    real = utterances._existing
    seen = {"calls": 0}

    def blind_first_lookup(db, session_id, seq):
        seen["calls"] += 1
        return None if seen["calls"] == 1 else real(db, session_id, seq)

    monkeypatch.setattr(utterances, "_existing", blind_first_lookup)
    r = post(client, sid, 1)
    assert r.status_code == 200 and seen["calls"] == 2
    assert used(db_app) == rows(db_app, sid) == 1


def test_cap_resets_each_vietnam_day(capped, monkeypatch):
    client, db_app, sid, _ = capped
    today = repositories.today_vn()
    assert post(client, sid, 1).status_code == 201
    assert post(client, sid, 2).status_code == 201
    assert post(client, sid, 3).status_code == 429
    monkeypatch.setattr(repositories, "today_vn", lambda: today + timedelta(days=1))
    assert post(client, sid, 3).status_code == 201
    assert used(db_app, today) == 2 and used(db_app, today + timedelta(days=1)) == 1


def test_retry_and_extraction_do_not_count(capped):
    client, db_app, sid, _ = capped
    db_app.state.settings.daily_utterance_cap = 1
    db_app.state.asr = MockASR(fail=True)
    failed = post(client, sid, 1)
    assert failed.status_code == 201 and failed.json()["asr_status"] == "failed"
    assert used(db_app) == 1
    db_app.state.asr = MockASR()
    retried = client.post(f"/api/sessions/{sid}/utterances/{failed.json()['id']}/retry")
    assert retried.status_code == 200 and retried.json()["asr_status"] == "done"
    assert client.post(f"/api/sessions/{sid}/extract").status_code == 200
    assert used(db_app) == 1
    assert post(client, sid, 2).status_code == 429


def test_delete_does_not_refund(capped):
    client, db_app, sid, _ = capped
    assert post(client, sid, 1).status_code == 201
    assert client.delete(f"/api/sessions/{sid}").status_code == 204
    assert used(db_app) == 1


def test_parallel_uploads_never_exceed_the_cap(capped):
    from concurrent.futures import ThreadPoolExecutor

    client, db_app, sid, _ = capped
    db_app.state.settings.daily_utterance_cap = 3
    with ThreadPoolExecutor(max_workers=8) as pool:
        codes = list(pool.map(lambda seq: post(client, sid, seq).status_code, range(1, 9)))
    assert sorted(codes) == [201] * 3 + [429] * 5
    assert used(db_app) == rows(db_app, sid) == 3
