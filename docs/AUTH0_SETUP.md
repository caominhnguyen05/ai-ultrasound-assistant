# Auth0 setup (D88, D89, D90, D108)

For the project owner. Do the Auth0 steps once, type every secret into the Vercel and Render dashboards yourself, and never paste a secret into chat or commit it. `.env.example` lists names only.

## 1. In the Auth0 dashboard
1. **Applications → Create Application → Regular Web Applications.** Settings:
   - Allowed Callback URLs: `https://ai-ultrasound-frontend.vercel.app/auth/callback, http://localhost:3000/auth/callback`
   - Allowed Logout URLs: `https://ai-ultrasound-frontend.vercel.app, http://localhost:3000`
   - Connections tab: keep only "Username-Password-Authentication" enabled (no Google or other social login).
2. **Authentication → Database → Username-Password-Authentication → Settings: turn on "Disable Sign Ups".**
3. **Applications → APIs → Create API:** name "AI Ultrasound API", Identifier `https://ai-ultrasound-api` (a name, not a real URL), signing algorithm RS256. Leave "Allow Offline Access" off.
4. **Authorize the application for the API.** Open *Applications → APIs → AI Ultrasound API → Application Access*, find the application, click *Edit*, and on the *User-Delegated Access* tab click *Grant Access*. Once the permission of section 8 exists, make sure it is included here. Without this, sign-in fails at `/auth/callback` with "Client ... is not authorized to access resource server".
5. Doctors' accounts are created in the app, at *Quản trị → Tài khoản* (D108). Only the first admin is created here, under *User Management → Users → Create User*.

## 2. Values and where they go

| Value | Where it comes from | Vercel (frontend project, Production) | Render (`ai-ultrasound-backend`) | Secret? |
|---|---|---|---|---|
| `AUTH0_DOMAIN` | Application → Settings → Domain, e.g. `xxx.us.auth0.com`, without `https://` | yes | yes | no |
| `AUTH0_CLIENT_ID` | Application → Settings (the web application) | yes | yes (password email only) | no |
| `AUTH0_CLIENT_SECRET` | Application → Settings | yes (mark Sensitive) | **never** | **yes** |
| `AUTH0_MGMT_CLIENT_ID` | The machine-to-machine application of section 8 | no | yes | no |
| `AUTH0_MGMT_CLIENT_SECRET` | The machine-to-machine application of section 8 | **never** | yes | **yes** |
| `AUTH0_SECRET` | You generate it: `openssl rand -hex 32`; encrypts the session cookie | yes (mark Sensitive) | no | **yes** |
| `AUTH0_AUDIENCE` | The API Identifier from step 3 | yes | yes | no |
| `APP_BASE_URL` | `https://ai-ultrasound-frontend.vercel.app` | yes | no | no |
| `BACKEND_API_URL` | `https://ai-ultrasound-backend.onrender.com` (server-only, no `NEXT_PUBLIC_`) | yes | no | no |
| `AUTH_PROVIDER` | the word `auth0` | not set (production always uses Auth0) | set by `render.yaml` | no |

- Remove `NEXT_PUBLIC_API_BASE_URL` from Vercel when the frontend part is merged; it is no longer read.
- **Order:** set every value above on Vercel and Render *before* merging the PR. Render keeps the old version running when the new one fails its health check, and a missing Auth0 value makes the new backend refuse to start, so a forgotten value is visible and harmless.

## 3. Local development
`backend/.env` and `frontend/.env.local` (both git-ignored): `AUTH_PROVIDER=disabled` in both, plus `BACKEND_API_URL=http://localhost:8000` in the frontend file. No Auth0 values are needed. To try a real login locally, put the Vercel values in `frontend/.env.local` with `APP_BASE_URL=http://localhost:3000`, and in `backend/.env` set `AUTH_PROVIDER=auth0`, `AUTH0_DOMAIN`, `AUTH0_AUDIENCE`.

