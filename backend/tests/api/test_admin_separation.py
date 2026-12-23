"""An admin manages accounts and does not work with exam sessions (D109)."""

import pytest
from fastapi.testclient import TestClient

from tests.api.test_account_gate import protected_routes
from tests.auth_helpers import add_account, bearer, make_key, token, use_auth0

SUB = "auth0|admin"
REFUSED = {
    "code": "admin_no_sessions",
    "message_vi": "Tài khoản quản trị không dùng chức năng phiên khám.",
}


@pytest.fixture(scope="module")
def key():
    return make_key()


@pytest.fixture
def client(db_app, key):
    use_auth0(db_app, key)
    add_account(db_app, SUB)
    return TestClient(db_app, raise_server_exceptions=False)


@pytest.fixture
def admin(key):
    return bearer(token(key, sub=SUB, permissions=["manage:accounts"]))


def test_an_admin_is_refused_on_every_session_route(client, db_app, admin):
    routes = [
        (method, path)
        for method, path in protected_routes(db_app)
        if path != "/api/me" and not path.startswith("/api/admin")
    ]
    assert len(routes) >= 8
    for method, path in routes:
        response = client.request(method, path, headers=admin)
        assert (response.status_code, response.json()) == (403, REFUSED), (method, path)


def test_me_says_who_may_use_sessions(client, key, admin):
    me = client.get("/api/me", headers=admin).json()
    assert (me["is_admin"], me["can_use_sessions"]) == (True, False)
    doctor = client.get("/api/me", headers=bearer(token(key, sub=SUB))).json()
    assert (doctor["is_admin"], doctor["can_use_sessions"]) == (False, True)


def test_without_login_the_local_user_keeps_both(db_client):
    assert db_client.get("/api/sessions").status_code == 200
    me = db_client.get("/api/me").json()
    assert (me["is_admin"], me["can_use_sessions"]) == (True, True)
