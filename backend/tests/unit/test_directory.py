"""The Auth0 account directory, offline: `httpx.MockTransport` stands in for Auth0."""

import json
import logging
import string
from urllib.parse import parse_qs

import httpx
import pytest

from app.auth.directory import (
    Auth0Directory,
    DirectoryError,
    DirectoryUser,
    MockDirectory,
    UnconfiguredDirectory,
    build_directory,
)
from app.core.config import Settings
from app.core.logging import configure_logging

DOMAIN = "tenant.example.auth0.com"
CONNECTION = "Username-Password-Authentication"
AN = {"user_id": "auth0|an", "email": "An@x.test", "name": "BS. An"}
AN_USER = DirectoryUser(sub="auth0|an", email="an@x.test", name="BS. An", blocked=False)


class FakeAuth0:
    """Answers the token call itself; every other request goes to `reply`."""

    def __init__(self, reply=None, expires_in=86400):
        self.reply = reply or (lambda request: httpx.Response(200, json={}))
        self.expires_in = expires_in
        self.token_requests = []
        self.requests = []

    def __call__(self, request):
        assert request.url.scheme == "https" and request.url.host == DOMAIN
        if request.url.path == "/oauth/token":
            self.token_requests.append(json.loads(request.content))
            return httpx.Response(
                200, json={"access_token": "mgmt-token", "expires_in": self.expires_in}
            )
        self.requests.append(request)
        return self.reply(request)


def directory(fake):
    client = httpx.Client(transport=httpx.MockTransport(fake))
    return Auth0Directory(DOMAIN, "web-id", "m2m-id", "m2m-secret", client=client)


def body(request):
    return json.loads(request.content)


def test_asks_for_a_management_token():
    fake = FakeAuth0(lambda r: httpx.Response(200, json=[]))
    directory(fake).find_by_email("an@x.test")
    assert fake.token_requests == [
        {
            "grant_type": "client_credentials",
            "client_id": "m2m-id",
            "client_secret": "m2m-secret",
            "audience": f"https://{DOMAIN}/api/v2/",
        }
    ]
    assert fake.requests[0].headers["authorization"] == "Bearer mgmt-token"


def test_token_is_reused():
    fake = FakeAuth0(lambda r: httpx.Response(200, json=[]))
    d = directory(fake)
    d.find_by_email("a@x.test")
    d.find_by_email("b@x.test")
    assert len(fake.token_requests) == 1


def test_a_token_about_to_expire_is_replaced():
    fake = FakeAuth0(lambda r: httpx.Response(200, json=[]), expires_in=30)
    d = directory(fake)
    d.find_by_email("a@x.test")
    d.find_by_email("b@x.test")
    assert len(fake.token_requests) == 2


def test_create_user():
    fake = FakeAuth0(lambda r: httpx.Response(201, json=AN))
    assert directory(fake).create_user("an@x.test", "BS. An") == AN_USER
    (request,) = fake.requests
    assert (request.method, request.url.path) == ("POST", "/api/v2/users")
    sent = body(request)
    sent.pop("password")
    assert sent == {
        "email": "an@x.test",
        "name": "BS. An",
        "connection": CONNECTION,
        "email_verified": False,
        "verify_email": False,
    }


def test_password_is_random_and_never_returned():
    fake = FakeAuth0(lambda r: httpx.Response(201, json=AN))
    d = directory(fake)
    users = [d.create_user("an@x.test", "BS. An") for _ in range(2)]
    first, second = (body(r)["password"] for r in fake.requests)
    assert first != second
    for password in (first, second):
        assert 32 <= len(password) <= 72
        for kind in (string.ascii_uppercase, string.ascii_lowercase, string.digits):
            assert set(password) & set(kind)
        assert set(password) & set(string.punctuation)
        assert all(password not in repr(user) for user in users)


def test_create_user_reports_an_existing_email():
    fake = FakeAuth0(lambda r: httpx.Response(409, json={"message": "an@x.test exists"}))
    with pytest.raises(DirectoryError) as caught:
        directory(fake).create_user("an@x.test", "BS. An")
    assert caught.value.kind == "exists"
    assert "an@x.test" not in str(caught.value)


