# D90: Per-doctor session history (design)

Status: DRAFT for user approval (2026-12-21). Follows Auth0 login (D88, D89; PRs #42, #43).

## Intent
Each doctor signs in with their own Auth0 account and can see, open, edit, export and delete only the sessions they created. Opening another doctor's session by its address must behave as if it did not exist. Goal: the app is ready for several doctors whose patients must stay separate. Data stays synthetic in the MVP.

## Decisions by the user (2026-12-21)
- Per-doctor separation replaces D88 item 2 ("every signed-in user sees the same history").
- Revocation for the MVP: blocking a user in Auth0 stops new sign-ins; a session already open may keep working until it ends (at most 12 hours, D89). Immediate revocation (an app `accounts` table checked on every request) is a later slice, before real patient data.
- No per-doctor daily cap. The deployment-wide cost cap (D86) is unchanged.

## Approaches considered
1. **Owner column, 12-hour revocation (chosen).** Store the Auth0 `sub` on each session and check it on every session route. Least work; meets "each doctor sees only their sessions".
2. Owner column plus short-lived access tokens (about 15 minutes) and rotating refresh tokens. Revocation within about 15 minutes; about 25% more work, mostly Auth0 and SDK configuration; reverses D89 item 4. Not chosen.
3. Owner column plus an `accounts` table checked on every request, with a disable command and a "Tài khoản đã bị khóa" page. Immediate revocation; about 40–50% more work. Deferred to a later slice. Choice 1 stores the owner as the Auth0 `sub`, so this can be added later without changing the separation.

## Design
- **Identity:** the `sub` claim of the verified access token (the Auth0 `user_id`, e.g. `auth0|abc123`), never the email. A token without `sub` is rejected with 401. `sub` is not logged (D89 log rule stays).
- **Data:** migration `0006_session_owner` adds `sessions.owner_sub TEXT NULL` and an index for the history query (owner, then the existing `created_at DESC, id DESC` order). New sessions always get the caller's `sub`.
- **Existing sessions:** after the migration they have no owner and nobody can see them (fail closed). A one-off command, run by the owner against Neon, assigns them to one account: `python -m scripts.assign_session_owner --owner-sub "<Auth0 user_id>"` (only rows with no owner; prints the count; no patient data printed).
- **Access rule, one place:** a repository function loads a session only when `id` and `owner_sub` both match; otherwise 404 `session_not_found`, the same answer as a missing session. Every route and service that takes a session ID goes through it: open, report edit, utterance upload, inclusion, ASR retry, audio playback, extraction, finalize, export list and download, delete. Audio and DOCX files on S3 are reached only through these routes, so they are covered too.
- **History:** list and search return only the caller's sessions; `total` counts only them.
- **Local development and tests:** with `AUTH_PROVIDER=disabled` every request acts as one fixed local user (`sub` = `local|dev`), so the app keeps working without Auth0 and local data is not mixed with a real account.
- **Frontend:** no change expected; the API already returns only the right sessions and a foreign session ID already shows "Không tìm thấy phiên."
- **Tests:** two tokens with different `sub` values. A test walks every `/api` route that has `{session_id}` in `app.routes` (so a route added later cannot be forgotten) and asserts that doctor B gets 404 on doctor A's session and that A's data is unchanged. List, search and totals exclude other doctors' sessions. A token without `sub` is 401. Legacy rows with no owner are invisible until assigned; the assign command only touches rows with no owner.
- **Records:** D90 in `docs/DECISIONS.md`; D88 item 2 marked superseded; `docs/AUTH0_SETUP.md` gains "how to remove a doctor" (block in Auth0; access ends within 12 hours) and the legacy-assignment step; HANDOFF and TASKS updated.

## Non-goals
Immediate revocation, an admin role that sees every session, sharing sessions between doctors, per-doctor daily cap, an access audit log, in-app account management. Enabling MFA in the Auth0 dashboard is recommended in `docs/AUTH0_SETUP.md` but is a dashboard setting, not code.

## Deploy order
1. Run `alembic upgrade head` on Neon (adds a nullable column and an index; the running code ignores it).
2. Merge; Render deploys. Every existing session becomes invisible.
3. Run the assign command with your Auth0 `user_id` so the old sessions show up in your history again.

## Left to the builder
Names of the repository function and test helpers; whether services take `owner_sub` or an already-checked session row; the exact index definition.
