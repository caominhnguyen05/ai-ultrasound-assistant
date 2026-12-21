# D90 — Per-doctor session history Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

Status: DRAFT for user approval (2026-12-21). Branch `d90-per-doctor-history` (worktree `.worktrees/auth0`) from `main` after PR #43.

**Goal:** Each signed-in doctor sees, opens, edits, exports and deletes only the sessions they created; another doctor's session answers 404 as if it did not exist.

**Architecture:** The owner is the Auth0 `sub` of the verified access token, stored in a new `sessions.owner_sub` column. One FastAPI dependency turns the token into an owner string, and the repository's session loader requires that owner, so every route and service that touches a session ID checks ownership in one place. Existing sessions get no owner (invisible) until a one-off command assigns them.

**Tech Stack:** FastAPI, SQLAlchemy 2, Alembic, PostgreSQL, pytest. No new dependency. No frontend change.

**Spec:** `docs/superpowers/specs/2026-12-21-per-doctor-history-design.md` (approved 2026-12-21). Also `docs/DECISIONS.md` D86–D89, `docs/SAFETY.md`, `backend/AGENTS.md`.

## Global Constraints
- Identity is the token's `sub` claim, never the email. A verified token without a non-empty string `sub` → 401 `{"code": "unauthenticated", "message_vi": "Cần đăng nhập."}` with `WWW-Authenticate: Bearer`.
- Another owner's session, a session with no owner and a missing session all return the same 404 `{"code": "session_not_found", "message_vi": "Không tìm thấy phiên."}`.
- With `AUTH_PROVIDER=disabled` every request acts as the owner `local|dev` (constant `LOCAL_DEV_SUB`).
- No log line contains a `sub`, a token or patient data (request logging stays method, path, status, duration).
- The daily cap (D86) stays one cap for the whole deployment.
- Default tests run offline; DB tests use `TEST_DATABASE_URL`. Backend checks: `ruff check .`, `ruff format --check .`, full `pytest`, and the CI OpenAPI drift step (`PYTHONPATH=. python scripts/export_openapi.py > ../frontend/openapi.json && git diff --exit-code -- ../frontend/openapi.json`).
- `docs/templates/ultrasound_report_template.docx` untouched; synthetic data only.

