# Auth0 setup (D88, D89, D90)

For the project owner. Do the Auth0 steps once, type every secret into the Vercel and Render dashboards yourself, and never paste a secret into chat or commit it. `.env.example` lists names only.

## 1. In the Auth0 dashboard
1. **Applications → Create Application → Regular Web Applications.** Settings:
   - Allowed Callback URLs: `https://ai-ultrasound-frontend.vercel.app/auth/callback, http://localhost:3000/auth/callback`
   - Allowed Logout URLs: `https://ai-ultrasound-frontend.vercel.app, http://localhost:3000`
   - Connections tab: keep only "Username-Password-Authentication" enabled (no Google or other social login).
2. **Authentication → Database → Username-Password-Authentication → Settings: turn on "Disable Sign Ups".**
3. **Applications → APIs → Create API:** name "AI Ultrasound API", Identifier `https://ai-ultrasound-api` (a name, not a real URL), signing algorithm RS256. Leave "Allow Offline Access" off.
4. **Authorize the application for the API.** Open *Applications → APIs → AI Ultrasound API → Application Access*, find the application, click *Edit*, and on the *User-Delegated Access* tab click *Grant Access* (the API has no permissions, so there is nothing to select). Without this, sign-in fails at `/auth/callback` with "Client ... is not authorized to access resource server".
5. **User Management → Users → Create User** for each doctor (email and password) and give them the login details.

## 2. Values and where they go

| Value | Where it comes from | Vercel (frontend project, Production) | Render (`ai-ultrasound-backend`) | Secret? |
|---|---|---|---|---|
| `AUTH0_DOMAIN` | Application → Settings → Domain, e.g. `xxx.us.auth0.com`, without `https://` | yes | yes | no |
| `AUTH0_CLIENT_ID` | Application → Settings | yes | no | no |
| `AUTH0_CLIENT_SECRET` | Application → Settings | yes (mark Sensitive) | **never** | **yes** |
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
- Accounts, password resets and removals are done only in the Auth0 dashboard.

## 5. Remove a doctor
Open *User Management → Users*, pick the doctor and choose *Block* (or delete the user). They cannot sign in again; a session that is already open keeps working until it ends, at most 12 hours. Their sessions stay in the database and are visible to no one else.

## 6. After deploying D90 (once)
Sessions created before D90 have no owner and are hidden from everyone until they are assigned.
1. Before merging, apply the migration to Neon: from `backend/`, with `DATABASE_URL` set to the Neon value, run `alembic upgrade head`.
2. After the deploy, find your own `user_id` in *User Management → Users → (your user)* (it looks like `auth0|...`). Do not paste it into chat or any file.
3. From `backend/`, with the same `DATABASE_URL`, run `python -m scripts.assign_session_owner --owner-sub "<your user_id>"`. It prints only `Assigned <n> session(s).`; running it again prints 0.

## 7. Optional: multi-factor sign-in
*Security → Multi-factor Auth*: turn on One-time Password and set the policy to *Always*. No code change is needed.
