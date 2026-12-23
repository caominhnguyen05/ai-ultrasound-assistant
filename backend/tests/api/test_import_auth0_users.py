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
    def _run(directory):
        monkeypatch.setattr(script, "get_settings", lambda: db_app.state.settings)
        monkeypatch.setattr(script, "build_directory", lambda _s: directory)
        return script.main()

    return _run


def test_import_prints_no_email(command, capsys, db_app):
    directory = MockDirectory()
    directory.add(user("a"))
    assert command(directory) == 0
    out = capsys.readouterr()
    assert (out.out, out.err) == ("Imported 1 account(s).\n", "")
    assert len(rows(db_app)) == 1


@pytest.mark.parametrize(
    "directory,code", [(UnconfiguredDirectory(), 2), (MockDirectory({"list_users"}), 1)]
)
def test_import_reports_failures(command, capsys, db_app, directory, code):
    assert command(directory) == code
    out = capsys.readouterr()
    assert out.out == "" and out.err
    assert rows(db_app) == []
