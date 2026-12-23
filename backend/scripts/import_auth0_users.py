"""Put the existing Auth0 users on the app's account list.

    python -m scripts.import_auth0_users

Run it after the 0007 migration and before deploying the account check: an Auth0 user who is not
on the list cannot use the app. Reads DATABASE_URL and the AUTH0_* values from the environment or
backend/.env, with AUTH_PROVIDER=auth0. Accounts already on the list are left alone, so it can be
run again. Prints the database host and counts, never a name or an email.
"""

import sys

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session, sessionmaker

from app.auth.directory import DirectoryError, DirectoryUser, build_directory
from app.core.config import get_settings
from app.domain.search import search_key
from app.storage.db import create_db_engine
from app.storage.models import AccountRow


def import_users(db: Session, users: list[DirectoryUser]) -> int:
    """Add the users whose `sub` and email are both new; return how many were added."""
    added = 0
    for user in users:
        statement = insert(AccountRow).values(
            auth0_sub=user.sub,
            email=user.email,
            name=user.name,
            search_key=search_key(user.name, user.email),
            status="locked" if user.blocked else "active",
        )
        result = db.execute(statement.on_conflict_do_nothing().returning(AccountRow.id))
        added += result.first() is not None
    db.commit()
    return added


def main() -> int:
    settings = get_settings()
    # A value missing from the shell comes from backend/.env, where login is usually disabled.
    if settings.auth_provider != "auth0":
        print("Set AUTH_PROVIDER=auth0: nothing was imported.", file=sys.stderr)
        return 2
    try:
        users = build_directory(settings).list_users()
    except DirectoryError as exc:
        if exc.kind == "unconfigured":
            print("AUTH0_DOMAIN, AUTH0_CLIENT_ID and AUTH0_MGMT_* must be set.", file=sys.stderr)
            return 2
        print("Auth0 did not return the user list.", file=sys.stderr)
        return 1
    if not users:
        print("Auth0 returned no users: nothing was imported.", file=sys.stderr)
        return 1
    engine = create_db_engine(settings.database_url)
    print(f"Database host: {engine.url.host}")
    try:
        with sessionmaker(engine)() as db:
            added = import_users(db, users)
            active = db.scalar(
                select(func.count()).select_from(AccountRow).where(AccountRow.status == "active")
            )
    finally:
        engine.dispose()
    print(f"Auth0 users: {len(users)}. Imported: {added}. Already listed: {len(users) - added}.")
    print(f"Accounts that can use the app now: {active}.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
