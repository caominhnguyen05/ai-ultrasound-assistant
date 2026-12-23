"""Doctor accounts in Auth0: create, rename, find, and ask Auth0 to email the password link.
Errors carry a kind only, never the response or the email."""

import logging
import secrets
import threading
import time
from dataclasses import dataclass, replace
from typing import Any, Literal, Protocol
from urllib.parse import quote

import httpx

from app.core.config import Settings

CONNECTION = "Username-Password-Authentication"
_SUB_PREFIX = "auth0|"  # users of the password database; social and other logins are ignored
_PAGE_SIZE = 100

logger = logging.getLogger("app.directory")

Kind = Literal["exists", "invalid", "failed", "unconfigured"]


@dataclass(frozen=True)
class DirectoryUser:
    sub: str
    email: str
    name: str
    blocked: bool


class DirectoryError(Exception):
    def __init__(self, kind: Kind) -> None:
        super().__init__(kind)
        self.kind = kind


class AccountDirectory(Protocol):
    def create_user(self, email: str, name: str) -> DirectoryUser: ...
    def find_by_email(self, email: str) -> DirectoryUser | None: ...
    def rename(self, sub: str, name: str) -> None: ...
    def send_password_email(self, email: str) -> None: ...
    def list_users(self) -> list[DirectoryUser]: ...


def _random_password() -> str:
    """Nobody ever sees it: the doctor sets their own through the emailed link. The suffix meets
    any Auth0 password policy, and the whole stays under bcrypt's 72 bytes."""
    return secrets.token_urlsafe(32) + "aA1!"


class Auth0Directory:
    def __init__(
        self,
        domain: str,
        client_id: str,
        mgmt_client_id: str,
        mgmt_client_secret: str,
        client: httpx.Client | None = None,
    ) -> None:
        self._base = f"https://{domain}"
        self._client_id = client_id
        self._mgmt_client_id = mgmt_client_id
        self._mgmt_client_secret = mgmt_client_secret
        self._client = client or httpx.Client(timeout=10.0)
        self._lock = threading.Lock()
        self._token = ""
        self._token_until = 0.0

    def create_user(self, email: str, name: str) -> DirectoryUser:
        data = self._api(
            "create_user",
            "POST",
            "/users",
            json={
                "email": email,
                "name": name,
                "password": _random_password(),
                "connection": CONNECTION,
                "email_verified": False,
                "verify_email": False,  # the password link is the only email the doctor gets
            },
        )
        return _user(data)

    def find_by_email(self, email: str) -> DirectoryUser | None:
        users = _users(
            self._api("find_by_email", "GET", "/users-by-email", params={"email": email})
        )
        return users[0] if users else None

    def rename(self, sub: str, name: str) -> None:
        self._api("rename", "PATCH", f"/users/{quote(sub, safe='')}", json={"name": name})

    def send_password_email(self, email: str) -> None:
        _checked(
            self._send(
                "send_password_email",
                "POST",
                "/dbconnections/change_password",
                json={"client_id": self._client_id, "email": email, "connection": CONNECTION},
            )
        )

    def list_users(self) -> list[DirectoryUser]:
        found: list[DirectoryUser] = []
        page = 0
        while True:
            data = self._api(
                "list_users", "GET", "/users", params={"page": page, "per_page": _PAGE_SIZE}
            )
            found += _users(data)
            if len(data) < _PAGE_SIZE:
                return found
            page += 1

    def _api(self, operation: str, method: str, path: str, **kwargs: Any) -> Any:
        """One Management API call. A refused token is replaced once: it keeps the permissions it
        was issued with, so one from before a correction in Auth0 would fail until it expires."""
        for last_try in (False, True):
            token = self._management_token()
            response = self._send(
                operation,
                method,
                f"/api/v2{path}",
                headers={"Authorization": f"Bearer {token}"},
                **kwargs,
            )
            if response.status_code not in (401, 403) or last_try:
                break
            self._forget(token)
        return _json(_checked(response))

    def _forget(self, token: str) -> None:
        with self._lock:
            if self._token == token:
                self._token_until = 0.0

    def _management_token(self) -> str:
        with self._lock:
            if time.monotonic() >= self._token_until:
                response = self._send(
                    "management_token",
                    "POST",
                    "/oauth/token",
                    json={
                        "grant_type": "client_credentials",
                        "client_id": self._mgmt_client_id,
                        "client_secret": self._mgmt_client_secret,
                        "audience": f"{self._base}/api/v2/",
                    },
                )
                if not response.is_success:  # never "invalid": that would blame the email
                    raise DirectoryError("failed")
                data = _json(response)
                try:
                    self._token = data["access_token"]
                    self._token_until = time.monotonic() + data["expires_in"] - 60
                except (KeyError, TypeError):
                    raise DirectoryError("failed") from None
            return self._token

    def _send(self, operation: str, method: str, path: str, **kwargs: Any) -> httpx.Response:
        """Failures are logged by operation and status only: addresses and bodies hold emails."""
        try:
            response = self._client.request(method, f"{self._base}{path}", **kwargs)
        except httpx.HTTPError as exc:
            logger.warning("auth0 %s failed type=%s", operation, type(exc).__name__)
            raise DirectoryError("failed") from None
        if not response.is_success:
            logger.warning("auth0 %s failed status=%d", operation, response.status_code)
        return response


