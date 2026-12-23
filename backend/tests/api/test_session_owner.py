"""D90: each doctor sees and touches only the sessions they created."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from tests.auth_helpers import add_account, bearer, make_key, token, use_auth0

A_SUB = "auth0|doctor-a"
B_SUB = "auth0|doctor-b"


@pytest.fixture(scope="module")
def key():
    return make_key()


@pytest.fixture
def client(db_app, key):
    use_auth0(db_app, key)
    add_account(db_app, A_SUB)
    add_account(db_app, B_SUB)
    return TestClient(db_app, raise_server_exceptions=False)


@pytest.fixture
def a(key):
    return bearer(token(key, sub=A_SUB))


@pytest.fixture
def b(key):
    return bearer(token(key, sub=B_SUB))


def create(client, headers, name="Nguyễn Văn Thử", code="BN001"):
    response = client.post(
        "/api/sessions",
        json={"patient_name": name, "patient_code": code, "synthetic_confirmed": True},
        headers=headers,
    )
    assert response.status_code == 201, response.text
    return response.json()["id"]


def history(client, headers, **params):
    response = client.get("/api/sessions", params=params, headers=headers)
    assert response.status_code == 200, response.text
    return response.json()


def test_new_session_belongs_to_the_caller(client, db_app, a):
    sid = create(client, a)
    with db_app.state.engine.connect() as conn:
        owner = conn.execute(
            text("SELECT owner_sub FROM sessions WHERE id = :i"), {"i": sid}
        ).scalar_one()
    assert owner == A_SUB


def test_history_lists_only_my_sessions(client, a, b):
    mine = {create(client, a, code="A-1"), create(client, a, code="A-2")}
    theirs = create(client, b, code="B-1")
    page_a, page_b = history(client, a), history(client, b)
    assert {i["id"] for i in page_a["items"]} == mine and page_a["total"] == 2
    assert [i["id"] for i in page_b["items"]] == [theirs] and page_b["total"] == 1


def test_search_does_not_find_other_doctors_patients(client, a, b):
    create(client, a, name="Nguyễn Văn An", code="A-001")
    for q in ("An", "A-001", "nguyen"):
        page = history(client, b, q=q)
        assert page["items"] == [] and page["total"] == 0, q


def test_pages_count_only_my_sessions(client, a, b):
    for i in range(3):
        create(client, a, code=f"A-{i}")
    page = history(client, b, page=2, limit=1)
    assert page["items"] == [] and page["total"] == 0


def test_sessions_without_owner_are_invisible(client, db_app, a, b):
    sid = create(client, a)
    with db_app.state.engine.begin() as conn:
        conn.execute(text("UPDATE sessions SET owner_sub = NULL WHERE id = :i"), {"i": sid})
    assert history(client, a)["total"] == 0
    assert history(client, b)["total"] == 0
    from app.auth.verifier import DisabledVerifier

    db_app.state.verifier = DisabledVerifier()
    assert history(client, {})["total"] == 0


EF = {"op": "set", "field": "lvef", "value": 60, "unit": "%"}
NOT_FOUND = {"code": "session_not_found", "message_vi": "Không tìm thấy phiên."}


@pytest.fixture
def finalized(client, db_app, tmp_path, a):
    """Doctor A's session with one utterance, extracted and finalized (so it has an export)."""
    from app.ai.asr.mock import MockASR
    from app.storage.audio_store import LocalAudioStore

    db_app.state.audio_store = LocalAudioStore(tmp_path)
    db_app.state.asr = MockASR(["EF 62%", "EF 55%"])
    sid = create(client, a)
    up = client.post(
        f"/api/sessions/{sid}/utterances",
        data={"seq": 1},
        files={"audio": ("r.webm", b"sample", "audio/webm")},
        headers=a,
    )
    assert up.status_code == 201, up.text
    version = client.post(f"/api/sessions/{sid}/extract", headers=a).json()["report"]["version"]
    done = client.post(
        f"/api/sessions/{sid}/finalize",
        json={"expected_version": version, "blank_fields_acknowledged": True},
        headers=a,
    )
    assert done.status_code == 200, done.text
    detail = client.get(f"/api/sessions/{sid}", headers=a).json()
    return {
        "session_id": sid,
        "utterance_id": up.json()["id"],
        "export_id": detail["exports"][0]["id"],
        "version": detail["report"]["version"],
        "detail": detail,
    }


