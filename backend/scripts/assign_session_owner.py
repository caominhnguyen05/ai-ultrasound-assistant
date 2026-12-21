"""Give every session without an owner to one doctor (D90, run once after the 0006 migration).

    python -m scripts.assign_session_owner --owner-sub "<Auth0 user_id>"

Reads DATABASE_URL from the environment or backend/.env. Sessions that already have an owner are
left alone, so running it twice changes nothing. Prints only the number of sessions assigned.
"""

import argparse
import os
import sys

from dotenv import dotenv_values
from sqlalchemy import update
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import normalize_database_url
from app.storage.db import create_db_engine
from app.storage.models import SessionRow


def assign_unowned(db: Session, owner_sub: str) -> int:
    """Set owner_sub on every session that has none; return how many were changed."""
    result = db.execute(
        update(SessionRow).where(SessionRow.owner_sub.is_(None)).values(owner_sub=owner_sub)
    )
    db.commit()
    return result.rowcount


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--owner-sub", required=True, help="the doctor's Auth0 user_id")
    args = parser.parse_args(argv)
    owner_sub = args.owner_sub.strip()
    if not owner_sub:
        print("--owner-sub must not be blank.", file=sys.stderr)
        return 2
    url = os.environ.get("DATABASE_URL") or dotenv_values(".env").get("DATABASE_URL")
    if not url:
        print("DATABASE_URL is not set.", file=sys.stderr)
        return 2
    engine = create_db_engine(normalize_database_url(url))
    try:
        with sessionmaker(engine)() as db:
            count = assign_unowned(db, owner_sub)
    finally:
        engine.dispose()
    print(f"Assigned {count} session(s).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
