"""D90: each doctor sees and touches only the sessions they created."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from tests.auth_helpers import bearer, make_key, token, use_auth0

A_SUB = "auth0|doctor-a"
B_SUB = "auth0|doctor-b"


@pytest.fixture(scope="module")
def key():
    return make_key()


@pytest.fixture
def client(db_app, key):
    use_auth0(db_app, key)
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
