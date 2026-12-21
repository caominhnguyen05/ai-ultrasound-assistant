import uuid

from sqlalchemy import text

from app.domain.fields import load_registry
from app.storage.repositories import today_vn

VALID = {"patient_name": "Nguyễn Văn Thử", "patient_code": "BN001", "synthetic_confirmed": True}


def create(client, **over):
    return client.post("/api/sessions", json={**VALID, **over})


def test_create_session_creates_report_v1(db_client, db_app):
    r = create(db_client, sex="Nam")
    assert r.status_code == 201
    body = r.json()
    assert body["report"]["version"] == 1
    assert body["exports"] == [] and body["report"]["exported_version"] is None
    assert body["report"]["utterance_basis"] == []
    state = body["report"]["state"]
    assert state["section_i"]["patient_name"] == "Nguyễn Văn Thử"
    assert state["section_i"]["sex"] == "Nam"
    assert state["exam_date"] == today_vn().isoformat()
    assert set(state["fields"]) == set(load_registry().keys())  # JSONB does not keep key order
    assert all(
        f["status"] == "unrecorded" for f in state["fields"].values() if f["source"] != "default"
    )
    with db_app.state.engine.connect() as conn:
        row = conn.execute(text("SELECT patient_name, patient_code FROM sessions")).one()
    assert tuple(row) == ("Nguyễn Văn Thử", "BN001")


def test_create_requires_name_and_code(db_client):
    assert create(db_client, patient_name="  ").status_code == 422
    r = db_client.post("/api/sessions", json={"patient_name": "A", "synthetic_confirmed": True})
    assert r.status_code == 422 and r.json()["code"] == "validation_error"


def test_create_requires_synthetic_confirmation(db_client):
    r = create(db_client, synthetic_confirmed=False)
    assert r.status_code == 422
    assert r.json() == {
        "code": "synthetic_not_confirmed",
        "message_vi": "Cần xác nhận chỉ sử dụng dữ liệu giả lập.",
    }


def test_get_unknown_session_404(db_client):
    r = db_client.get(f"/api/sessions/{uuid.uuid4()}")
    assert r.status_code == 404
    assert r.json() == {"code": "session_not_found", "message_vi": "Không tìm thấy phiên."}


def test_get_session_detail_has_empty_utterances(db_client):
    sid = create(db_client).json()["id"]
    body = db_client.get(f"/api/sessions/{sid}").json()
    assert body["id"] == sid and body["utterances"] == []
    assert body["report"]["version"] == 1
    assert body["exports"] == [] and body["report"]["exported_version"] is None


def test_list_sessions_newest_first(db_client):
    first = create(db_client, patient_name="Một").json()["id"]
    second = create(db_client, patient_name="Hai").json()["id"]
    items = db_client.get("/api/sessions").json()
    assert [i["id"] for i in items] == [second, first]
    assert items[0]["exam_date"] == today_vn().isoformat()


def _search_key(db_app, session_id):
    with db_app.state.engine.connect() as conn:
        return conn.execute(
            text("SELECT search_key FROM sessions WHERE id = :i"), {"i": session_id}
        ).scalar_one()


def test_create_session_stores_search_key(db_client, db_app):
    sid = create(db_client).json()["id"]
    key = _search_key(db_app, sid)
    assert "nguyen van thu" in key and "bn001" in key


def test_section_i_edit_updates_search_key(db_client, db_app):
    body = create(db_client).json()
    sid, version = body["id"], body["report"]["version"]
    r = db_client.patch(
        f"/api/sessions/{sid}/report",
        json={
            "expected_version": version,
            "changes": [{"op": "patient", "field": "patient_name", "value": "Trần Đức Mới"}],
        },
    )
    assert r.status_code == 200, r.text
    key = _search_key(db_app, sid)
    assert "tran duc moi" in key and "nguyen" not in key
