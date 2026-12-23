"""Account management: who may do it, what it changes, and what it must never show."""

import re
import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.auth.directory import DirectoryError, DirectoryUser, MockDirectory, UnconfiguredDirectory
from tests.auth_helpers import add_account, bearer, make_key, token, use_auth0

ADMIN = "auth0|admin"
DOCTOR = "auth0|doctor"
AN = {"name": "BS. An", "email": "an@x.test"}
ACCOUNTS = "/api/admin/accounts"
FAILED = {
    "code": "account_service_failed",
    "message_vi": "Không kết nối được dịch vụ tài khoản. Vui lòng thử lại.",
}


@pytest.fixture(scope="module")
def key():
    return make_key()


@pytest.fixture
def directory(db_app):
    db_app.state.directory = MockDirectory()
    return db_app.state.directory


@pytest.fixture
def client(db_app, key, directory):
    use_auth0(db_app, key)
    add_account(db_app, ADMIN, name="Quản Trị")
    return TestClient(db_app, raise_server_exceptions=False)


@pytest.fixture
def admin(key):
    return bearer(token(key, sub=ADMIN, permissions=["manage:accounts"]))


@pytest.fixture
def doctor(key):
    return bearer(token(key, sub=DOCTOR))


@pytest.fixture
def doctor_id(client, db_app):
    return str(add_account(db_app, DOCTOR, name="BS. Đỗ Bình", email="binh@x.test"))


def accounts(client, admin, **params):
    response = client.get(ACCOUNTS, params=params, headers=admin)
    assert response.status_code == 200, response.text
    return response.json()


def actions(client, admin, **params):
    response = client.get("/api/admin/actions", params=params, headers=admin)
    assert response.status_code == 200, response.text
    return response.json()


def names(page):
    return [a["name"] for a in page["items"]]


def test_every_admin_route_refuses_a_doctor(client, db_app, doctor, doctor_id):
    routes = [
        (method.upper(), re.sub(r"\{[^}]+\}", doctor_id, path))
        for path, operations in db_app.openapi()["paths"].items()
        if path.startswith("/api/admin")
        for method in operations
    ]
    assert len(routes) >= 7
    for method, path in routes:
        response = client.request(method, path, headers=doctor, json=AN)
        assert response.status_code == 403, (method, path)
        assert response.json() == {
            "code": "admin_required",
            "message_vi": "Bạn không có quyền quản trị.",
        }


def test_create_account(client, admin, directory):
    response = client.post(ACCOUNTS, json=AN, headers=admin)
    assert response.status_code == 201, response.text
    body = response.json()
    assert (body["email_sent"], body["already_in_auth0"]) == (True, False)
    account = body["account"]
    assert (account["name"], account["email"]) == ("BS. An", "an@x.test")
    assert (account["status"], account["session_count"]) == ("active", 0)
    assert (account["last_login_at"], account["is_self"]) == (None, False)
    assert directory.emails_sent == ["an@x.test"]
    assert [u.email for u in directory.list_users()] == ["an@x.test"]
    (log,) = actions(client, admin)["items"]
    assert (log["action"], log["actor_name"]) == ("create", "Quản Trị")
    assert (log["account_name"], log["account_email"]) == ("BS. An", "an@x.test")


def test_a_created_doctor_can_use_the_app(client, admin, directory, key):
    client.post(ACCOUNTS, json=AN, headers=admin)
    (user,) = directory.list_users()
    assert client.get("/api/sessions", headers=bearer(token(key, sub=user.sub))).status_code == 200


def test_create_normalises_the_email(client, admin):
    body = {"name": "  BS. An ", "email": " An@X.Test "}
    account = client.post(ACCOUNTS, json=body, headers=admin).json()["account"]
    assert (account["name"], account["email"]) == ("BS. An", "an@x.test")


@pytest.mark.parametrize(
    "body",
    [
        {**AN, "name": "  "},
        {**AN, "name": "x" * 101},
        {**AN, "email": "an"},
        {**AN, "email": "an@x"},
        {**AN, "email": "a n@x.test"},
        {**AN, "email": f"{'a' * 250}@x.test"},
        {"name": "BS. An"},
    ],
)
def test_bad_input_is_refused(client, admin, directory, body):
    assert client.post(ACCOUNTS, json=body, headers=admin).status_code == 422
    assert directory.calls == []


