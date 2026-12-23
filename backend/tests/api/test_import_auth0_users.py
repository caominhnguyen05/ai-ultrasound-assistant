"""The one-off command that puts the existing Auth0 users on the app's list."""

import pytest
from sqlalchemy import text

from app.auth.directory import DirectoryUser, MockDirectory, UnconfiguredDirectory
from scripts import import_auth0_users as script
from tests.auth_helpers import add_account


def user(n, *, blocked=False):
    return DirectoryUser(f"auth0|{n}", f"{n}@x.test", f"BS. {n}", blocked)


def run_import(app, *users):
    with app.state.session_factory() as db:
        return script.import_users(db, list(users))


def rows(app):
    with app.state.engine.connect() as conn:
        found = conn.execute(text("SELECT auth0_sub, email, name, status FROM accounts ORDER BY 1"))
        return [tuple(r) for r in found]


def test_import_adds_only_new_users(db_app):
    add_account(db_app, "auth0|a", name="Kept", email="a@x.test")
    add_account(db_app, "auth0|old", name="Kept", email="b@x.test")
    assert run_import(db_app, user("a"), user("b"), user("c")) == 1
    assert rows(db_app) == [
        ("auth0|a", "a@x.test", "Kept", "active"),
        ("auth0|c", "c@x.test", "BS. c", "active"),
        ("auth0|old", "b@x.test", "Kept", "active"),
    ]


def test_blocked_users_are_imported_locked(db_app):
    run_import(db_app, user("a", blocked=True))
    assert rows(db_app)[0][3] == "locked"


def test_import_twice_adds_nothing(db_app):
    assert run_import(db_app, user("a")) == 1
    assert run_import(db_app, user("a")) == 0


def test_imported_doctors_can_be_searched(db_client, db_app):
    run_import(db_app, DirectoryUser("auth0|d", "d@x.test", "BS. Đỗ Bình", False))
    page = db_client.get("/api/admin/accounts", params={"q": "do binh"}).json()
    assert page["total"] == 1


@pytest.fixture
def command(db_app, monkeypatch):
    def _run(directory, auth_provider="auth0"):
        settings = db_app.state.settings.model_copy(update={"auth_provider": auth_provider})
        monkeypatch.setattr(script, "get_settings", lambda: settings)
        monkeypatch.setattr(script, "build_directory", lambda _s: directory)
        return script.main()

    return _run


def test_import_shows_where_it_wrote_and_how_many_can_sign_in(command, capsys, db_app):
    add_account(db_app, "auth0|a", email="a@x.test")
    directory = MockDirectory()
    for u in (user("a"), user("b"), user("c", blocked=True)):
        directory.add(u)
    assert command(directory) == 0
    out = capsys.readouterr()
    host = db_app.state.engine.url.host
    assert out.out == (
        f"Database host: {host}\n"
        "Auth0 users: 3. Imported: 2. Already listed: 1.\n"
        "Accounts that can use the app now: 2.\n"
    )
    assert out.err == ""


def test_import_refuses_to_run_without_auth0(command, capsys, db_app):
    """AUTH_PROVIDER from backend/.env is `disabled`; that would import nothing and look fine."""
    directory = MockDirectory()
    directory.add(user("a"))
    assert command(directory, auth_provider="disabled") == 2
    out = capsys.readouterr()
    assert out.out == "" and "AUTH_PROVIDER" in out.err
    assert rows(db_app) == []


def test_import_fails_when_auth0_has_no_users(command, capsys, db_app):
    assert command(MockDirectory()) == 1
    assert capsys.readouterr().err


@pytest.mark.parametrize(
    "directory,code", [(UnconfiguredDirectory(), 2), (MockDirectory({"list_users"}), 1)]
)
def test_import_reports_failures(command, capsys, db_app, directory, code):
    assert command(directory) == code
    assert capsys.readouterr().err
    assert rows(db_app) == []
