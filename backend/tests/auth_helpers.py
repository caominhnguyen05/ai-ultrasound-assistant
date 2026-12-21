"""Offline Auth0 tokens for tests: an RSA key made in the test signs the JWTs, and the app's
verifier resolves to its public key. No call to Auth0."""

import time
from typing import Any

import jwt
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa

from app.auth.verifier import Auth0Verifier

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