def test_duplicate_email_is_refused(client, admin, directory):
    client.post(ACCOUNTS, json=AN, headers=admin)
    directory.calls.clear()
    response = client.post(ACCOUNTS, json={**AN, "email": "AN@x.test"}, headers=admin)
    assert response.status_code == 409
    assert response.json() == {
        "code": "account_exists",
        "message_vi": "Email này đã có tài khoản.",
    }
    assert directory.calls == []


def test_create_can_be_repeated_after_a_database_failure(client, admin, directory, key):
    """The first try made the Auth0 user and then stopped before the app saved it."""
    directory.add(DirectoryUser("auth0|half", "an@x.test", "Old name", blocked=False))
    response = client.post(ACCOUNTS, json=AN, headers=admin)
    assert response.status_code == 201, response.text
    assert response.json()["already_in_auth0"] is True
    assert response.json()["email_sent"] is False
    assert directory.emails_sent == []
    assert directory.find_by_email("an@x.test").name == "BS. An"
    assert client.get("/api/me", headers=bearer(token(key, sub="auth0|half"))).status_code == 200


def test_blocked_auth0_user_is_refused(client, admin, directory):
    directory.add(DirectoryUser("auth0|x", "an@x.test", "An", blocked=True))
    response = client.post(ACCOUNTS, json=AN, headers=admin)
    assert response.status_code == 409
    assert response.json() == {
        "code": "auth0_user_blocked",
        "message_vi": "Email này đang bị chặn trên Auth0. Hãy bỏ chặn trên Auth0 trước.",
    }
    assert accounts(client, admin)["total"] == 0


def test_failed_email_is_reported(client, admin, directory):
    directory.fail_on.add("send_password_email")
    response = client.post(ACCOUNTS, json=AN, headers=admin)
    assert response.status_code == 201
    assert response.json()["email_sent"] is False
    assert accounts(client, admin, q="an@x.test")["total"] == 1
    assert [a["action"] for a in actions(client, admin)["items"]] == ["create"]


def test_auth0_failure_changes_nothing(client, admin, directory, doctor_id):
    directory.fail_on |= {"create_user", "rename", "send_password_email"}
    responses = [
        client.post(ACCOUNTS, json=AN, headers=admin),
        client.patch(f"{ACCOUNTS}/{doctor_id}", json={"name": "Tên Mới"}, headers=admin),
        client.post(f"{ACCOUNTS}/{doctor_id}/resend-email", headers=admin),
    ]
    assert [(r.status_code, r.json()) for r in responses] == [(502, FAILED)] * 3
    assert names(accounts(client, admin)) == ["BS. Đỗ Bình"]
    assert actions(client, admin)["total"] == 0


def test_unconfigured_service_is_reported(client, admin, db_app):
    db_app.state.directory = UnconfiguredDirectory()
    response = client.post(ACCOUNTS, json=AN, headers=admin)
    assert response.status_code == 503
    assert response.json() == {
        "code": "account_service_unconfigured",
        "message_vi": "Chưa cấu hình dịch vụ tài khoản.",
    }


def test_rename(client, admin, directory, doctor_id):
    directory.add(DirectoryUser(DOCTOR, "binh@x.test", "BS. Đỗ Bình", blocked=False))
    response = client.patch(f"{ACCOUNTS}/{doctor_id}", json={"name": " BS. Lê Chi "}, headers=admin)
    assert response.status_code == 200, response.text
    assert response.json()["name"] == "BS. Lê Chi"
    assert directory.find_by_email("binh@x.test").name == "BS. Lê Chi"
    assert names(accounts(client, admin, q="le chi")) == ["BS. Lê Chi"]
    assert accounts(client, admin, q="do binh")["total"] == 0
    assert [a["action"] for a in actions(client, admin)["items"]] == ["rename"]


