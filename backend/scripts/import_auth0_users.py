"""Put the existing Auth0 users on the app's account list.

    python -m scripts.import_auth0_users

Run it after the 0007 migration and before deploying the account check: an Auth0 user who is not
on the list cannot use the app. Reads DATABASE_URL and the AUTH0_* values from the environment or
backend/.env, with AUTH_PROVIDER=auth0. Accounts already on the list are left alone, so it can be
run again. Prints only how many were added.
"""

import sys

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
    try:
        users = build_directory(settings).list_users()
    except DirectoryError as exc:
        if exc.kind == "unconfigured":
            print("AUTH0_CLIENT_ID and AUTH0_MGMT_* must be set.", file=sys.stderr)
            return 2
        print("Auth0 did not return the user list.", file=sys.stderr)
        return 1
    engine = create_db_engine(settings.database_url)
    try:
        with sessionmaker(engine)() as db:
            count = import_users(db, users)
    finally:
        engine.dispose()
    print(f"Imported {count} account(s).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