def test_find_by_email():
    social = {"user_id": "google-oauth2|1", "email": "an@x.test", "name": "Other"}
    fake = FakeAuth0(lambda r: httpx.Response(200, json=[social, {**AN, "blocked": True}]))
    found = directory(fake).find_by_email("an@x.test")
    assert found == DirectoryUser("auth0|an", "an@x.test", "BS. An", blocked=True)
    (request,) = fake.requests
    assert (request.method, request.url.path) == ("GET", "/api/v2/users-by-email")
    assert dict(request.url.params) == {"email": "an@x.test"}


def test_find_by_email_ignores_other_connections():
    social = {"user_id": "google-oauth2|1", "email": "an@x.test", "name": "Other"}
    fake = FakeAuth0(lambda r: httpx.Response(200, json=[social]))
    assert directory(fake).find_by_email("an@x.test") is None


def test_rename():
    fake = FakeAuth0(lambda r: httpx.Response(200, json=AN))
    directory(fake).rename("auth0|an", "BS. Bình")
    (request,) = fake.requests
    assert request.method == "PATCH"
    assert request.url.raw_path == b"/api/v2/users/auth0%7Can"
    assert body(request) == {"name": "BS. Bình"}


def test_send_password_email():
    fake = FakeAuth0(lambda r: httpx.Response(200, text="We've just sent you an email."))
    directory(fake).send_password_email("an@x.test")
    (request,) = fake.requests
    assert (request.method, request.url.path) == ("POST", "/dbconnections/change_password")
    assert body(request) == {
        "client_id": "web-id",
        "email": "an@x.test",
        "connection": CONNECTION,
    }


def test_list_users_reads_every_page():
    def reply(request):
        params = parse_qs(request.url.query.decode())
        assert request.url.path == "/api/v2/users" and params["per_page"] == ["100"]
        page = int(params["page"][0])
        count = 100 if page == 0 else 2
        users = [
            {"user_id": f"auth0|{page}-{i}", "email": f"{page}-{i}@x.test", "name": "N"}
            for i in range(count)
        ]
        return httpx.Response(200, json=[*users[1:], {**users[0], "user_id": "sms|1"}])

    users = directory(FakeAuth0(reply)).list_users()
    assert len(users) == 100  # 99 + 1: the two users of another connection are left out
    assert all(u.sub.startswith("auth0|") for u in users)


def test_a_user_without_a_name_is_named_by_email():
    fake = FakeAuth0(lambda r: httpx.Response(200, json=[{**AN, "name": None}]))
    assert directory(fake).find_by_email("an@x.test").name == "an@x.test"


def _timeout(request):
    raise httpx.ConnectTimeout("an@x.test timed out")


@pytest.mark.parametrize(
    "reply",
    [
        _timeout,
        lambda r: httpx.Response(401, json={"message": "an@x.test"}),
        lambda r: httpx.Response(429),
        lambda r: httpx.Response(500),
        lambda r: httpx.Response(200, text="<html>"),
        lambda r: httpx.Response(200, json={"unexpected": 1}),
    ],
    ids=["timeout", "401", "429", "500", "not_json", "wrong_shape"],
)
def test_timeouts_and_errors_become_failed(reply):
    with pytest.raises(DirectoryError) as caught:
        directory(FakeAuth0(reply)).find_by_email("an@x.test")
    assert caught.value.kind == "failed"
    assert "an@x.test" not in str(caught.value)


@pytest.mark.parametrize("status", [400, 401, 403])
def test_a_refused_management_login_is_failed(status):
    client = httpx.Client(transport=httpx.MockTransport(lambda r: httpx.Response(status)))
    d = Auth0Directory(DOMAIN, "web-id", "m2m-id", "bad", client=client)
    with pytest.raises(DirectoryError) as caught:
        d.create_user("an@x.test", "BS. An")
    assert caught.value.kind == "failed"


def test_no_email_in_logs(caplog):
    """httpx logs each request address at INFO, and this one holds the email."""
    configure_logging("INFO")
    caplog.set_level(logging.INFO)
    fake = FakeAuth0(lambda r: httpx.Response(200, json=[AN]))
    directory(fake).find_by_email("an@x.test")
    text = caplog.text
    assert "an@x.test" not in text and "an%40x.test" not in text