def test_resend_email(client, admin, directory, doctor_id):
    response = client.post(f"{ACCOUNTS}/{doctor_id}/resend-email", headers=admin)
    assert response.status_code == 204
    assert directory.emails_sent == ["binh@x.test"]
    assert [a["action"] for a in actions(client, admin)["items"]] == ["resend_email"]


def test_lock_and_unlock(client, admin, doctor, doctor_id, directory):
    assert client.get("/api/sessions", headers=doctor).status_code == 200
    locked = client.post(f"{ACCOUNTS}/{doctor_id}/lock", headers=admin)
    assert (locked.status_code, locked.json()["status"]) == (200, "locked")
    assert client.get("/api/sessions", headers=doctor).status_code == 403
    unlocked = client.post(f"{ACCOUNTS}/{doctor_id}/unlock", headers=admin)
    assert (unlocked.status_code, unlocked.json()["status"]) == (200, "active")
    assert client.get("/api/sessions", headers=doctor).status_code == 200
    assert directory.calls == []


def test_the_list_leaves_out_the_admin_who_reads_it(client, db_app, key, admin, doctor_id):
    """Only from the list: the row stays, because it is what lets the admin in."""
    page = accounts(client, admin)
    assert (names(page), page["total"]) == (["BS. Đỗ Bình"], 1)
    assert accounts(client, admin, q="Quản Trị")["total"] == 0
    assert client.get("/api/me", headers=admin).status_code == 200
    overview = client.get("/api/admin/overview", headers=admin).json()
    assert (overview["active_accounts"], overview["locked_accounts"]) == (1, 0)

    add_account(db_app, "auth0|admin2", name="Quản Trị Hai")
    other = bearer(token(key, sub="auth0|admin2", permissions=["manage:accounts"]))
    assert "Quản Trị" in names(accounts(client, other))


def test_cannot_lock_self(client, admin, db_app):
    with db_app.state.engine.connect() as conn:
        own_id = conn.execute(
            text("SELECT id FROM accounts WHERE auth0_sub = :sub"), {"sub": ADMIN}
        ).scalar_one()
    response = client.post(f"{ACCOUNTS}/{own_id}/lock", headers=admin)
    assert response.status_code == 409
    assert response.json() == {
        "code": "cannot_lock_self",
        "message_vi": "Bạn không thể tự khóa tài khoản của mình.",
    }
    assert client.get("/api/me", headers=admin).status_code == 200


def test_repeated_lock_logs_once(client, admin, doctor_id):
    for _ in range(2):
        assert client.post(f"{ACCOUNTS}/{doctor_id}/lock", headers=admin).status_code == 200
    assert actions(client, admin)["total"] == 1


def test_log_lists_actions_newest_first(client, admin, doctor_id):
    for action in ("lock", "unlock", "resend-email"):
        client.post(f"{ACCOUNTS}/{doctor_id}/{action}", headers=admin)
    page = actions(client, admin, page=1, limit=2)
    assert [a["action"] for a in page["items"]] == ["resend_email", "unlock"]
    assert (page["total"], page["page"], page["limit"]) == (3, 1, 2)
    assert [a["action"] for a in actions(client, admin, page=2, limit=2)["items"]] == ["lock"]


def test_unknown_account_is_404(client, admin):
    base = f"{ACCOUNTS}/{uuid.uuid4()}"
    responses = [client.patch(base, json={"name": "X"}, headers=admin)]
    responses += [
        client.post(f"{base}/{a}", headers=admin) for a in ("lock", "unlock", "resend-email")
    ]
    body = {"code": "account_not_found", "message_vi": "Không tìm thấy tài khoản."}
    assert [(r.status_code, r.json()) for r in responses] == [(404, body)] * 4


def test_accounts_are_searched_and_paged(client, db_app, admin, doctor_id):
    add_account(db_app, "auth0|phuc", name="BS. Phúc")
    assert names(accounts(client, admin)) == ["BS. Đỗ Bình", "BS. Phúc"]
    assert names(accounts(client, admin, q="ĐỖ")) == ["BS. Đỗ Bình"]
    assert names(accounts(client, admin, q="BINH@")) == ["BS. Đỗ Bình"]
    assert accounts(client, admin, q="%")["total"] == 0
    page = accounts(client, admin, page=2, limit=1)
    assert (names(page), page["total"]) == (["BS. Phúc"], 2)
    beyond = accounts(client, admin, page=9)
    assert (beyond["items"], beyond["total"]) == ([], 2)


