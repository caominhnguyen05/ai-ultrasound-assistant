import logging
import re
import time
import uuid

import jwt
import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi.testclient import TestClient

from app.auth.verifier import Auth0Verifier
from app.core.config import Settings
from app.main import create_app

DOMAIN = "tenant.example.auth0.com"
AUDIENCE = "https://ai-ultrasound-api"
URL = "postgresql+psycopg://u:p@127.0.0.1:1/none"


@pytest.fixture(scope="module")
def key():
    return rsa.generate_private_key(public_exponent=65537, key_size=2048)


def _token(key, **over) -> str:
    now = int(time.time())
    claims = {"iss": f"https://{DOMAIN}/", "aud": AUDIENCE, "sub": "auth0|1", "exp": now + 600}
    claims.update(over)
    pem = key.private_bytes(
        serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()
    )
    return jwt.encode(claims, pem, algorithm="RS256")


def _auth0_app(key):
    settings = Settings(
        database_url=URL,
        auth_provider="auth0",
        auth0_domain=DOMAIN,
        auth0_audience=AUDIENCE,
        _env_file=None,
    )
    app = create_app(settings)
    app.state.verifier = Auth0Verifier(DOMAIN, AUDIENCE, key_resolver=lambda _t: key.public_key())
    return app


@pytest.fixture
def app(key):
    return _auth0_app(key)


@pytest.fixture
def client(app):
    return TestClient(app, raise_server_exceptions=False)


def _protected_routes(app):
    """Every (method, path) under /api except health, from the OpenAPI document (it also sees
    routes added through nested routers), with path parameters filled in."""
    found = []
    for path, operations in app.openapi()["paths"].items():
        if not path.startswith("/api") or path == "/api/health":
            continue
        filled = re.sub(r"\{[^}]+\}", lambda _m: str(uuid.uuid4()), path)
        found.extend((method.upper(), filled) for method in operations)
    return found


def test_the_route_list_is_not_empty(app):
    assert len(_protected_routes(app)) >= 12


def test_every_route_requires_a_token(app, client):
    for method, path in _protected_routes(app):
        response = client.request(method, path)
        assert response.status_code == 401, (method, path)
        assert response.json() == {"code": "unauthenticated", "message_vi": "Cần đăng nhập."}
        assert response.headers["www-authenticate"] == "Bearer"


def test_a_valid_token_gets_past_authentication_on_every_route(app, client, key):
    headers = {"Authorization": f"Bearer {_token(key)}"}
    for method, path in _protected_routes(app):
        assert client.request(method, path, headers=headers).status_code != 401, (method, path)


@pytest.mark.parametrize(
    "over",
    [{"exp": int(time.time()) - 5}, {"aud": "https://other"}, {"iss": "https://evil.example/"}],
    ids=["expired", "wrong_audience", "wrong_issuer"],
)
def test_bad_tokens_are_refused(client, key, over):
    response = client.get(
        "/api/sessions", headers={"Authorization": f"Bearer {_token(key, **over)}"}
    )
    assert response.status_code == 401


def test_a_token_from_another_key_is_refused(client):
    other = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    response = client.get("/api/sessions", headers={"Authorization": f"Bearer {_token(other)}"})
    assert response.status_code == 401


@pytest.mark.parametrize("header", ["Basic dXNlcjpwYXNz", "Bearer", "Bearer ", "token abc", ""])
def test_other_authorization_headers_are_refused(client, header):
    assert client.get("/api/sessions", headers={"Authorization": header}).status_code == 401


def test_health_needs_no_token(client):
    assert client.get("/api/health").status_code in (200, 503)


def test_a_refused_token_is_not_echoed_or_logged(client, key, caplog):
    token = _token(key, aud="https://other")
    with caplog.at_level(logging.DEBUG):
        response = client.get("/api/sessions", headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 401
    assert token not in response.text
    assert all(token not in record.getMessage() for record in caplog.records)
    assert all("auth0|1" not in record.getMessage() for record in caplog.records)


def test_disabled_provider_lets_requests_through_and_warns_at_startup(caplog):
    settings = Settings(database_url=URL, auth_provider="disabled", _env_file=None)
    with caplog.at_level(logging.WARNING):
        app = create_app(settings)
    client = TestClient(app, raise_server_exceptions=False)
    assert client.get("/api/sessions").status_code != 401
    assert sum("AUTH_PROVIDER=disabled" in r.getMessage() for r in caplog.records) == 1


def test_auth0_without_domain_stops_startup():
    settings = Settings(database_url=URL, auth_provider="auth0", _env_file=None)
    with pytest.raises(RuntimeError, match="AUTH0_DOMAIN"):
        create_app(settings)


@pytest.mark.parametrize("sub", [None, "", "   ", 123], ids=["missing", "empty", "blank", "number"])
def test_token_without_a_usable_sub_is_rejected(client, key, sub):
    over = {"sub": sub} if sub is not None else {}
    token = _token(key, **over)
    if sub is None:
        claims = jwt.decode(token, options={"verify_signature": False})
        claims.pop("sub")
        pem = key.private_bytes(
            serialization.Encoding.PEM,
            serialization.PrivateFormat.PKCS8,
            serialization.NoEncryption(),
        )
        token = jwt.encode(claims, pem, algorithm="RS256")
    response = client.get("/api/sessions", headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 401
    assert response.json() == {"code": "unauthenticated", "message_vi": "Cần đăng nhập."}
    assert response.headers["www-authenticate"] == "Bearer"


def test_owner_is_the_token_sub(app, key):
    from app.api.deps import Owner

    @app.get("/test-owner")
    def _owner(owner: Owner) -> dict[str, str]:
        return {"owner": owner}

    client = TestClient(app)
    response = client.get(
        "/test-owner", headers={"Authorization": f"Bearer {_token(key, sub='auth0|42')}"}
    )
    assert response.json() == {"owner": "auth0|42"}


def test_disabled_provider_acts_as_local_dev():
    from app.api.deps import Owner

    app = create_app(Settings(database_url=URL, auth_provider="disabled", _env_file=None))

    @app.get("/test-owner")
    def _owner(owner: Owner) -> dict[str, str]:
        return {"owner": owner}

    assert TestClient(app).get("/test-owner").json() == {"owner": "local|dev"}
