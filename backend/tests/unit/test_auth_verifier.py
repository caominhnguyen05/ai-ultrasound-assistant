import base64
import hmac
import json
import time
from hashlib import sha256

import jwt
import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa

from app.auth.factory import build_verifier
from app.auth.verifier import Auth0Verifier, DisabledVerifier, TokenError
from app.core.config import Settings

DOMAIN = "tenant.example.auth0.com"
AUDIENCE = "https://ai-ultrasound-api"
ISSUER = f"https://{DOMAIN}/"


def _key():
    return rsa.generate_private_key(public_exponent=65537, key_size=2048)


@pytest.fixture(scope="module")
def private_key():
    return _key()


@pytest.fixture(scope="module")
def other_key():
    return _key()


def _pem(key) -> bytes:
    return key.private_bytes(
        serialization.Encoding.PEM,
        serialization.PrivateFormat.PKCS8,
        serialization.NoEncryption(),
    )


def _claims(**over):
    now = int(time.time())
    base = {"iss": ISSUER, "aud": AUDIENCE, "sub": "auth0|1", "iat": now, "exp": now + 600}
    base.update(over)
    return {k: v for k, v in base.items() if v is not None}


def _token(key, **over):
    return jwt.encode(_claims(**over), _pem(key), algorithm="RS256", headers={"kid": "k1"})


@pytest.fixture
def verifier(private_key):
    return Auth0Verifier(DOMAIN, AUDIENCE, key_resolver=lambda _token: private_key.public_key())


def test_valid_token_returns_claims(verifier, private_key):
    claims = verifier.verify(_token(private_key))
    assert claims["sub"] == "auth0|1"


def test_audience_list_containing_the_audience_passes(verifier, private_key):
    assert verifier.verify(_token(private_key, aud=[AUDIENCE, "https://x/userinfo"]))


@pytest.mark.parametrize(
    "over",
    [
        {"exp": int(time.time()) - 10},
        {"aud": "https://other-api"},
        {"iss": "https://evil.example.com/"},
        {"exp": None},
        {"iss": None},
        {"aud": None},
    ],
    ids=["expired", "wrong_aud", "wrong_iss", "no_exp", "no_iss", "no_aud"],
)
def test_bad_claims_are_rejected(verifier, private_key, over):
    with pytest.raises(TokenError):
        verifier.verify(_token(private_key, **over))


def test_token_signed_by_another_key_is_rejected(verifier, other_key):
    with pytest.raises(TokenError):
        verifier.verify(_token(other_key))


def test_alg_none_is_rejected(verifier):
    token = jwt.encode(_claims(), None, algorithm="none")
    with pytest.raises(TokenError):
        verifier.verify(token)


def _b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def test_hs256_signed_with_the_public_key_is_rejected(verifier, private_key):
    public_pem = private_key.public_key().public_bytes(
        serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo
    )
    head = _b64(json.dumps({"alg": "HS256", "typ": "JWT"}).encode())
    body = _b64(json.dumps(_claims()).encode())
    sig = _b64(hmac.new(public_pem, f"{head}.{body}".encode(), sha256).digest())
    with pytest.raises(TokenError):
        verifier.verify(f"{head}.{body}.{sig}")


@pytest.mark.parametrize("token", ["", "abc", "a.b.c", "Bearer x"])
def test_malformed_tokens_are_rejected(verifier, token):
    with pytest.raises(TokenError):
        verifier.verify(token)


def test_resolver_failure_is_a_token_error(private_key):
    def boom(_token):
        raise RuntimeError("jwks unreachable")

    with pytest.raises(TokenError):
        Auth0Verifier(DOMAIN, AUDIENCE, key_resolver=boom).verify(_token(private_key))


def test_error_message_never_contains_the_token(verifier, private_key):
    token = _token(private_key, aud="https://other-api")
    with pytest.raises(TokenError) as info:
        verifier.verify(token)
    assert token not in str(info.value)


def test_disabled_verifier_accepts_anything():
    assert DisabledVerifier().verify("") == {"sub": "local|dev"}


def _settings(**kw) -> Settings:
    return Settings(database_url="postgresql://u:p@h/db", _env_file=None, **kw)


def test_build_verifier_disabled():
    assert isinstance(build_verifier(_settings(auth_provider="disabled")), DisabledVerifier)


def test_build_verifier_auth0():
    s = _settings(auth_provider="auth0", auth0_domain=DOMAIN, auth0_audience=AUDIENCE)
    assert isinstance(build_verifier(s), Auth0Verifier)


@pytest.mark.parametrize(
    "domain,audience", [(None, AUDIENCE), (DOMAIN, None), ("  ", AUDIENCE), (DOMAIN, "")]
)
def test_build_verifier_auth0_needs_domain_and_audience(domain, audience):
    s = _settings(auth_provider="auth0", auth0_domain=domain, auth0_audience=audience)
    with pytest.raises(RuntimeError, match="AUTH0_DOMAIN and AUTH0_AUDIENCE"):
        build_verifier(s)