def new_session(client, headers):
    response = client.post(
        "/api/sessions",
        json={
            "patient_name": "Nguyễn Văn An",
            "patient_code": "A-001",
            "synthetic_confirmed": True,
        },
        headers=headers,
    )
    assert response.status_code == 201, response.text
    return response.json()["id"]


def test_session_count_is_per_doctor(client, admin, doctor, doctor_id):
    new_session(client, doctor)
    new_session(client, doctor)
    counts = {a["name"]: a["session_count"] for a in accounts(client, admin)["items"]}
    assert counts == {"BS. Đỗ Bình": 2}


def test_an_admin_cannot_open_a_doctors_session(client, admin, doctor, doctor_id):
    sid = new_session(client, doctor)
    response = client.get(f"/api/sessions/{sid}", headers=admin)
    assert (response.status_code, response.json()["code"]) == (403, "admin_no_sessions")


def test_no_private_data(client, db_app, admin, doctor, doctor_id):
    sid = new_session(client, doctor)
    client.post(f"{ACCOUNTS}/{doctor_id}/lock", headers=admin)
    paths = [
        path
        for path, operations in db_app.openapi()["paths"].items()
        if path.startswith("/api/admin") and "get" in operations
    ]
    assert len(paths) >= 2
    for path in paths:
        body = client.get(path, headers=admin).text
        for private in ("Nguyễn Văn An", "A-001", sid, "auth0|"):
            assert private not in body, (path, private)


def test_an_admin_without_login_is_logged_without_a_name(db_client, db_app):
    response = db_client.post(ACCOUNTS, json=AN)
    assert response.status_code == 201, response.text
    (log,) = db_client.get("/api/admin/actions").json()["items"]
    assert log["actor_name"] is None
    with db_app.state.engine.connect() as conn:
        assert conn.execute(text("SELECT actor_sub FROM admin_actions")).scalar() == "local|dev"


def test_an_email_auth0_refuses_is_explained(client, admin, directory, monkeypatch):
    def refuse(email, name):
        raise DirectoryError("invalid")

    monkeypatch.setattr(directory, "create_user", refuse)
    response = client.post(ACCOUNTS, json={**AN, "email": "an@x.test,"}, headers=admin)
    assert response.status_code == 422
    assert response.json() == {
        "code": "email_refused",
        "message_vi": "Auth0 không chấp nhận email này. Vui lòng kiểm tra lại.",
    }
    assert accounts(client, admin)["total"] == 0


def test_a_failed_statement_does_not_print_its_values(client, db_app):
    """The server prints unhandled errors, and SQLAlchemy puts the values in the text."""
    with pytest.raises(SQLAlchemyError) as caught, db_app.state.engine.connect() as conn:
        conn.execute(text("SELECT * FROM missing WHERE email = :e"), {"e": "an@x.test"})
    assert "an@x.test" not in str(caught.value)


def test_accounts_are_listed_by_latest_sign_in(client, db_app, admin):
    """Never signed in goes last, in name order."""
    for name, sub, signed_in in (
        ("BS. An", "auth0|an", None),
        ("BS. Bình", "auth0|binh", "2026-12-01T08:00:00+00:00"),
        ("BS. Chi", "auth0|chi", "2026-12-02T08:00:00+00:00"),
        ("BS. Dũng", "auth0|dung", None),
    ):
        add_account(db_app, sub, name=name)
        with db_app.state.engine.begin() as conn:
            conn.execute(
                text("UPDATE accounts SET last_login_at = :at WHERE auth0_sub = :sub"),
                {"at": signed_in, "sub": sub},
            )
    assert names(accounts(client, admin)) == [
        "BS. Chi",
        "BS. Bình",
        "BS. An",
        "BS. Dũng",
    ]
    assert names(accounts(client, admin, page=2, limit=2)) == ["BS. An", "BS. Dũng"]
