"""Only active accounts of the app's own list may use it, whatever Auth0 says."""

import re
import uuid
from datetime import UTC, datetime

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.core.config import Settings
from app.main import create_app
from tests.auth_helpers import add_account, bearer, make_key, token, use_auth0

SUB = "auth0|doctor"
LOCKED = {
    "code": "account_locked",
    "message_vi": "Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.",
}
UNREGISTERED = {
    "code": "account_not_registered",
    "message_vi": "Tài khoản chưa được cấp quyền sử dụng. Vui lòng liên hệ quản trị viên.",
}
PATIENT = {"patient_name": "Nguyễn Văn Thử", "patient_code": "BN1", "synthetic_confirmed": True}


@pytest.fixture(scope="module")
def key():
    return make_key()


@pytest.fixture
def client(db_app, key):
    use_auth0(db_app, key)
    return TestClient(db_app, raise_server_exceptions=False)


@pytest.fixture
def headers(key):
    return bearer(token(key, sub=SUB))


def set_status(app, status):
    with app.state.engine.begin() as conn:
        conn.execute(text("UPDATE accounts SET status = :s"), {"s": status})


def last_login(app):
    with app.state.engine.connect() as conn:
        return conn.execute(text("SELECT last_login_at FROM accounts")).scalar_one()


def protected_routes(app):
    for path, operations in app.openapi()["paths"].items():
        if path.startswith("/api") and path != "/api/health":
            filled = re.sub(r"\{[^}]+\}", lambda _m: str(uuid.uuid4()), path)
            yield from ((method.upper(), filled) for method in operations)


@pytest.mark.parametrize("registered,body", [(True, LOCKED), (False, UNREGISTERED)])
def test_every_protected_route_refuses_locked_and_unregistered(
    client, db_app, headers, registered, body
):
    if registered:
        add_account(db_app, SUB, status="locked")
    routes = list(protected_routes(db_app))
    assert len(routes) >= 13
    for method, path in routes:
        response = client.request(method, path, headers=headers)
        assert (response.status_code, response.json()) == (403, body), (method, path)


def test_a_lock_applies_to_the_next_request(client, db_app, headers):
    add_account(db_app, SUB)
    assert client.get("/api/sessions", headers=headers).status_code == 200
    set_status(db_app, "locked")
    assert client.get("/api/sessions", headers=headers).json() == LOCKED
    set_status(db_app, "active")
    assert client.get("/api/sessions", headers=headers).status_code == 200


def test_saving_still_works_behind_the_gate(client, db_app, headers):
    """These routes open their own transaction, which fails if the check already started one."""
    add_account(db_app, SUB)
    sid = client.post("/api/sessions", json=PATIENT, headers=headers).json()["id"]
    change = {"op": "set", "field": "lvef", "value": 60, "unit": "%"}
    edit = client.patch(
        f"/api/sessions/{sid}/report",
        json={"expected_version": 1, "changes": [change]},
        headers=headers,
    )
    assert edit.status_code == 200, edit.text
    assert client.delete(f"/api/sessions/{sid}", headers=headers).status_code == 204


def test_login_time_comes_from_the_token(client, db_app, key):
    add_account(db_app, SUB)

    def call(**claims):
        response = client.get("/api/sessions", headers=bearer(token(key, sub=SUB, **claims)))
        assert response.status_code == 200

    call()
    assert last_login(db_app) is None
    call(iat=1_700_000_000)
    expected = datetime.fromtimestamp(1_700_000_000, UTC)
    assert last_login(db_app) == expected
    call(iat=1_600_000_000)
    assert last_login(db_app) == expected
    call(iat=1_700_000_100)
    assert last_login(db_app) == datetime.fromtimestamp(1_700_000_100, UTC)


def test_database_failure_refuses_the_request(key):
    app = create_app(
        Settings(database_url="postgresql+psycopg://u:p@127.0.0.1:1/none", _env_file=None)
    )
    use_auth0(app, key)
    ran = []

    from app.api.deps import Owner

    @app.get("/test-owner")
    def _owner(owner: Owner) -> None:
        ran.append(owner)

    client = TestClient(app, raise_server_exceptions=False)
    assert client.get("/test-owner", headers=bearer(token(key))).status_code == 500
    assert ran == []


@pytest.mark.parametrize(
    "claims,is_admin",
    [
        ({"permissions": ["other", "manage:accounts"]}, True),
        ({"permissions": ["other"]}, False),
        ({"permissions": "manage:accounts"}, False),
        ({}, False),
    ],
)
def test_me_reports_admin(client, db_app, key, claims, is_admin):
    add_account(db_app, SUB, name="BS. An", email="an@x.test")
    response = client.get("/api/me", headers=bearer(token(key, sub=SUB, **claims)))
    assert response.json() == {
        "name": "BS. An",
        "email": "an@x.test",
        "is_admin": is_admin,
        "can_use_sessions": not is_admin,
    }


def test_me_without_login_is_a_nameless_admin(db_client):
    body = {"name": None, "email": None, "is_admin": True, "can_use_sessions": True}
    assert db_client.get("/api/me").json() == body
