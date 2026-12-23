# Admin dashboard (design)

Status: APPROVED by the user (2026-12-23). Builds on Auth0 login (D88, D89) and per-doctor history (D90).

## Intent
The project owner creates doctor accounts and removes access inside the app instead of in the Auth0 dashboard, sees whether the app is being used and working, and can check who changed which account.

## Decided by the user (2026-12-23)
- Three parts: accounts, usage overview, action log.
- An admin cannot see other doctors' sessions, patients, transcripts or reports, only numbers.
- Doctors set their own password through an emailed link; the admin never sees or chooses one.
- Accounts are locked, never deleted. A lock takes effect immediately. An admin cannot lock their own account.
- The admin role is assigned in Auth0, not in the app.

## Approaches considered
1. **App `accounts` table plus the Auth0 Management API (chosen).** Auth0 keeps passwords and sign-in. The app stores the account list and lock state, and checks it on every request. Costs one small database read per request and one new secret on Render.
2. Auth0 only, with no table. Less to build, but a locked doctor keeps access for up to 12 hours, and the list depends on Auth0 being reachable.
3. The app's own passwords, replacing Auth0. Full control, but the app would then have to store passwords and handle resets safely. Rejected.

## Design

### Access rules
- **Admin:** an access token whose `permissions` claim contains `manage:accounts`. Every `/api/admin/*` route requires it; others get 403. Removing the role in Auth0 takes effect at the next sign-in (at most 12 hours); locking the account is immediate.
- **Every signed-in request** (all routes except `/api/health`) also requires an active row in `accounts` for the token's `sub`:
  - locked: 403 `account_locked`;
  - no row: 403 `account_not_registered` (fail closed);
  - database check fails: the request fails.
- **Changed by D109:** an admin does not work with exam sessions. Every session route answers them 403 `admin_no_sessions`, and `/sessions` leads to `/admin`. Someone who is both needs two accounts. With `AUTH_PROVIDER=disabled` the one local user keeps both.
- A request already running when the lock is set may finish. Audio links already issued expire on their own.

### Data (migration `0007`)
- `accounts`: id, `auth0_sub` (unique), email (unique, lower case), name, status (`active`/`locked`), created_at, last_login_at.
- `admin_actions`: id, created_at, actor account, target account, action (`create`, `rename`, `resend_email`, `lock`, `unlock`). It stores no old or new values. Rows are never edited or deleted by the app.
- `last_login_at` comes from the token's issue time (`iat`). This works because the app uses no refresh tokens (D89), so each sign-in produces one token.
- `sessions.owner_sub` stays as it is.

### Account actions
| Action | Behaviour |
|---|---|
| Create | Name and email. The backend creates the Auth0 user with a random password that is discarded, saves the account, then asks Auth0 to email the password link. |
| Email fails | The account stays; the admin sees "Đã tạo tài khoản nhưng chưa gửi được email" and can resend. |
| Email already in the app | 409 with a Vietnamese message. |
| Email in Auth0 but not in the app | The existing Auth0 user is added to the app and keeps its password. This also repairs a create that stopped halfway. |
| Rename | Auth0 first, then the app. The doctor's header shows the new name after the next sign-in. |
| Lock / unlock | Changes the app's own state only, so the two systems cannot disagree. A locked doctor can still pass the Auth0 login but sees only the locked page. |

Each action and its log row are saved in the same database transaction. If Auth0 fails, the admin sees an error and nothing is reported as done.

### Overview numbers
- Now: active and locked accounts; recordings today against the daily cap.
- Last 30 days (Vietnam dates): sessions created, reports exported, share of recordings whose transcription is currently failed, share of extraction runs that failed. Shares show their counts, for example "3/120".
- Deleting a session deletes its rows, so these numbers cover existing sessions only. The page says so. The daily recording counter is not affected by deletion.

### Screens (Vietnamese)
```
Quản trị    [Tài khoản]  [Tổng quan]  [Nhật ký]

Tìm tên hoặc email...                          [+ Tạo tài khoản]
Bác sĩ     Email     Trạng thái   Đăng nhập cuối   Số phiên
BS. An     an@...    Hoạt động    Hôm nay 09:12    24    [⋯]
```
- `/admin` opens on accounts. The row menu has "Sửa tên", "Gửi lại email đặt mật khẩu" and "Khóa"/"Mở khóa". Locking asks for confirmation.
- The account menu shows "Quản trị" to admins only, using a new `GET /api/me`. Anyone else opening `/admin` gets the normal 404 page.
- Locked page: "Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên." with "Đăng xuất". An unregistered account gets its own message on the same page.
- The log lists time, admin, action and account, newest first, in pages.

### Auth0 and configuration
- Turn on RBAC and "Add Permissions in the Access Token" for the API; create the permission `manage:accounts` and a role holding it; give the role to the owner.
- Create a **separate** machine-to-machine application limited to `read:users`, `create:users` and `update:users`. Its ID and secret go to Render only. The web application's secret still never goes to Render.
- Render also needs the web application's client ID (not secret) for the password email.
- **Email delivery is the main risk.** Auth0's built-in email sender is reported to be for testing, with delays or missing mail. It is acceptable for trying this out; use an own email provider before inviting real doctors. Auth0 Bot Detection may also refuse the password-email request, so test this on the real tenant first.
- The Auth0 email template should be reworded in Vietnamese to suit both a first password and a reset.

### Privacy and tests
- Doctor names, emails and Auth0 IDs are never written to server logs. Admin responses contain no patient name, patient code, transcript, field value or session ID.
- Auth0 account management sits behind an interface with a mock; default tests stay offline. With `AUTH_PROVIDER=disabled`, `local|dev` is an active admin using the mock.
- Tests must cover: every `/api/admin` route refuses a non-admin; every protected route refuses locked and unregistered accounts, found by walking the app's routes so later routes are included; self-lock refused; lock effective on the next request; each Auth0 failure point in the table above; no patient fields in admin responses.

## Non-goals
Viewing sessions as an admin, deleting accounts, per-doctor caps, moving sessions between doctors, several hospitals or departments, editing the report template or AI model in the app, assigning admins in the app, charts.

## Rollout
1. Configure Auth0 and the new Render values.
2. Apply the migration to Neon; the running code ignores the new tables.
3. Run a one-off import that adds existing Auth0 users to `accounts` as active and prints only a count. **Skipping this locks everyone out**, including the owner. Users already blocked in Auth0 are imported as locked.
4. Merge and deploy; sign in again so the token carries the admin permission.
5. On production: create a test doctor, receive the email, sign in, lock during an open session, confirm the next action is refused, unlock.

## Records on approval
Add a new decision that replaces D88 item 1 (accounts created in the Auth0 dashboard) and D90 item 4 (12-hour revocation), and narrows D90's "no admin view". Update SPEC (single role), ARCHITECTURE, AUTH0_SETUP, TASKS and HANDOFF.

## Left to the builder
Page size, exact wording of other messages, index definitions, module names, Management API token caching.