def test_mock_directory_behaves_like_auth0():
    d = MockDirectory()
    user = d.create_user("an@x.test", "BS. An")
    assert d.find_by_email("an@x.test") == user
    with pytest.raises(DirectoryError) as caught:
        d.create_user("an@x.test", "BS. An")
    assert caught.value.kind == "exists"
    d.rename(user.sub, "BS. Bình")
    d.send_password_email("an@x.test")
    assert [u.name for u in d.list_users()] == ["BS. Bình"]
    assert d.emails_sent == ["an@x.test"]
    d.fail_on.add("rename")
    with pytest.raises(DirectoryError):
        d.rename(user.sub, "BS. Chi")


FULL = {
    "auth_provider": "auth0",
    "auth0_domain": DOMAIN,
    "auth0_audience": "aud",
    "auth0_client_id": "web-id",
    "auth0_mgmt_client_id": "m2m-id",
    "auth0_mgmt_client_secret": "m2m-secret",
}


def settings(**values):
    return Settings(database_url="postgresql://h/db", _env_file=None, **values)


def test_build_directory_follows_the_settings():
    assert isinstance(build_directory(settings(**FULL)), Auth0Directory)
    assert isinstance(build_directory(settings(auth_provider="disabled")), MockDirectory)


@pytest.mark.parametrize(
    "missing", ["auth0_client_id", "auth0_mgmt_client_id", "auth0_mgmt_client_secret"]
)
def test_missing_settings_give_the_unconfigured_directory(missing):
    d = build_directory(settings(**{**FULL, missing: " "}))
    assert isinstance(d, UnconfiguredDirectory)
    for call in (
        lambda: d.create_user("a@x.test", "A"),
        lambda: d.find_by_email("a@x.test"),
        lambda: d.rename("auth0|1", "A"),
        lambda: d.send_password_email("a@x.test"),
        d.list_users,
    ):
        with pytest.raises(DirectoryError) as caught:
            call()
        assert caught.value.kind == "unconfigured"


def test_a_corrected_permission_works_without_a_restart():
    """The cached management token keeps its old scopes, so a refusal fetches a new one."""
    answers = iter([httpx.Response(403), httpx.Response(200, json=AN)])
    fake = FakeAuth0(lambda r: next(answers))
    directory(fake).rename("auth0|an", "BS. An")
    assert (len(fake.token_requests), len(fake.requests)) == (2, 2)


def test_a_lasting_refusal_is_tried_twice_only():
    fake = FakeAuth0(lambda r: httpx.Response(403))
    with pytest.raises(DirectoryError) as caught:
        directory(fake).rename("auth0|an", "BS. An")
    assert caught.value.kind == "failed"
    assert len(fake.requests) == 2


@pytest.mark.parametrize(
    "reply,expected",
    [(lambda r: httpx.Response(429), "status=429"), (_timeout, "ConnectTimeout")],
)
def test_failures_are_logged_without_private_data(caplog, reply, expected):
    configure_logging("INFO")
    d = directory(FakeAuth0(reply))
    for call in (
        lambda: d.rename("auth0|an", "BS. An"),
        lambda: d.find_by_email("an@x.test"),
        lambda: d.send_password_email("an@x.test"),
    ):
        with pytest.raises(DirectoryError):
            call()
    lines = [r.getMessage() for r in caplog.records if r.name == "app.directory"]
    assert len(lines) == 3 and all(expected in line for line in lines)
    assert "rename" in lines[0] and "send_password_email" in lines[2]
    for private in ("x.test", "auth0|", "auth0%7C", "BS. An", "secret", "mgmt-token"):
        assert private not in caplog.text


def test_create_user_reports_a_refused_email():
    fake = FakeAuth0(lambda r: httpx.Response(400, json={"message": "invalid email"}))
    with pytest.raises(DirectoryError) as caught:
        directory(fake).create_user("an@x.test,", "BS. An")
    assert caught.value.kind == "invalid"


def test_users_of_other_connections_may_have_no_email():
    fake = FakeAuth0(lambda r: httpx.Response(200, json=[{"user_id": "sms|1"}, AN]))
    assert directory(fake).list_users() == [AN_USER]
