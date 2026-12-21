import uuid

from sqlalchemy import text

from app.ai.asr.mock import MockASR
from app.domain.fields import load_registry
from app.storage.audio_store import LocalAudioStore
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
    page = db_client.get("/api/sessions").json()
    assert (page["page"], page["limit"], page["total"]) == (1, 20, 2)
    items = page["items"]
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


def _api_case(db_client, db_app, tmp_path, name="Nguyễn Văn Thử", code="BN001"):
    db_app.state.audio_store = LocalAudioStore(tmp_path)
    db_app.state.asr = MockASR(["EF 62%"])
    return create(db_client, patient_name=name, patient_code=code).json()


def _upload(client, sid, seq):
    r = client.post(
        f"/api/sessions/{sid}/utterances",
        data={"seq": seq},
        files={"audio": ("r.webm", b"sample", "audio/webm")},
    )
    assert r.status_code == 201, r.text


def _item(client, sid):
    return next(i for i in client.get("/api/sessions").json()["items"] if i["id"] == sid)


def test_list_has_status_count_and_updated_at(db_client, db_app, tmp_path):
    body = _api_case(db_client, db_app, tmp_path)
    sid = body["id"]
    first = _item(db_client, sid)
    assert first["status"] == "draft" and first["utterance_count"] == 0
    _upload(db_client, sid, 1)
    _upload(db_client, sid, 2)
    assert _item(db_client, sid)["utterance_count"] == 2
    version = db_client.post(f"/api/sessions/{sid}/extract").json()["report"]["version"]
    done = db_client.post(
        f"/api/sessions/{sid}/finalize",
        json={"expected_version": version, "blank_fields_acknowledged": True},
    )
    assert done.status_code == 200, done.text
    exported = _item(db_client, sid)
    assert exported["status"] == "exported"
    edit = db_client.patch(
        f"/api/sessions/{sid}/report",
        json={
            "expected_version": version,
            "changes": [{"op": "set", "field": "lvef", "value": 55, "unit": "%"}],
        },
    )
    assert edit.status_code == 200, edit.text
    edited = _item(db_client, sid)
    assert edited["status"] == "edited_after_export"
    assert edited["updated_at"] > exported["updated_at"]


def _names(client, **params):
    return [i["patient_name"] for i in client.get("/api/sessions", params=params).json()["items"]]


def test_search_by_name_or_code_newest_first(db_client):
    create(db_client, patient_name="An Bình", patient_code="X-1")
    create(db_client, patient_name="Bình Minh", patient_code="Y-2")
    create(db_client, patient_name="Cường", patient_code="BINH-3")
    assert _names(db_client, q="binh") == ["Cường", "Bình Minh", "An Bình"]
    assert _names(db_client, q="y-2") == ["Bình Minh"]
    assert _names(db_client, q="BÌNH") == ["Cường", "Bình Minh", "An Bình"]


def test_search_ignores_accents_and_d_bar(db_client):
    create(db_client, patient_name="Nguyễn Văn Đức", patient_code="D-1")
    create(db_client, patient_name="Lê Khác", patient_code="K-9")
    assert _names(db_client, q="nguyen") == ["Nguyễn Văn Đức"]
    assert _names(db_client, q="duc") == ["Nguyễn Văn Đức"]
    assert _names(db_client, q="Đức") == ["Nguyễn Văn Đức"]
    assert _names(db_client, q="van duc") == ["Nguyễn Văn Đức"]


def test_search_treats_wildcards_literally(db_client):
    create(db_client, patient_name="A_B", patient_code="W-1")
    create(db_client, patient_name="AXB", patient_code="W-2")
    create(db_client, patient_name="50% Một", patient_code="W-3")
    assert _names(db_client, q="A_B") == ["A_B"]
    assert _names(db_client, q="%") == ["50% Một"]
    assert _names(db_client, q="\\") == []


def test_blank_query_lists_everything(db_client):
    create(db_client, patient_name="Một")
    create(db_client, patient_name="Hai")
    assert len(_names(db_client, q="")) == 2
    assert len(_names(db_client, q="   ")) == 2


def test_rename_changes_what_search_finds(db_client):
    body = create(db_client, patient_name="Cũ Tên").json()
    db_client.patch(
        f"/api/sessions/{body['id']}/report",
        json={
            "expected_version": body["report"]["version"],
            "changes": [{"op": "patient", "field": "patient_name", "value": "Mới Tên"}],
        },
    )
    assert _names(db_client, q="cu ten") == []
    assert _names(db_client, q="moi ten") == ["Mới Tên"]


def test_limit_is_applied_and_validated(db_client):
    for n in range(3):
        create(db_client, patient_name=f"Bệnh {n}")
    assert len(_names(db_client, limit=1)) == 1
    assert len(_names(db_client)) == 3
    assert db_client.get("/api/sessions", params={"limit": 0}).status_code == 422
    assert db_client.get("/api/sessions", params={"limit": 101}).status_code == 422


def test_pages_do_not_overlap_with_equal_timestamps(db_client, db_app):
    ids = [create(db_client, patient_code=f"SYN-{n}").json()["id"] for n in range(25)]
    with db_app.state.engine.begin() as conn:
        conn.execute(text("UPDATE sessions SET created_at = '2026-12-20T00:00:00Z'"))
    first = db_client.get("/api/sessions").json()
    second = db_client.get("/api/sessions", params={"page": 2}).json()
    assert first["total"] == second["total"] == 25
    assert len(first["items"]) == 20 and len(second["items"]) == 5
    assert [row["id"] for row in first["items"] + second["items"]] == sorted(ids, reverse=True)


def test_total_counts_matches_only(db_client):
    for n in range(5):
        create(db_client, patient_name="Bình" if n < 3 else "Khác")
    assert db_client.get("/api/sessions", params={"q": "   "}).json()["total"] == 5
    page = db_client.get("/api/sessions", params={"q": "binh", "page": 4, "limit": 2}).json()
    assert page == {"items": [], "total": 3, "page": 4, "limit": 2}
    assert db_client.get("/api/sessions", params={"page": 0}).status_code == 422