## 4. Behaviour to expect
- Application session: 12 hours, then the doctor signs in again. Vercel preview URLs cannot log in (callback URLs are exact).
- Each doctor sees only the sessions they created (D90). Opening another doctor's session address shows "Không tìm thấy phiên."
- Accounts are created, renamed and locked in the app at `/admin`. A user made directly in Auth0 cannot use the app until an admin adds the same email there.

## 5. Lock a doctor
In the app: *Quản trị → Tài khoản → ⋯ → Khóa*. It works from the doctor's next action, also when they are signed in. Their sessions stay and are visible to no one else; *Mở khóa* gives access back. A user who was blocked in the Auth0 dashboard must also be unblocked there, because the app does not change Auth0's own block. Do not delete the user in Auth0: a new user with the same email gets a new ID and would not see the old sessions.

## 6. After deploying D90 (once)
Sessions created before D90 have no owner and are hidden from everyone until they are assigned.
1. Before merging, apply the migration to Neon: from `backend/`, with `DATABASE_URL` set to the Neon value, run `alembic upgrade head`.
2. After the deploy, find your own `user_id` in *User Management → Users → (your user)* (it looks like `auth0|...`). Do not paste it into chat or any file.
3. From `backend/`, with the same `DATABASE_URL`, run `python -m scripts.assign_session_owner --owner-sub "<your user_id>"`. It prints only `Assigned <n> session(s).`; running it again prints 0.

## 7. Optional: multi-factor sign-in
*Security → Multi-factor Auth*: turn on One-time Password and set the policy to *Always*. No code change is needed.

## 8. Admin pages (D108, once, before merging)
**In Auth0**
1. *Applications → APIs → AI Ultrasound API → Permissions*: add `manage:accounts` ("Manage doctor accounts").
2. Same API, *Settings → RBAC Settings*: turn on **both** "Enable RBAC" and "Add Permissions in the Access Token".
3. Same API, *Application Access*: the web application's user-delegated access must include `manage:accounts`.
4. *User Management → Roles*: create "Admin", add the permission `manage:accounts` of this API, and assign the role to an account kept for managing accounts. An admin account cannot create or open exam sessions (D109), so give a doctor account no role. Assign it to nobody else unless they should manage accounts.
5. *Applications → Create Application → Machine to Machine*, named "AI Ultrasound account management". Authorize it for the **Auth0 Management API** with only `read:users`, `create:users`, `update:users`.
6. *Branding → Email Templates → Change Password*: write it in Vietnamese so that it suits both a first password and a reset.
7. Check the email: on the login page choose "Forgot password" for a test account. If nothing arrives (also look in spam), set up your own email provider under *Branding → Email Provider* before inviting doctors; Auth0's built-in sender is meant for testing.

**On Render:** enter `AUTH0_CLIENT_ID`, `AUTH0_MGMT_CLIENT_ID` and `AUTH0_MGMT_CLIENT_SECRET` (section 2).

**Database, before merging.** From `backend/` on the branch, in a shell that has `DATABASE_URL` (Neon), `AUTH_PROVIDER=auth0`, `AUTH0_DOMAIN`, `AUTH0_AUDIENCE` and the three values above:
1. `alembic upgrade head`
2. `python -m scripts.import_auth0_users`. It prints the database host and three counts, for example:
   ```
   Database host: ep-....neon.tech
   Auth0 users: 3. Imported: 3. Already listed: 0.
   Accounts that can use the app now: 3.
   ```

Check all three before merging, because the app refuses every account that is not on its list, including yours:
- **The host is Neon, not `localhost`.** A variable missing from your shell is taken from `backend/.env`, so both commands may have run on your local database.
- "Auth0 users" equals the number of username-password users in *User Management → Users*.
- Your own account is there: in the Neon SQL editor, `SELECT email, status FROM accounts;` lists your email as `active`.

The command can be run again; it then imports 0 and lists the rest as "Already listed". Users blocked in Auth0 are imported as locked.

**After the deploy:** sign out and in again, because only a new token carries the admin permission. "Quản trị" then appears in the account menu.

**If nobody can get in:** in Render, roll back to the previous deploy. The old version ignores the new tables, so the migration can stay.
