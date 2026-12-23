"""D90: the one-off command that gives existing (unowned) sessions to one doctor."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from scripts.assign_session_owner import assign_unowned, main
from tests.auth_helpers import add_account, bearer, make_key, token, use_auth0

ME = "auth0|me"
OTHER = "auth0|other"


@pytest.fixture(scope="module")
def key():
    return make_key()


@pytest.fixture
def client(db_app, key):
    use_auth0(db_app, key)
    add_account(db_app, ME)
    add_account(db_app, OTHER)
    return TestClient(db_app, raise_server_exceptions=False)


def _create(client, key, sub, code):
    response = client.post(
        "/api/sessions",
        json={"patient_name": "Bệnh Nhân Thử", "patient_code": code, "synthetic_confirmed": True},
        headers=bearer(token(key, sub=sub)),
    )
    assert response.status_code == 201, response.text
    return response.json()["id"]


@pytest.fixture
def rows(client, db_app, key):
    """Two legacy sessions with no owner and one that belongs to another doctor."""
    legacy = [_create(client, key, ME, "L-1"), _create(client, key, ME, "L-2")]
    other = _create(client, key, OTHER, "O-1")
    with db_app.state.engine.begin() as conn:
        conn.execute(
            text("UPDATE sessions SET owner_sub = NULL WHERE id = ANY(:ids)"), {"ids": legacy}
        )
    return {"legacy": legacy, "other": other}


def _owners(db_app):
    with db_app.state.engine.connect() as conn:
        return dict(conn.execute(text("SELECT id::text, owner_sub FROM sessions")).all())


def test_assigns_only_unowned_sessions(db_app, rows):
    with db_app.state.session_factory() as db:
        assert assign_unowned(db, ME) == 2
    owners = _owners(db_app)
    assert all(owners[sid] == ME for sid in rows["legacy"])
    assert owners[rows["other"]] == OTHER


def test_running_twice_changes_nothing(db_app, rows):
    with db_app.state.session_factory() as db:
        assert assign_unowned(db, ME) == 2
        assert assign_unowned(db, ME) == 0


def test_assigned_sessions_show_in_the_owners_history(client, db_app, key, rows):
    me = bearer(token(key, sub=ME))
    assert client.get("/api/sessions", headers=me).json()["total"] == 0
    with db_app.state.session_factory() as db:
        assign_unowned(db, ME)
    page = client.get("/api/sessions", headers=me).json()
    assert {i["id"] for i in page["items"]} == set(rows["legacy"])


@pytest.mark.parametrize("blank", ["", "  "])
def test_blank_owner_is_refused(db_app, rows, monkeypatch, capsys, blank):
    monkeypatch.setenv("DATABASE_URL", str(db_app.state.engine.url.render_as_string(False)))
    before = _owners(db_app)
    assert main(["--owner-sub", blank]) == 2
    assert _owners(db_app) == before


def test_cli_prints_only_the_count(db_app, rows, monkeypatch, capsys):
    monkeypatch.setenv("DATABASE_URL", str(db_app.state.engine.url.render_as_string(False)))
    assert main(["--owner-sub", ME]) == 0
    assert capsys.readouterr().out.strip() == "Assigned 2 session(s)."
