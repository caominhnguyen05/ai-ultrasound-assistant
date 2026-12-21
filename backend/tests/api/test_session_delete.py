import logging
import uuid
from pathlib import Path

import pytest
from sqlalchemy import text

from app.ai.asr.mock import MockASR
from app.storage.audio_store import LocalAudioStore

BODY = {"patient_name": "Bệnh Nhân Xóa", "patient_code": "DEL-001", "synthetic_confirmed": True}
TABLES = ("sessions", "utterances", "reports", "extraction_runs", "exports")


class FlakyStore(LocalAudioStore):
    """A local store whose `delete` can be made to fail for chosen keys."""

    def __init__(self, root: Path) -> None:
        super().__init__(root)
        self.fail_on: set[str] = set()

    def delete(self, key: str) -> None:
        if key in self.fail_on:
            raise OSError("storage unavailable")
        super().delete(key)


@pytest.fixture
def world(db_client, db_app, tmp_path):
    store = FlakyStore(tmp_path)
    db_app.state.audio_store = store
    db_app.state.asr = MockASR(["EF 62%", "LVIDd 48 mm"])
    return db_client, db_app, store, tmp_path


def make_session(world, utterances=2, exports=2, **body):
    client, _, _, _ = world
    sid = client.post("/api/sessions", json={**BODY, **body}).json()["id"]
    for seq in range(1, utterances + 1):
        r = client.post(
            f"/api/sessions/{sid}/utterances",
            data={"seq": seq},
            files={"audio": ("r.webm", b"sample", "audio/webm")},
        )
        assert r.status_code == 201, r.text
    if utterances:
        client.post(f"/api/sessions/{sid}/extract")
    for n in range(exports):
        version = client.get(f"/api/sessions/{sid}").json()["report"]["version"]
        if n:
            edit = client.patch(
                f"/api/sessions/{sid}/report",
                json={
                    "expected_version": version,
                    "changes": [{"op": "set", "field": "lvef", "value": 50 + n, "unit": "%"}],
                },
            )
            assert edit.status_code == 200, edit.text
            version += 1
        done = client.post(
            f"/api/sessions/{sid}/finalize",
            json={"expected_version": version, "blank_fields_acknowledged": True},
        )
        assert done.status_code == 200, done.text
    return sid


def counts(db_app, sid):
    with db_app.state.engine.connect() as conn:
        column = {"sessions": "id"}
        return {
            t: conn.execute(
                text(f"SELECT count(*) FROM {t} WHERE {column.get(t, 'session_id')} = :s"),
                {"s": uuid.UUID(sid)},
            ).scalar_one()
            for t in TABLES
        }


def stored_files(root: Path, sid: str) -> list[Path]:
    base = root / "sessions" / sid
    return [p for p in base.rglob("*") if p.is_file()] if base.exists() else []


def test_delete_removes_rows_and_objects(world):
    client, db_app, _, root = world
    doomed = make_session(world)
    other = make_session(world, patient_code="KEEP-1")
    before = counts(db_app, doomed)
    assert before["utterances"] == 2 and before["exports"] == 2
    assert before["extraction_runs"] >= 1 and len(stored_files(root, doomed)) == 4
    kept_files = len(stored_files(root, other))

    r = client.delete(f"/api/sessions/{doomed}")

    assert r.status_code == 204 and r.content == b""
    assert counts(db_app, doomed) == {t: 0 for t in TABLES}
    assert stored_files(root, doomed) == []
    assert counts(db_app, other)["sessions"] == 1 and counts(db_app, other)["exports"] == 2
    assert len(stored_files(root, other)) == kept_files


def test_delete_storage_failure_keeps_rows(world):
    client, db_app, store, root = world
    sid = make_session(world)
    before = counts(db_app, sid)
    key = next(p for p in stored_files(root, sid) if p.suffix == ".docx")
    store.fail_on = {str(key.relative_to(root)).replace("\\", "/")}

    r = client.delete(f"/api/sessions/{sid}")

    assert r.status_code == 502 and r.json()["code"] == "delete_storage_failed"
    assert counts(db_app, sid) == before
    assert client.get(f"/api/sessions/{sid}").status_code == 200

    store.fail_on = set()
    assert client.delete(f"/api/sessions/{sid}").status_code == 204
    assert counts(db_app, sid) == {t: 0 for t in TABLES}
    assert stored_files(root, sid) == []


def test_delete_unknown_session_is_404(world):
    client = world[0]
    r = client.delete(f"/api/sessions/{uuid.uuid4()}")
    assert r.status_code == 404 and r.json()["code"] == "session_not_found"


def test_deleted_session_is_gone(world):
    client = world[0]
    sid = make_session(world, utterances=1, exports=1)
    assert client.delete(f"/api/sessions/{sid}").status_code == 204
    assert client.get(f"/api/sessions/{sid}").status_code == 404
    assert sid not in [i["id"] for i in client.get("/api/sessions").json()["items"]]
    assert client.delete(f"/api/sessions/{sid}").status_code == 404


def test_delete_works_in_every_status(world):
    client = world[0]
    draft = make_session(world, utterances=0, exports=0, patient_code="D-1")
    exported = make_session(world, utterances=1, exports=1, patient_code="D-2")
    edited = make_session(world, utterances=1, exports=2, patient_code="D-3")
    statuses = {i["id"]: i["status"] for i in client.get("/api/sessions").json()["items"]}
    assert statuses == {draft: "draft", exported: "exported", edited: "exported"}
    version = client.get(f"/api/sessions/{edited}").json()["report"]["version"]
    client.patch(
        f"/api/sessions/{edited}/report",
        json={
            "expected_version": version,
            "changes": [{"op": "set", "field": "lvef", "value": 40, "unit": "%"}],
        },
    )
    statuses = {i["id"]: i["status"] for i in client.get("/api/sessions").json()["items"]}
    assert statuses[edited] == "edited_after_export"
    for sid in (draft, exported, edited):
        assert client.delete(f"/api/sessions/{sid}").status_code == 204
    assert client.get("/api/sessions").json()["items"] == []


def test_delete_log_has_no_patient_data(world, caplog):
    client = world[0]
    sid = make_session(world, utterances=1, exports=1)
    with caplog.at_level(logging.DEBUG):
        client.delete(f"/api/sessions/{sid}")
    logged = "\n".join(r.getMessage() for r in caplog.records if r.name == "app.session_delete")
    assert sid in logged and "objects=" in logged
    assert "Bệnh Nhân Xóa" not in logged and "DEL-001" not in logged
    assert "sessions/" not in logged
