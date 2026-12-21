"""Access-token verification for the API (D88). The browser never calls this API directly:
the Next.js proxy adds the bearer token, and every request is checked here."""

from collections.abc import Callable
from typing import Any, Protocol

import jwt
from jwt import PyJWKClient


class TokenError(Exception):
    """The token is invalid for this API (malformed, expired, wrong audience...). Never holds it."""


class TokenVerifier(Protocol):
    requires_token: bool

    def verify(self, token: str) -> dict[str, Any]: ...


LOCAL_DEV_SUB = "local|dev"
"""The single owner every request acts as when AUTH_PROVIDER=disabled (D90)."""


class DisabledVerifier:
    """Accepts every request as LOCAL_DEV_SUB. Tests and local development only
    (AUTH_PROVIDER=disabled)."""

    requires_token = False

    def verify(self, token: str) -> dict[str, Any]:
        return {"sub": LOCAL_DEV_SUB}


class Auth0Verifier:
    """Validates RS256 access tokens issued by one Auth0 tenant for one API audience."""

    requires_token = True

    def __init__(
        self,
        domain: str,
        audience: str,
        key_resolver: Callable[[str], Any] | None = None,
    ) -> None:
        self._issuer = f"https://{domain}/"
        self._audience = audience
        if key_resolver is None:
            client = PyJWKClient(f"https://{domain}/.well-known/jwks.json", cache_keys=True)
            key_resolver = lambda token: client.get_signing_key_from_jwt(token).key  # noqa: E731
        self._resolve_key = key_resolver

    def verify(self, token: str) -> dict[str, Any]:
        try:
            key = self._resolve_key(token)
            return jwt.decode(
                token,
                key,
                algorithms=["RS256"],
                audience=self._audience,
                issuer=self._issuer,
                options={"require": ["exp", "iss", "aud"]},
            )
        except Exception as exc:  # PyJWTError, resolver/network failures: all mean "not valid"
            raise TokenError(type(exc).__name__) from None
