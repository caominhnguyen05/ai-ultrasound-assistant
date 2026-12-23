"""Database rules for `accounts` and `admin_actions`."""

import pytest
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from app.storage.models import AccountRow, AdminActionRow


def account(**over):
    values = {"auth0_sub": "auth0|1", "email": "an@x.test", "name": "BS. An", "search_key": "an"}
    return AccountRow(**{**values, **over})


def save(app, *rows):
    with app.state.session_factory() as db:
        db.add_all(rows)
        db.commit()
        return [row.id for row in rows]


def test_new_account_is_active_and_never_signed_in(db_app):
    (account_id,) = save(db_app, account())
    with db_app.state.session_factory() as db:
        row = db.get(AccountRow, account_id)
        assert row.status == "active"
        assert row.last_login_at is None
        assert row.created_at is not None


@pytest.mark.parametrize("over", [{"auth0_sub": "auth0|2"}, {"email": "b@x.test"}])
def test_email_and_sub_are_unique(db_app, over):
    save(db_app, account())
    with pytest.raises(IntegrityError):
        save(db_app, account(**over))


def test_status_and_action_reject_other_values(db_app):
    with pytest.raises(IntegrityError):
        save(db_app, account(status="deleted"))
    (account_id,) = save(db_app, account())
    with pytest.raises(IntegrityError):
        save(db_app, AdminActionRow(actor_sub="a", account_id=account_id, action="delete"))


def test_an_account_with_actions_cannot_be_deleted(db_app):
    (account_id,) = save(db_app, account())
    save(db_app, AdminActionRow(actor_sub="local|dev", account_id=account_id, action="lock"))
    with pytest.raises(IntegrityError), db_app.state.engine.begin() as conn:
        conn.execute(text("DELETE FROM accounts"))
