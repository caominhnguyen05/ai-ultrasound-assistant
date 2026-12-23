"""Bodies of `/api/me` and `/api/admin/*`. None of them holds patient or session content."""

from pydantic import BaseModel


class MeOut(BaseModel):
    name: str | None
    email: str | None
    is_admin: bool
