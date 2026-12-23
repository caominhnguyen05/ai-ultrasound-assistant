# Admin dashboard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

Status: DRAFT for user approval (2026-12-23). Branch `admin-dashboard` from `main`.

**Goal:** An admin creates, renames, locks and unlocks doctor accounts inside the app, sees usage numbers and an action log, and never sees another doctor's sessions.

**Architecture:** Auth0 keeps passwords and sign-in. A new `accounts` table decides who may use the app and is checked once per request inside the existing `current_user` dependency. Admin routes also require the `manage:accounts` permission from the token. Calls to Auth0 go through an `AccountDirectory` interface with a mock.

**Tech Stack:** FastAPI, SQLAlchemy 2, Alembic, PostgreSQL, httpx, pytest; Next.js, shadcn/ui, Vitest. No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-23-admin-dashboard-design.md` (approved 2026-12-23). Also `docs/SAFETY.md`, `backend/AGENTS.md`, `frontend/AGENTS.md`.

## Global Constraints
- Permission name: `manage:accounts`. Identity is the token's `sub`, never the email.
- Error bodies, exact:
  - 403 `account_locked`: "Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên."
  - 403 `account_not_registered`: "Tài khoản chưa được cấp quyền sử dụng. Vui lòng liên hệ quản trị viên."
  - 403 `admin_required`: "Bạn không có quyền quản trị."
  - 404 `account_not_found`: "Không tìm thấy tài khoản."
  - 409 `account_exists`: "Email này đã có tài khoản."
  - 409 `auth0_user_blocked`: "Email này đang bị chặn trên Auth0. Hãy bỏ chặn trên Auth0 trước."
  - 409 `cannot_lock_self`: "Bạn không thể tự khóa tài khoản của mình."
  - 502 `account_service_failed`: "Không kết nối được dịch vụ tài khoản. Vui lòng thử lại."
  - 503 `account_service_unconfigured`: "Chưa cấu hình dịch vụ tài khoản."
- Accounts are never deleted. The lock is stored only in the app, not in Auth0.
- No name, email, `sub`, password, token or secret in any log line. Admin responses contain no patient name, patient code, transcript, field value or session ID.
- With `AUTH_PROVIDER=disabled`, `local|dev` is an active admin without an `accounts` row, and the mock directory is used.
- Dates and "last 30 days" use Vietnam time (`VN_TZ`, `today_vn()`).
- UI text is Vietnamese; primary actions use `PrimaryButton`.
- **Admin UI looks like the current app.** Build only from the existing shadcn/ui components in `components/ui`; no new colours, fonts or table library.
  - Page frame: `PageContainer` with `grid gap-4 py-6`, title `text-2xl font-bold`, as on `/sessions`.
  - Tables (accounts and log): shadcn/ui `Table` from `components/ui/table.tsx`, with the header, row height, text sizes and `min-w-max` sideways scrolling of `session-history.tsx`.
  - Pagination (accounts and log): the existing `HistoryPagination`, 20 rows per page, paged by the server.
  - Search box, loading skeleton, empty text and error with "Thử lại": same pattern and classes as `session-history.tsx`.
  - Status: same badge style as `StatusBadge`. Dialogs: same style as `delete-session-dialog.tsx`, with `CANCEL_STYLE`. Row menu: `DropdownMenu`, styled like the account menu.
- Default tests run offline. Checks for every backend task: full `pytest`, `ruff check .`, `ruff format --check .`. For every frontend task: `npm test -- --configLoader runner`, `npm run lint`, `npx tsc --noEmit`.
- After an API change: `python -m scripts.export_openapi > ../frontend/openapi.json`, then `npm run gen:api`, committed with the task.

## Review Focus
1. **Locked doctor on any route:** every protected route, including ones added later, must refuse a locked or unregistered account. Pinned in Task 2.
2. **The account check breaking saves:** a query on the request's own database session starts a transaction, and the routes that then call `db.begin()` fail. The check must use its own short session. Pinned in Task 2.
3. **Emails in server logs:** `httpx` logs full request URLs at INFO, and the Auth0 lookup puts the email in the URL. Pinned in Task 3.
4. **Creation that stops halfway:** Auth0 succeeds, then the database or email fails. Creating again with the same email must work, and an unsent email must be shown. Pinned in Task 4.
5. **Redirect loop on the blocked page:** the header's own `/api/me` call also gets 403 for a locked doctor and must not redirect. Pinned in Task 6.

## File map
| File | Responsibility |
|---|---|
| `backend/alembic/versions/0007_accounts.py`, `app/storage/models.py` | `accounts`, `admin_actions` |
| `backend/app/auth/gate.py` | Is this account allowed in? |
| `backend/app/auth/directory.py` | Auth0 Management API, mock, errors |
| `backend/app/services/accounts.py` | Account actions and their log rows |
| `backend/app/storage/admin_queries.py` | Account list, action list, overview counts |
| `backend/app/api/routes/{me,admin}.py`, `app/api/admin_schemas.py` | HTTP layer |
| `backend/scripts/import_auth0_users.py` | One-off import |
| `frontend/lib/api/admin.ts` | Client functions |
| `frontend/app/admin/{layout,page}.tsx`, `app/admin/{overview,actions}/page.tsx`, `app/account-blocked/page.tsx` | Pages |
| `frontend/components/admin/*` | Gate, tabs, table, dialogs, overview, log |

---

### Task 1: Tables

**Files:**
- Create: `backend/alembic/versions/0007_accounts.py`
- Modify: `backend/app/storage/models.py`, `backend/tests/conftest.py` and `backend/tests/e2e/server.py` (add both tables to `TRUNCATE`)
- Test: `backend/tests/api/test_accounts_schema.py`

**Interfaces:**
- Produces `AccountRow` (`accounts`): `id` uuid; `auth0_sub` text unique; `email` text unique; `name` text; `search_key` text; `status` text default `active`, CHECK in (`active`, `locked`); `created_at`; `last_login_at` nullable.
- Produces `AdminActionRow` (`admin_actions`): `id` uuid; `created_at`; `actor_sub` text; `account_id` uuid FK to `accounts.id` without cascade; `action` text, CHECK in (`create`, `rename`, `resend_email`, `lock`, `unlock`). Index on `(created_at DESC, id DESC)`.
- `actor_sub` is text because `local|dev` has no account row; the actor's name is found with an outer join.

- [ ] **Step 1: Failing tests:** `test_email_and_sub_are_unique` (second insert of either raises `IntegrityError`); `test_status_and_action_reject_other_values`; `test_an_account_with_actions_cannot_be_deleted` (`IntegrityError`).
- [ ] **Step 2: Run** `pytest tests/api/test_accounts_schema.py -q` → FAIL (no `AccountRow`).
- [ ] **Step 3: Implement** the models and migration (`down_revision = "0006_session_owner"`).
- [ ] **Step 4: Run** all backend checks → PASS. On the test database run `alembic downgrade -1` then `alembic upgrade head` → both exit 0.
- [ ] **Step 5: Commit** `Add the accounts and admin action tables`.

### Task 2: Check the account on every request

**Files:**
- Create: `backend/app/auth/gate.py`, `backend/app/api/routes/me.py`, `backend/app/api/admin_schemas.py`
- Modify: `backend/app/api/deps.py`, `backend/app/main.py`, `backend/tests/auth_helpers.py`, existing tests that use Auth0 tokens
- Test: `backend/tests/api/test_account_gate.py`

**Interfaces:**
- Produces `AccountGate(session_factory)` with `check(claims: dict[str, Any]) -> None`, stored as `app.state.account_gate`. `current_user` calls it after the `sub` check and skips it when `verifier.requires_token` is false.
- Produces `ADMIN_PERMISSION = "manage:accounts"`, `is_admin(claims) -> bool` (true only when `permissions` is a list containing it; `local|dev` in disabled mode is true), and `require_admin` in `deps.py`, raising `admin_required`.
- Produces `GET /api/me` → `MeOut {name: str | None, email: str | None, is_admin: bool}`; name and email are null for `local|dev`.
- Produces test helpers `add_account(app, sub, *, status="active", name="BS. Test", email=None) -> uuid.UUID` and `OpenGate` (accepts all, for tests with no database).

- [ ] **Step 1: Failing tests** over `db_app`:
  - `test_every_protected_route_refuses_locked_and_unregistered`: walk `app.openapi()["paths"]` as `test_auth.py` does; each route → 403 with the exact body for each case.
  - `test_a_lock_applies_to_the_next_request`: 200, set `status="locked"` in the database, same token → 403.
  - `test_saving_still_works_behind_the_gate`: with a real token, PATCH report and DELETE session succeed (Review Focus 2).
  - `test_login_time_comes_from_the_token`: `iat=T` stores T; an older `iat` does not move it back; a token without `iat` still works and stores nothing.
  - `test_database_failure_refuses_the_request`: gate on an unreachable database → 500, route body not run.
  - `test_me_reports_admin`: with the permission → `is_admin` true; without it, or with `permissions="manage:accounts"` (a string) → false.
- [ ] **Step 2: Run** the file → FAIL (no gate).
- [ ] **Step 3: Implement.** The gate opens and closes its own session from the factory. It writes `last_login_at` only when `iat` is newer, so once per sign-in. Seed accounts in the existing two-doctor tests; use `OpenGate` in `test_auth.py`.
- [ ] **Step 4: Run** all backend checks → PASS; regenerate the API types.
- [ ] **Step 5: Commit** `Refuse locked and unregistered accounts on every request`.

### Task 3: Auth0 account directory

**Files:**
- Create: `backend/app/auth/directory.py`
- Modify: `backend/app/core/config.py`, `backend/app/core/logging.py`, `backend/app/main.py`, `render.yaml`, `.env.example`
- Test: `backend/tests/unit/test_directory.py`

**Interfaces:**
- Settings, all optional: `auth0_client_id`, `auth0_mgmt_client_id`, `auth0_mgmt_client_secret`. In `render.yaml` each has `sync: false`.
- Produces `DirectoryUser(sub: str, email: str, name: str, blocked: bool)` (frozen dataclass) and `DirectoryError(kind)` with kind `exists`, `failed` or `unconfigured`; it never contains the response body.
- Produces the protocol `AccountDirectory`: `create_user(email, name) -> DirectoryUser`; `find_by_email(email) -> DirectoryUser | None`; `rename(sub, name) -> None`; `send_password_email(email) -> None`; `list_users() -> list[DirectoryUser]`.
- Implementations: `Auth0Directory(domain, client_id, mgmt_client_id, mgmt_client_secret, client: httpx.Client | None = None)`, `MockDirectory(fail_on: set[str] = set())`, `UnconfiguredDirectory` (every call raises `unconfigured`). `build_directory(settings)` returns the mock when auth is disabled, and the unconfigured one when a value is missing. The app still starts in that case. Stored as `app.state.directory`.

Auth0 calls (connection `Username-Password-Authentication`):

| Method | Request |
|---|---|
| token | `POST /oauth/token`, `client_credentials`, audience `https://{domain}/api/v2/`; cached until 60 s before expiry; guarded by a lock |
| `create_user` | `POST /api/v2/users` with a random password, `email_verified: false`, `verify_email: false`; 409 → `exists` |
| `find_by_email` | `GET /api/v2/users-by-email?email=`; only IDs starting `auth0\|` |
| `rename` | `PATCH /api/v2/users/{url-encoded sub}` |
| `send_password_email` | `POST /dbconnections/change_password` with `client_id`, `email`, `connection`; the reply is text, not JSON |
| `list_users` | `GET /api/v2/users`, 100 per page until a short page; only `auth0\|` IDs |

- [ ] **Step 1: Failing tests** with `httpx.MockTransport`: one per row above, asserting method, path and body; `test_token_is_reused`; `test_password_is_random_and_never_returned` (two creates send different passwords of at least 32 characters with upper, lower, digit and symbol); `test_timeouts_and_errors_become_failed` (timeout, 401, 429, 500); `test_no_email_in_logs` (root at INFO after `configure_logging("INFO")`, call `find_by_email("an@x.test")`, no record contains `an@x.test` or `an%40x.test`); `test_missing_settings_give_the_unconfigured_directory`.
- [ ] **Step 2: Run** the file → FAIL (module missing).
- [ ] **Step 3: Implement.** 10 s timeout, no automatic retry. `configure_logging` sets the `httpx` and `httpcore` loggers to WARNING.
- [ ] **Step 4: Run** all backend checks → PASS.
- [ ] **Step 5: Commit** `Add the Auth0 account directory`.

### Task 4: Account actions and admin API

**Files:**
- Create: `backend/app/services/accounts.py`, `backend/app/storage/admin_queries.py`, `backend/app/api/routes/admin.py`
- Modify: `backend/app/api/admin_schemas.py`, `backend/app/api/deps.py` (`DirectoryDep`), `backend/app/main.py`
- Test: `backend/tests/api/test_admin_accounts.py`

**Interfaces:**
- The router has `require_admin` as a router-level dependency.

| Route | Result |
|---|---|
| `GET /api/admin/accounts?q&page&limit` | `AccountPage {items: AccountOut[], total, page, limit}`, latest sign-in first, never signed in last by name |
| `POST /api/admin/accounts` `{name, email}` | 201 `AccountCreated {account, email_sent: bool, already_in_auth0: bool}` |
| `PATCH /api/admin/accounts/{account_id}` `{name}` | `AccountOut` |
| `POST .../{account_id}/lock`, `/unlock` | `AccountOut` |
| `POST .../{account_id}/resend-email` | 204 |
| `GET /api/admin/actions?page&limit` | `ActionPage` of `{id, created_at, actor_name: str \| null, account_name, account_email, action}`, newest first |

- `AccountOut {id, name, email, status, created_at, last_login_at, session_count, is_self}`. It does not contain the `sub`.
- Input: name trimmed, 1–100 characters; email trimmed and lower-cased, at most 254 characters, matching `^[^@\s]+@[^@\s]+\.[^@\s]+$`; otherwise 422. Page and limit rules match `/api/sessions`. Search reuses `search_key(name, email)` and `search_term`.

Behaviour of create:
1. Email already in `accounts` → `account_exists`; Auth0 is not called.
2. `create_user`. On `exists`, use `find_by_email`: blocked → `auth0_user_blocked`; not found → `account_service_failed`; otherwise `rename` it to the entered name and continue with `already_in_auth0=true`.
3. Save the account and its `create` row in one transaction. A unique violation → `account_exists`.
4. New Auth0 user: `send_password_email`; a failure gives `email_sent=false`, still 201. Existing Auth0 user: no email, `email_sent=false`.

Rename calls Auth0 first. Lock and unlock do not call Auth0; repeating one changes nothing and adds no log row. Resend writes its row only after Auth0 accepts.

- [ ] **Step 1: Failing tests:**
  - `test_every_admin_route_refuses_a_doctor`: walk paths under `/api/admin` → 403 `admin_required`; assert at least 7 routes.
  - `test_create_account`; `test_create_normalises_the_email` (`" An@X.Test "` → `an@x.test`); `test_duplicate_email_is_refused` (409, mock not called).
  - `test_create_can_be_repeated_after_a_database_failure`: the user exists in the mock but not in `accounts` → 201, `already_in_auth0` true.
  - `test_blocked_auth0_user_is_refused`; `test_failed_email_is_reported` (201, `email_sent` false, account and log row exist); `test_auth0_failure_changes_nothing` (create and rename → 502, no account, name or log change).
  - `test_lock_and_unlock` (doctor gets 403, then 200); `test_cannot_lock_self`; `test_repeated_lock_logs_once`.
  - `test_log_lists_actions_newest_first`; `test_unknown_account_is_404` on each `{account_id}` route.
  - `test_session_count_is_per_doctor`; `test_admin_still_cannot_open_a_doctors_session` (404 `session_not_found`).
  - `test_no_private_data`: with a session for patient "Nguyễn Văn An", code "A-001", no admin GET response contains the name, the code, the session ID or any `auth0|`.
- [ ] **Step 2: Run** the file → FAIL (routes missing).
- [ ] **Step 3: Implement.** No database transaction stays open during an Auth0 call.
- [ ] **Step 4: Run** all backend checks → PASS; regenerate the API types.
- [ ] **Step 5: Commit** `Add account management and the action log to the API`.

### Task 5: Overview numbers and import command

**Files:**
- Modify: `backend/app/storage/admin_queries.py`, `backend/app/api/routes/admin.py`, `backend/app/api/admin_schemas.py`
- Create: `backend/scripts/import_auth0_users.py`
- Test: `backend/tests/api/test_admin_overview.py`, `backend/tests/api/test_import_auth0_users.py`

**Interfaces:**
- `GET /api/admin/overview` → `OverviewOut {active_accounts, locked_accounts, utterances_today, daily_cap, sessions_30d, exports_30d, asr: Share, extraction: Share}`, `Share {failed: int, total: int}`.
- The window starts at 00:00 Vietnam time 29 days before today. `utterances_today` comes from `usage_counters`. `asr` counts utterances with status `done` or `failed`, leaving out pending ones. `extraction` counts `extraction_runs`; failed means `failed_provider` or `failed_schema`.
- `import_users(db, users: list[DirectoryUser]) -> int`: skips a known `sub` or email, blocked users become `locked`, writes no log rows. CLI `python -m scripts.import_auth0_users` prints only `Imported <n> account(s).` It exits 2 when a setting is missing and 1 when Auth0 fails.

- [ ] **Step 1: Failing tests:** `test_overview_counts`; `test_window_starts_at_vietnam_midnight` (one session one second before the start, one at the start → 1); `test_empty_database_gives_zeros`; `test_import_adds_only_new_users`; `test_blocked_users_are_imported_locked`; `test_import_twice_adds_nothing`; `test_import_prints_no_email`.
- [ ] **Step 2: Run** both files → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** all backend checks → PASS; regenerate the API types.
- [ ] **Step 5: Commit** `Add the usage overview and the Auth0 user import`.

### Task 6: Blocked page and admin entry

**Files:**
- Create: `frontend/lib/api/admin.ts`, `frontend/app/account-blocked/page.tsx`, `frontend/app/admin/layout.tsx`, `frontend/components/admin/{admin-gate,admin-tabs}.tsx`
- Modify: `frontend/lib/api/client.ts` (export `request`, add the redirect), `frontend/lib/api/types.ts`, `frontend/components/layout/account-menu.tsx`
- Test: `frontend/tests/account-blocked.test.tsx`, `frontend/tests/admin-gate.test.tsx`, `frontend/tests/api-client.test.ts`, `frontend/tests/account-menu.test.tsx`

**Interfaces:**
- `request<T>(path, init?, options?: { redirectBlocked?: boolean })`, default true: on `account_locked` or `account_not_registered` it goes to `/account-blocked?reason=locked` or `?reason=unregistered`, and still throws `ApiError`.
- `getMe(): Promise<Me>` uses `redirectBlocked: false`.
- `AdminGate({ children })`: skeleton while loading; not an admin → `notFound()`; blocked → the blocked page; other errors → message and "Thử lại".
- `AdminTabs`: "Tài khoản" `/admin`, "Tổng quan" `/admin/overview`, "Nhật ký" `/admin/actions`, with `aria-current="page"`.

- [ ] **Step 1: Failing tests:** a 403 `account_locked` redirects; `admin_required` does not; `getMe` never redirects; the menu shows "Quản trị" (href `/admin`) only when `is_admin`, and not when the call fails; the blocked page shows the right message for each reason, "Đăng xuất" (`/auth/logout`), and makes no redirect when `/api/me` returns 403; the gate covers admin, doctor and error.
- [ ] **Step 2: Run** the four files → FAIL.
- [ ] **Step 3: Implement.** Read the Next.js guides on `useSearchParams` and `notFound` in `node_modules/next/dist/docs/` first. An unknown `reason` shows the locked message.
- [ ] **Step 4: Run** all frontend checks and `npm run build` → PASS.
- [ ] **Step 5: Commit** `Add the blocked page and the admin entry`.

### Task 7: Accounts page

**Files:**
- Create: `frontend/app/admin/page.tsx`, `frontend/components/admin/{accounts-table,create-account-dialog,rename-account-dialog,lock-account-dialog}.tsx`
- Modify: `frontend/lib/api/admin.ts`, `frontend/components/history/history-pagination.tsx` (optional `noun = "phiên"` and `label = "Phân trang lịch sử"`)
- Test: `frontend/tests/admin-accounts.test.tsx`

**Interfaces:**
- `listAccounts({ q, page, limit }, signal)`, `createAccount({ name, email })`, `renameAccount(id, name)`, `lockAccount(id)`, `unlockAccount(id)`, `resendPasswordEmail(id)`.
- `AccountsTable` uses shadcn/ui `Table` and `HistoryPagination` (`noun="tài khoản"`, `label="Phân trang tài khoản"`).
- Columns: "Bác sĩ", "Email", "Trạng thái" (Hoạt động / Đã khóa), "Đăng nhập cuối" ("Chưa đăng nhập" when null), "Số phiên". Search waits 300 ms and returns to page 1, like the history page.
- Results of create:
  - sent: "Đã tạo tài khoản và gửi email đặt mật khẩu."
  - not sent: "Đã tạo tài khoản nhưng chưa gửi được email. Hãy chọn “Gửi lại email đặt mật khẩu”."
  - already in Auth0: "Đã thêm tài khoản có sẵn trên Auth0. Mật khẩu cũ vẫn dùng được."
- Lock confirmation: title "Khóa tài khoản này?", text "{name} sẽ không dùng được ứng dụng ngay lập tức. Các phiên đã tạo vẫn được giữ lại."

- [ ] **Step 1: Failing tests:** rows and empty states; 21 accounts show the pagination and page 2 requests `page=2`; each create result; a 409 stays in the dialog and keeps the typed values; a double click sends one request; "Khóa" is disabled on the admin's own row (`is_self`); lock needs confirmation; unlock, rename and resend refresh or report; a failed action shows the server message.
- [ ] **Step 2: Run** the file → FAIL.
- [ ] **Step 3: Implement**, following `session-history.tsx` and `delete-session-dialog.tsx`.
- [ ] **Step 4: Run** all frontend checks → PASS.
- [ ] **Step 5: Commit** `Add the accounts page`.

### Task 8: Overview and log pages

**Files:**
- Create: `frontend/app/admin/overview/page.tsx`, `frontend/app/admin/actions/page.tsx`, `frontend/components/admin/{overview,action-log}.tsx`
- Modify: `frontend/lib/api/admin.ts` (`getOverview()`, `listActions({ page, limit }, signal)`)
- Test: `frontend/tests/admin-overview.test.tsx`, `frontend/tests/admin-actions.test.tsx`

**Interfaces:**
- A share shows as "2,5% (3/120)"; a total of 0 shows "Chưa có dữ liệu". Note on the page: "Số liệu 30 ngày gần nhất, không gồm các phiên đã xóa."
- `ActionLog` uses shadcn/ui `Table` and `HistoryPagination` (`noun="thao tác"`, `label="Phân trang nhật ký"`). Columns: "Thời gian", "Quản trị viên", "Thao tác", "Tài khoản" (name, with the email below in small grey text, like the patient code in the history).
- Overview tiles use shadcn/ui `Card`.
- Action labels: "Tạo tài khoản", "Sửa tên", "Gửi lại email", "Khóa", "Mở khóa". A null actor shows "Quản trị viên cục bộ".

- [ ] **Step 1: Failing tests** for the formats above, the zero case, all five labels, paging, and error with "Thử lại".
- [ ] **Step 2: Run** both files → FAIL.
- [ ] **Step 3: Implement** with plain number tiles; no charts.
- [ ] **Step 4: Run** all frontend checks and `npm run build` → PASS. Run `npm run e2e` → the 4 existing scenarios pass (it empties the test database).
- [ ] **Step 5:** Check the three pages on screen with auth disabled at 390, 1024 and 1440 px, side by side with `/sessions`: same frame, table, pagination, buttons and dialogs; no horizontal page scroll, keyboard focus visible, no console errors.
- [ ] **Step 6: Commit** `Add the usage overview and action log pages`.

### Task 9: Records and setup guide

**Files:** `docs/AUTH0_SETUP.md`, `docs/DECISIONS.md`, `docs/SPEC.md`, `docs/ARCHITECTURE.md`, `docs/TESTING.md`, `docs/TASKS.md`, `HANDOFF.md`

- [ ] **Step 1:** Add D108 (CONFIRMED): the approved design. Mark D88 item 1 and D90 item 4 superseded, and D90's "no admin view" narrowed: still no access to session content.
- [ ] **Step 2:** Update AUTH0_SETUP with the steps of Task 10. Replace "Remove a doctor" with "Lock a doctor" and add the three new values to the table.
- [ ] **Step 3:** Run every check once more; record the real counts in TASKS and HANDOFF.
- [ ] **Step 4: Commit** `Record the admin dashboard and its setup steps`.

### Task 10: Rollout (with the user)

Steps 1–3 can be done at any time and should come first: they show whether Auth0 will deliver the email.

- [ ] **Step 1 (Auth0):** On the API "AI Ultrasound API", add the permission `manage:accounts`, turn on RBAC and "Add Permissions in the Access Token". Create a role "Admin" with that permission and assign it to the owner. In the API's *Application Access*, make sure the web application's user-delegated access includes `manage:accounts`.
- [ ] **Step 2 (Auth0):** Create a machine-to-machine application allowed on the Auth0 Management API with only `read:users`, `create:users`, `update:users`. Reword the change-password email in Vietnamese for both first use and reset.
- [ ] **Step 3 (email check):** From the login page, use "Forgot password" with a test account. If the email does not arrive, set up an email provider before going on.
- [ ] **Step 4 (Render):** Enter `AUTH0_CLIENT_ID` (web application), `AUTH0_MGMT_CLIENT_ID` and `AUTH0_MGMT_CLIENT_SECRET`.
- [ ] **Step 5 (Neon, before merging):** From the branch, run `alembic upgrade head`, then `python -m scripts.import_auth0_users`, both with production values set by the user. The count must equal the number of Auth0 database users. **Do not merge if it is 0: everyone would be locked out.**
- [ ] **Step 6:** Merge, wait for both deploys, sign out and sign in again.
- [ ] **Step 7 (production check):** "Quản trị" is visible to the owner and not to a test doctor. Create a test doctor, receive the email, set the password, sign in. Lock that doctor while signed in: the next action shows the blocked page. Unlock: access returns. The log shows each action. Check the Render logs for the test email: none.
- [ ] **Step 8:** Record the result as ADMIN-QA in TASKS and HANDOFF.

**If sign-in breaks after merging:** roll Render back to the previous deploy. The old code ignores the new tables, so the migration can stay.

## Known limits
- Removing the admin role in Auth0 takes effect at the next sign-in, at most 12 hours; locking is immediate.
- A user created directly in Auth0 cannot enter until an admin adds the same email in the app.
- Import reads at most 1,000 users, a limit of the Auth0 list endpoint.