## Review Focus
1. **A route that forgets the owner:** a session route added later, or a service that loads a session by ID alone. Pinned by the route walk in Task 3, which reads every `{session_id}` path from the OpenAPI document.
2. **Guessing IDs of another doctor's files:** audio playback and DOCX download with A's session ID and A's utterance or export ID, called by B, must be 404, never a redirect to S3. Pinned in Task 3.
3. **Leaks through counts and search:** B's history `total`, a search for A's patient name or code, and page 2 must not reveal A's sessions. Pinned in Task 2.
4. **Writes that would land on another doctor's session:** B uploading an utterance, patching the report, finalizing or deleting A's session must change nothing (A's report version, utterance count, exports and the row itself stay). Pinned in Task 3.
5. **Legacy rows:** sessions with `owner_sub IS NULL` must stay invisible to everyone, including `local|dev`, and the assign command must never overwrite an existing owner. Pinned in Tasks 2 and 4.

---

### Task 1: Owner identity from the token

**Files:**
- Modify: `backend/app/api/deps.py`, `backend/app/auth/verifier.py` (`DisabledVerifier`)
- Test: `backend/tests/api/test_auth.py`, `backend/tests/unit/test_auth_verifier.py`

**Interfaces:**
- Produces: `LOCAL_DEV_SUB = "local|dev"` in `app/auth/verifier.py`; `DisabledVerifier.verify(token) -> {"sub": LOCAL_DEV_SUB}`; `current_user` returns `{"sub": LOCAL_DEV_SUB}` when `verifier.requires_token` is false.
- Produces: `current_owner(claims: dict[str, Any] = Depends(current_user)) -> str` in `app/api/deps.py` (raises the existing `_unauthenticated()` error when `sub` is missing, not a string or blank), and `Owner = Annotated[str, Depends(current_owner)]`.

- [ ] **Step 1: Write the failing tests.** In `test_auth.py`: `test_token_without_sub_is_rejected` (token minted with `sub` removed, then with `sub=""` and `sub=123`, on `GET /api/sessions` → 401 with the body above and `WWW-Authenticate: Bearer`); `test_owner_is_the_token_sub` (a tiny route added to a test app with `Owner` returns it; token `sub="auth0|42"` → `"auth0|42"`). In `test_auth_verifier.py`: `test_disabled_verifier_acts_as_local_dev` (`DisabledVerifier().verify("x") == {"sub": "local|dev"}`).
- [ ] **Step 2: Run** `pytest tests/api/test_auth.py tests/unit/test_auth_verifier.py -q` → FAIL (`current_owner` / `LOCAL_DEV_SUB` not defined; the sub-less token is accepted).
- [ ] **Step 3: Implement** `LOCAL_DEV_SUB`, the `DisabledVerifier` change, `current_user`'s disabled branch and `current_owner` / `Owner`. `current_owner` depends on `current_user`, so FastAPI's per-request cache verifies the token once.
- [ ] **Step 4: Run** the two files, then the whole suite → PASS (no route uses `Owner` yet).
- [ ] **Step 5: Commit** `Read the session owner from the token's sub (D90)`.

### Task 2: Owner column, new sessions and the history list

**Files:**
- Create: `backend/alembic/versions/0006_session_owner.py`
- Modify: `backend/app/storage/models.py` (`SessionRow.owner_sub`), `backend/app/storage/repositories.py` (`create_session`, `list_sessions`), `backend/app/api/routes/sessions.py` (`create_session`, `list_sessions` routes)
- Create: `backend/tests/auth_helpers.py`
- Test: `backend/tests/api/test_session_owner.py`

**Interfaces:**
- Consumes: Task 1 `Owner`.
- Produces: migration `0006_session_owner` (down_revision `0005_history`): `sessions.owner_sub TEXT NULL`, index `ix_sessions_owner_created` on `(owner_sub, created_at DESC, id DESC)`; downgrade drops both. No backfill.
- Produces: `SessionRow.owner_sub: Mapped[str | None]`; `create_session(db, section_i, registry, owner_sub: str) -> uuid.UUID`; `list_sessions(db, owner_sub: str, q, page, limit) -> SessionPage` filtering `SessionRow.owner_sub == owner_sub` (so `NULL` never matches).
- Produces (test helpers in `tests/auth_helpers.py`, moved from `test_auth.py` which then imports them): `DOMAIN`, `AUDIENCE`, `make_key()`, `token(key, sub="auth0|1", **over) -> str`, `use_auth0(app, key) -> None` (sets `app.state.verifier` to an `Auth0Verifier` resolving to `key.public_key()`), `bearer(token) -> dict[str, str]`.

- [ ] **Step 1: Write the failing tests** in `test_session_owner.py` over `db_app` with `use_auth0` and two tokens `A = token(key, sub="auth0|doctor-a")`, `B = token(key, sub="auth0|doctor-b")`:
  - `test_new_session_belongs_to_the_caller`: A creates a session; the row's `owner_sub == "auth0|doctor-a"`.
  - `test_history_lists_only_my_sessions`: A creates 2, B creates 1; A's `GET /api/sessions` → 2 items, `total == 2`; B's → 1 item, `total == 1`.
  - `test_search_does_not_find_other_doctors_patients`: A creates patient "Nguyễn Văn An" code "A-001"; B searches `q=An` and `q=A-001` → `items == []`, `total == 0`.
  - `test_pages_count_only_my_sessions`: A creates 3, B creates 0; B's `?page=2&limit=1` → `items == []`, `total == 0`.
  - `test_sessions_without_owner_are_invisible`: insert a session with `owner_sub = NULL` directly; neither A nor B nor a disabled-auth client (`local|dev`) lists it.
- [ ] **Step 2: Run** `pytest tests/api/test_session_owner.py -q` → FAIL (no `owner_sub` column).
- [ ] **Step 3: Implement** the migration, the model field, the two repository changes, and pass `owner: Owner` from the two routes. Update existing callers of `create_session` / `list_sessions` in tests to pass an owner (`"local|dev"`).
- [ ] **Step 4: Run** the new file, then the whole suite → PASS; then on a scratch database `alembic upgrade head`, `alembic downgrade -1`, `alembic upgrade head` → each exits 0.
- [ ] **Step 5: Commit** `Store the session owner and list only my sessions (D90)`.

### Task 3: One ownership check on every session route

**Files:**
- Modify: `backend/app/storage/repositories.py` (`get_session_row`, `load_detail`, `lock_report`), `backend/app/services/extraction.py` (`run_extraction`), `backend/app/services/finalize.py` (`finalize`), `backend/app/services/report_edits.py` (`apply_changes`), `backend/app/services/session_delete.py` (`delete_session`), `backend/app/api/routes/{sessions,utterances,reports,extraction,exports}.py`
- Test: `backend/tests/api/test_session_owner.py`

**Interfaces:**
- Consumes: Task 1 `Owner`; Task 2 `owner_sub` column and test helpers.
- Produces: `get_session_row(db, session_id, owner_sub: str) -> SessionRow` raising `session_not_found()` when the row is missing, deleted, or `row.owner_sub != owner_sub`; `load_detail(db, session_id, owner_sub: str)`; `lock_report(db, session_id, owner_sub: str, expected_version: int | None = None)`; `run_extraction(factory, extractor, registry, session_id, owner_sub: str)`; `finalize(db, store, registry, session_id, request, owner_sub: str)`; `apply_changes(db, session_id, patch, registry, owner_sub: str)`; `delete_session(db, store, session_id, owner_sub: str)`. `owner_sub` is keyword-only (`*, owner_sub: str`) and required, so an existing positional call such as `lock_report(db, session_id, patch.expected_version)` cannot silently pass a version as the owner, and a forgotten call site fails at once. Every route with `{session_id}` takes `owner: Owner` and passes it down.

- [ ] **Step 1: Write the failing tests** in `test_session_owner.py`:
  - `test_every_session_route_hides_other_doctors_sessions`: A creates a session, uploads one utterance (mock ASR), runs extraction and finalizes (so an utterance ID and an export ID exist). Then, for every `(method, path)` in `db_app.openapi()["paths"]` whose path contains `{session_id}`, fill `{session_id}` with A's session ID, `{utterance_id}` with A's utterance ID and `{export_id}` with A's export ID, send it with B's token and a minimal valid body for that route (`seq=2` + a small audio file for the upload, `{"expected_version": <A's version>, ...}` for PATCH/finalize, `{}` otherwise) → status 404 and the `session_not_found` body; the test also asserts at least 10 routes were exercised.
  - `test_other_doctor_cannot_change_my_session`: after the walk above, A's `GET /api/sessions/{id}` still returns the same report `version`, the same utterance count, the same exports, and the session exists.
  - `test_other_doctor_gets_no_file_redirect`: B's `GET .../utterances/{uid}/audio` and `GET .../exports/{eid}` with `follow_redirects=False` → 404, no `location` header.
  - `test_owner_still_has_full_access`: the same routes with A's token behave as before (open 200, audio 200 or 307, export 200 or 307).
- [ ] **Step 2: Run** `pytest tests/api/test_session_owner.py -q` → FAIL (B gets 200/201/307 on A's session).
- [ ] **Step 3: Implement** the signature changes in the repository and services and pass `owner` from each route. The upload route checks ownership before the daily cap and before storing audio, so B's attempt neither counts toward the cap nor stores an object.
- [ ] **Step 4: Run** the new file, then the whole suite, `ruff check .`, `ruff format --check .` and the OpenAPI drift command → PASS, and `frontend/openapi.json` unchanged (the owner comes from a header, not a parameter; if the generator does list it, regenerate `openapi.json` and `frontend/lib/api/schema.d.ts` with `npm run gen:api` and confirm the frontend tests still pass).
- [ ] **Step 5: Commit** `Check the session owner on every session route (D90)`.

### Task 4: Assign existing sessions to one owner

**Files:**
- Create: `backend/scripts/assign_session_owner.py`
- Test: `backend/tests/api/test_assign_session_owner.py`

**Interfaces:**
- Consumes: Task 2 `owner_sub` column.
- Produces: `assign_unowned(db: Session, owner_sub: str) -> int` (sets `owner_sub` only where it `IS NULL`, commits, returns the row count) and a CLI `python -m scripts.assign_session_owner --owner-sub "<Auth0 user_id>"` reading `DATABASE_URL` from the environment or `backend/.env`, refusing a blank or whitespace-only `--owner-sub` (exit 2), printing only `Assigned <n> session(s).`

- [ ] **Step 1: Write the failing tests:** `test_assigns_only_unowned_sessions` (two rows with `NULL`, one with `"auth0|other"`; `assign_unowned(db, "auth0|me") == 2`; the third row keeps `"auth0|other"`); `test_running_twice_changes_nothing` (second call returns 0); `test_assigned_sessions_show_in_the_owners_history` (after assigning, the `auth0|me` token lists the two); `test_blank_owner_is_refused` (the CLI's `main(["--owner-sub", "  "])` returns 2 and changes nothing).
- [ ] **Step 2: Run** `pytest tests/api/test_assign_session_owner.py -q` → FAIL (module missing).
- [ ] **Step 3: Implement** `assign_unowned` and `main(argv: list[str] | None = None) -> int` with `argparse`; no patient field is read or printed.
- [ ] **Step 4: Run** the file and the whole suite → PASS.
- [ ] **Step 5: Commit** `Add the command that assigns existing sessions to an owner (D90)`.

### Task 5: Records and deploy notes

**Files:**
- Modify: `docs/DECISIONS.md` (add D90 CONFIRMED: per-doctor separation, owner = Auth0 `sub`, 404 for foreign or unowned sessions, revocation within the 12-hour session for the MVP, no per-doctor cap; D88 item 2 marked "superseded by D90"), `docs/ARCHITECTURE.md` (data model: `sessions.owner_sub`; API: ownership rule), `docs/TESTING.md` (cross-doctor cases), `docs/AUTH0_SETUP.md` (section "Remove a doctor": block the user in Auth0, access ends when their session ends, at most 12 hours; section "After deploying D90": the assign command with your `user_id` from *User Management → Users*; optional: enable MFA under *Security → Multi-factor Auth*), `docs/TASKS.md` (D90-BE row with real test counts), `HANDOFF.md`

- [ ] **Step 1:** Write the records; no Auth0 `user_id` or other identifier of a real account in any file.
- [ ] **Step 2:** Run the whole backend suite, ruff and the OpenAPI drift command once more → PASS; put the real counts in TASKS and HANDOFF.
- [ ] **Step 3: Commit** `Record D90 and the deploy steps`.

### Task 6: Manual check

- [ ] **Step 1 (local, real Auth0, the user signs in):** backend on the local test database with `AUTH_PROVIDER=auth0`, frontend with the Auth0 values. Doctor A creates a session; the user signs out and signs in as doctor B (two Auth0 users of the tenant): B's history does not show A's session, and opening A's session address shows "Không tìm thấy phiên."; B creates one; signing back in as A shows only A's.
- [ ] **Step 2 (production, the user, after merge):** `alembic upgrade head` on Neon before merging; merge; run the assign command with the owner's `user_id`; sign in and check the old sessions are back; sign in as a second doctor and check the history is empty. Record as D90-QA in `docs/TASKS.md`.

## Closing checks
- `ruff check .`, `ruff format --check .`, full `pytest` with `TEST_DATABASE_URL`, the OpenAPI drift command.
- `git grep -n "auth0|" -- ':!backend/tests' ':!docs'` shows no real account ID in code; `git diff main --stat` shows no frontend change unless Task 3 Step 4 regenerated the API types.

## Known limits
- A blocked doctor keeps access until their session ends (at most 12 hours); immediate revocation needs an `accounts` table (later slice).
- Between merging and running the assign command, the old sessions are invisible to everyone.
- No admin view, no sharing between doctors, no access audit log.