def _checked(response: httpx.Response) -> httpx.Response:
    if response.is_success:
        return response
    kinds: dict[int, Kind] = {400: "invalid", 409: "exists"}
    raise DirectoryError(kinds.get(response.status_code, "failed"))


def _json(response: httpx.Response) -> Any:
    try:
        return response.json()
    except ValueError:
        raise DirectoryError("failed") from None


def _user(data: Any) -> DirectoryUser:
    try:
        email = data["email"].lower()
        return DirectoryUser(
            sub=data["user_id"],
            email=email,
            name=(data.get("name") or "").strip() or email,
            blocked=bool(data.get("blocked")),
        )
    except (KeyError, TypeError, AttributeError):
        raise DirectoryError("failed") from None


def _users(data: Any) -> list[DirectoryUser]:
    if not isinstance(data, list):
        raise DirectoryError("failed")
    # Filter first: a user of another connection may have no email at all.
    return [
        _user(item)
        for item in data
        if isinstance(item, dict) and str(item.get("user_id", "")).startswith(_SUB_PREFIX)
    ]


class MockDirectory:
    """In memory, for tests and AUTH_PROVIDER=disabled. `fail_on` names methods that fail."""

    def __init__(self, fail_on: set[str] | None = None) -> None:
        self.fail_on = fail_on if fail_on is not None else set()
        self.calls: list[str] = []
        self.emails_sent: list[str] = []
        self._users: dict[str, DirectoryUser] = {}

    def add(self, user: DirectoryUser) -> None:
        self._users[user.sub] = user

    def _call(self, name: str) -> None:
        self.calls.append(name)
        if name in self.fail_on:
            raise DirectoryError("failed")

    def create_user(self, email: str, name: str) -> DirectoryUser:
        self._call("create_user")
        if any(u.email == email for u in self._users.values()):
            raise DirectoryError("exists")
        user = DirectoryUser(f"{_SUB_PREFIX}{secrets.token_hex(12)}", email, name, blocked=False)
        self.add(user)
        return user

    def find_by_email(self, email: str) -> DirectoryUser | None:
        self._call("find_by_email")
        return next((u for u in self._users.values() if u.email == email), None)

    def rename(self, sub: str, name: str) -> None:
        self._call("rename")
        if sub in self._users:
            self._users[sub] = replace(self._users[sub], name=name)

    def send_password_email(self, email: str) -> None:
        self._call("send_password_email")
        self.emails_sent.append(email)

    def list_users(self) -> list[DirectoryUser]:
        self._call("list_users")
        return list(self._users.values())


class UnconfiguredDirectory:
    """AUTH_PROVIDER=auth0 without the management settings: the app runs, account changes do not."""

    def create_user(self, email: str, name: str) -> DirectoryUser:
        raise DirectoryError("unconfigured")

    def find_by_email(self, email: str) -> DirectoryUser | None:
        raise DirectoryError("unconfigured")

    def rename(self, sub: str, name: str) -> None:
        raise DirectoryError("unconfigured")

    def send_password_email(self, email: str) -> None:
        raise DirectoryError("unconfigured")

    def list_users(self) -> list[DirectoryUser]:
        raise DirectoryError("unconfigured")


def build_directory(settings: Settings) -> AccountDirectory:
    if settings.auth_provider == "disabled":
        return MockDirectory()
    values = [
        (value or "").strip()
        for value in (
            settings.auth0_domain,
            settings.auth0_client_id,
            settings.auth0_mgmt_client_id,
            settings.auth0_mgmt_client_secret,
        )
    ]
    return Auth0Directory(*values) if all(values) else UnconfiguredDirectory()
