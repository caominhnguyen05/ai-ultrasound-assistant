"""Offline Auth0 tokens for tests: an RSA key made in the test signs the JWTs, and the app's
verifier resolves to its public key. No call to Auth0."""

import time
import uuid
from typing import Any

import jwt
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa

from app.auth.verifier import Auth0Verifier
from app.domain.search import search_key
from app.storage.models import AccountRow

DOMAIN = "tenant.example.auth0.com"
AUDIENCE = "https://ai-ultrasound-api"


def make_key() -> rsa.RSAPrivateKey:
    return rsa.generate_private_key(public_exponent=65537, key_size=2048)


def token(key: rsa.RSAPrivateKey, sub: str = "auth0|1", **over: Any) -> str:
    now = int(time.time())
    claims = {"iss": f"https://{DOMAIN}/", "aud": AUDIENCE, "sub": sub, "exp": now + 600}
    claims.update(over)
    pem = key.private_bytes(
        serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()
    )
    return jwt.encode(claims, pem, algorithm="RS256")


def use_auth0(app: Any, key: rsa.RSAPrivateKey) -> None:
    app.state.verifier = Auth0Verifier(DOMAIN, AUDIENCE, key_resolver=lambda _t: key.public_key())


def bearer(value: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {value}"}


class OpenGate:
    """Lets every account in; for tests that have no database."""

    def check(self, claims: dict[str, Any]) -> None:
        return None


def add_account(
    app: Any, sub: str, *, status: str = "active", name: str = "BS. Test", email: str | None = None
) -> uuid.UUID:
    """An `accounts` row, so that a token with this `sub` may use the app."""
    email = email or f"{sub.split('|')[-1]}@x.test"
    row = AccountRow(
        auth0_sub=sub, email=email, name=name, search_key=search_key(name, email), status=status
    )
    with app.state.session_factory() as db:
        db.add(row)
        db.commit()
        return row.id