def _request_kwargs(method, path, version):
    if method == "POST" and path.endswith("/utterances"):
        return {"data": {"seq": 2}, "files": {"audio": ("r.webm", b"sample", "audio/webm")}}
    if method == "PATCH" and path.endswith("/report"):
        return {"json": {"expected_version": version, "changes": [EF]}}
    if method == "PATCH":
        return {"json": {"expected_version": version, "included": False}}
    if path.endswith("/finalize"):
        return {"json": {"expected_version": version, "blank_fields_acknowledged": True}}
    return {}


def _session_routes(app, ids):
    found = []
    for path, operations in app.openapi()["paths"].items():
        if "{session_id}" not in path:
            continue
        filled = path.format(**ids)
        found.extend((method.upper(), filled) for method in operations)
    return found


def test_every_session_route_hides_other_doctors_sessions(client, db_app, finalized, a, b):
    ids = {k: finalized[k] for k in ("session_id", "utterance_id", "export_id")}
    routes = _session_routes(db_app, ids)
    assert len(routes) >= 10
    for method, path in routes:
        response = client.request(
            method,
            path,
            headers=b,
            follow_redirects=False,
            **_request_kwargs(method, path, finalized["version"]),
        )
        assert response.status_code == 404, (method, path, response.status_code, response.text)
        assert response.json() == NOT_FOUND, (method, path)
        assert "location" not in response.headers, (method, path)
    # Nothing of A's changed: same report, utterances and exports, and the session still exists.
    after = client.get(f"/api/sessions/{finalized['session_id']}", headers=a)
    assert after.status_code == 200
    before = finalized["detail"]
    assert after.json()["report"]["version"] == before["report"]["version"]
    assert [u["id"] for u in after.json()["utterances"]] == [u["id"] for u in before["utterances"]]
    assert after.json()["exports"] == before["exports"]


def test_other_doctors_upload_is_not_counted_or_stored(client, db_app, finalized, b, tmp_path):
    files_before = sorted(p.name for p in tmp_path.rglob("*") if p.is_file())
    with db_app.state.engine.connect() as conn:
        used_before = conn.execute(
            text("SELECT COALESCE(SUM(utterance_count), 0) FROM usage_counters")
        ).scalar()
    sid = finalized["session_id"]
    response = client.post(
        f"/api/sessions/{sid}/utterances",
        data={"seq": 5},
        files={"audio": ("r.webm", b"sample", "audio/webm")},
        headers=b,
    )
    assert response.status_code == 404
    with db_app.state.engine.connect() as conn:
        used_after = conn.execute(
            text("SELECT COALESCE(SUM(utterance_count), 0) FROM usage_counters")
        ).scalar()
    assert used_after == used_before
    assert sorted(p.name for p in tmp_path.rglob("*") if p.is_file()) == files_before


def test_owner_still_has_full_access(client, finalized, a):
    sid, uid, eid = finalized["session_id"], finalized["utterance_id"], finalized["export_id"]
    assert client.get(f"/api/sessions/{sid}", headers=a).status_code == 200
    audio = client.get(
        f"/api/sessions/{sid}/utterances/{uid}/audio", headers=a, follow_redirects=False
    )
    assert audio.status_code in (200, 307)
    export = client.get(f"/api/sessions/{sid}/exports/{eid}", headers=a, follow_redirects=False)
    assert export.status_code in (200, 307)
    assert client.delete(f"/api/sessions/{sid}", headers=a).status_code == 204
