# AUTH0 — Login with Auth0 (login only, no sign-up) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

Status: DRAFT for user approval (2026-12-21). Branch `auth0` (worktree `.worktrees/auth0`) from `main` after PR #40. Backend tasks (1–3) do not touch the files S5-UI1 changes and can start now; frontend tasks (4–8) start after the S5-UI1 PR is merged and `auth0` is rebased onto `main` (both change `lib/api/client.ts`, `app-header.tsx`, `app/page.tsx` and `tests/layout.test.tsx`). One PR for the whole branch: the backend refuses tokenless requests as soon as it is deployed, so it must not reach production before the frontend that sends tokens.

**Goal:** Every page and every `/api` call of the app requires a signed-in user. A logged-out visitor sees a minimal screen with one "Đăng nhập" button that leads to Auth0's hosted login page; there is no sign-up in the app. The project owner creates the doctors' accounts in the Auth0 dashboard and hands out the login details. History stays shared between all signed-in users (no per-user data).

**Architecture:** The browser never calls the Render backend and never sees a token. The Next.js app on Vercel holds the Auth0 session in an encrypted cookie (`@auth0/nextjs-auth0` v4: `Auth0Client`, a `proxy.ts` that mounts `/auth/login`, `/auth/callback`, `/auth/logout`). A route handler `app/api/[...path]/route.ts` is a thin same-origin proxy: it checks the session, adds `Authorization: Bearer <access token for the API audience>` and forwards the request to `BACKEND_API_URL`, passing redirects (S3 audio and DOCX links) through unfollowed. Because the browser only talks to its own origin, `<audio src>` and file downloads keep working without custom headers. FastAPI validates the JWT (RS256, issuer, audience, expiry, signature via the tenant's JWKS) in one dependency applied to every router except health. Providers follow the project pattern: a `TokenVerifier` interface with an Auth0 implementation and a `disabled` one for tests and local development; tests stay offline.

**Tech Stack:** FastAPI + PyJWT (`PyJWT[crypto]`); Next.js 16 App Router (`proxy.ts`), `@auth0/nextjs-auth0` ^4; Vitest + Testing Library; pytest.

**Spec:** `docs/DECISIONS.md` D17 (superseded by D88), D18, D85; `docs/SAFETY.md`; `docs/ARCHITECTURE.md` §6 Deployment; `backend/AGENTS.md`, `frontend/AGENTS.md`. Auth0 references to read before the frontend tasks: the SDK README and `/auth/*` route docs of the installed version, and `frontend/node_modules/next/dist/docs` for `proxy`, route handlers and `cacheComponents` (this Next version differs from older ones).

## Decisions
**D88 (CONFIRMED by the user on 2026-12-21):** (1) D17 "no authentication" is replaced by Auth0 login; (2) no per-user data separation in the MVP, the history is shared by every signed-in user; (3) login only, no sign-up: the user creates accounts in Auth0 and gives the doctors their login details; (4) new dependencies `@auth0/nextjs-auth0` (frontend) and `PyJWT[crypto]` (backend); (5) secrets live only in environment variables, and this plan states exactly where each Auth0 value goes in production (section "Auth0 values and where they go"); (6) tests run offline.

**D89 (ASSUMED, proposed here):**
1. **Same-origin proxy:** the browser calls `/api/...` on the Vercel domain; the route handler adds the token and forwards to `BACKEND_API_URL` (server-only). `getApiBaseUrl()` returns `""` (same origin); `NEXT_PUBLIC_API_BASE_URL` is retired. The proxy uses the Node runtime with `maxDuration = 300`.
2. **Logged-out screen:** `/login` shows the app title, the sentence "Đăng nhập để sử dụng ứng dụng." and one button "Đăng nhập" (a plain `<a href="/auth/login?returnTo=/sessions">`). Every other page redirects there while logged out; a signed-in user opening `/login` goes to `/sessions`.
3. **Header:** logged out: only the brand and "Đăng nhập"; logged in: the existing buttons plus "Đăng xuất" (`/auth/logout`). No email or name is shown.
4. **Session length:** application session absolute 12 hours, not rolling (shorter than the 24-hour access-token lifetime, so the token cannot expire before the session does). After that the doctor signs in again. No refresh tokens (`offline_access` is not requested).
5. **Token stays on the server:** `enableAccessTokenEndpoint: false`, so no browser script can fetch the access token.
6. **Expired or missing session while using the app:** an API call returns 401 `unauthenticated` ("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại."); the client then sends the browser to `/auth/login?returnTo=<current path>`.
7. **Fail closed:** backend `AUTH_PROVIDER` defaults to `auth0`; with `auth0` and a missing `AUTH0_DOMAIN` or `AUTH0_AUDIENCE` the app refuses to start. `AUTH_PROVIDER=disabled` (tests, local development) logs a startup warning. On the frontend, `AUTH_PROVIDER=disabled` works only when `NODE_ENV !== "production"`, so a Vercel build can never run without login.
8. **Health stays public:** `GET /api/health` needs no token on the backend and none on the proxy (Render's health check and the app's health indicator).
9. **Typing an API address in the browser while logged out goes to the login screen:** a browser page navigation (request header `Sec-Fetch-Mode: navigate`, which page scripts cannot forge) to any `/api/*` address while logged out is redirected to `/login`, like a page. Calls made by the app itself (`fetch`, `<audio src>`) are not navigations and still get the 401 JSON, which the client turns into the login redirect (item 6). A signed-in user typing an API address sees the backend's JSON as before.
10. **Vercel preview URLs cannot log in** (Auth0 callback URLs are exact); only the production domain and `localhost:3000` are registered.

## Auth0 values and where they go
You do the Auth0 dashboard steps and type every secret into the Vercel and Render dashboards yourself. Never paste a secret into chat or commit it; `.env.example` holds names only.

**In the Auth0 dashboard (once):**
1. *Applications → Create Application → Regular Web Applications.* Allowed Callback URLs: `https://ai-ultrasound-frontend.vercel.app/auth/callback, http://localhost:3000/auth/callback`. Allowed Logout URLs: `https://ai-ultrasound-frontend.vercel.app, http://localhost:3000`. Connections tab: keep only the "Username-Password-Authentication" database connection enabled (no Google or other social login).
2. *Authentication → Database → Username-Password-Authentication → Settings: turn on "Disable Sign Ups".*
3. *Applications → APIs → Create API:* name "AI Ultrasound API", Identifier `https://ai-ultrasound-api` (a name, not a real URL), signing algorithm RS256. Leave "Allow Offline Access" off.
4. *User Management → Users → Create User* for each doctor (email + password); give them the login details.

**Values to copy:**

| Value | Where it comes from | Vercel (project `frontend`, Production) | Render (service `ai-ultrasound-backend`) | Secret? |
|---|---|---|---|---|
| `AUTH0_DOMAIN` | Application → Settings → Domain (e.g. `xxx.us.auth0.com`, without `https://`) | yes | yes | no |
| `AUTH0_CLIENT_ID` | Application → Settings | yes | no | no |
| `AUTH0_CLIENT_SECRET` | Application → Settings | yes (mark Sensitive) | **never** | **yes** |
| `AUTH0_SECRET` | You generate it: `openssl rand -hex 32` (any 64 random hex characters); encrypts the session cookie | yes (mark Sensitive) | no | **yes** |
| `AUTH0_AUDIENCE` | The API Identifier from step 3 | yes | yes | no |
| `APP_BASE_URL` | `https://ai-ultrasound-frontend.vercel.app` | yes | no | no |
| `BACKEND_API_URL` | `https://ai-ultrasound-backend.onrender.com` (server-only, no `NEXT_PUBLIC_`) | yes | no | no |
| `AUTH_PROVIDER` | the word `auth0` | not set (production always uses Auth0) | set by `render.yaml` | no |

- Remove `NEXT_PUBLIC_API_BASE_URL` from Vercel when this PR is merged (it is no longer read).
- **Order:** set every Vercel and Render value above *before* merging the PR. Render keeps the old version running if the new one fails its health check, and a missing Auth0 value makes the new backend refuse to start, so a forgotten value is visible and harmless.
- **Local development** (`backend/.env`, `frontend/.env.local`, both git-ignored): `AUTH_PROVIDER=disabled` in both, plus `BACKEND_API_URL=http://localhost:8000` in the frontend file; no Auth0 values are needed. To try a real login locally, put the Vercel values in `frontend/.env.local` with `APP_BASE_URL=http://localhost:3000` and `backend/.env` with `AUTH_PROVIDER=auth0`, `AUTH0_DOMAIN`, `AUTH0_AUDIENCE`.

## Global Constraints
- No new dependency besides `@auth0/nextjs-auth0` (frontend) and `PyJWT[crypto]` (backend).
- Secrets only in environment variables; `.env.example` lists names, one comment line each saying where it is used.
- Logs contain no token, no `sub`, no email, no `Authorization` header (request logging already records only method, path, status, duration).
- Error body stays `{"code", "message_vi"}`; the 401 body is `{"code": "unauthenticated", "message_vi": "Cần đăng nhập."}` with `WWW-Authenticate: Bearer`.
- Default tests run offline: no call to Auth0; JWTs are signed by an RSA key generated inside the test and verified through an injected key resolver.
- Backend: `ruff check`, `ruff format --check`, full `pytest`. Frontend: `npx vitest run`, `npm run lint`, `npx next typegen && npx tsc --noEmit`, `npm run build`.
- `docs/templates/ultrasound_report_template.docx` untouched; synthetic data only.

## Review Focus
1. **Every route is protected:** each `/api` route except health returns 401 without a token, with an expired token, with a wrong audience, a wrong issuer, an `alg: none` token and an HS256 token signed with a public-key-looking secret. Test `test_every_route_requires_a_token` iterates `app.routes` so a route added later cannot be forgotten (Task 2).
2. **Misconfiguration fails closed:** `AUTH_PROVIDER` unset, with no domain or audience, stops startup; the frontend ignores `disabled` when `NODE_ENV` is `production`. Tests in Tasks 1 and 5.
3. **The proxy cannot be steered:** `/api/..%2F`, `/api//evil.test`, a `path` starting with a scheme or `@host` never reach another host; browser cookies and `Authorization` headers are not forwarded; a backend `Set-Cookie` is not returned; a 302 to S3 is returned as is, not followed; a multipart upload arrives intact. Tests in Task 4.
4. **Logged-out behaviour:** pages redirect to `/login`; a browser navigation to `/api/*` redirects to `/login` while a `fetch` or `<audio>` request to `/api/*` answers 401 JSON; `/auth/*`, `/login`, `/api/health` and static assets stay reachable, and `returnTo` cannot point to another origin. Tests in Tasks 5 and 6.
5. **The token never reaches the browser or the logs:** `enableAccessTokenEndpoint` is false, no response from the proxy contains the token, no log line contains it. Tests in Tasks 2 and 5.

---

### Task 1: Settings and token verifier (backend)

**Files:**
- Create: `backend/app/auth/__init__.py`, `backend/app/auth/verifier.py`, `backend/app/auth/factory.py`
- Modify: `backend/requirements.txt` (`PyJWT[crypto]>=2.8`), `backend/app/core/config.py`, `backend/tests/conftest.py` (set `os.environ["AUTH_PROVIDER"] = "disabled"` at import so every existing test keeps running without tokens), `.env.example`
- Test: `backend/tests/unit/test_auth_verifier.py`, `backend/tests/unit/test_config.py`

**Interfaces:**
- Produces: `Settings.auth_provider: Literal["auth0", "disabled"] = "auth0"`, `Settings.auth0_domain: str | None`, `Settings.auth0_audience: str | None`.
- Produces: `class TokenVerifier(Protocol): def verify(self, token: str) -> dict[str, Any]` (returns the claims, raises `TokenError`); `class TokenError(Exception)`; `class Auth0Verifier(domain: str, audience: str, key_resolver: Callable[[str], Any] | None = None)` — default resolver is `PyJWKClient(f"https://{domain}/.well-known/jwks.json", cache_keys=True)`; accepts RS256 only, requires `exp`, `iss == f"https://{domain}/"` and `aud` containing the audience; `class DisabledVerifier` (returns `{}`); `build_verifier(settings: Settings) -> TokenVerifier` raising `RuntimeError("AUTH0_DOMAIN and AUTH0_AUDIENCE are required when AUTH_PROVIDER=auth0")` when a value is blank.

- [ ] **Step 1: Write the failing tests** (RSA key generated with `cryptography` inside a fixture; `key_resolver` returns its public key): a valid token passes and returns its claims; expired, wrong `aud`, wrong `iss`, wrong signature (another key), `alg: none`, HS256 signed with the public key bytes, missing `exp`, and a malformed string all raise `TokenError`; a list `aud` containing the audience passes; `build_verifier` returns `DisabledVerifier` for `disabled`, raises for `auth0` with a blank domain or audience; `Settings()` with no `AUTH_PROVIDER` defaults to `auth0` (`monkeypatch.delenv`).
- [ ] **Step 2: Run** `pt5.sh tests/unit/test_auth_verifier.py tests/unit/test_config.py -q` (the PostgreSQL-free parts run anywhere) → FAIL.
- [ ] **Step 3: Implement.** `jwt.decode(token, key, algorithms=["RS256"], audience=..., issuer=..., options={"require": ["exp", "iss", "aud"]})`; wrap every `jwt.PyJWTError` and resolver failure in `TokenError` without the token in the message.
- [ ] **Step 4: Run** → PASS; whole backend suite still green.
- [ ] **Step 5: Commit** `Add the Auth0 token verifier and settings (AUTH0)`.

### Task 2: Protect every API route (backend)

**Files:**
- Modify: `backend/app/api/deps.py` (`get_verifier`, `current_user`), `backend/app/main.py` (build the verifier, `app.state.verifier`, startup warning for `disabled`, dependency on every router except health), `backend/app/core/errors.py` (401 helper if needed)
- Test: `backend/tests/api/test_auth.py`

**Interfaces:**
- Consumes: Task 1 `TokenVerifier`, `TokenError`, `build_verifier`.
- Produces: `current_user(request, verifier) -> dict[str, Any]` (reads `Authorization: Bearer <token>`; any other scheme, a missing header or a `TokenError` raises `AppError("unauthenticated", "Cần đăng nhập.", 401)`); `create_app` adds `dependencies=[Depends(current_user)]` to the reports, sessions, utterances, extraction and exports routers.

- [ ] **Step 1: Write the failing tests** (app built with `auth_provider="auth0"`, a verifier whose keys come from a test RSA key injected through `app.state.verifier` or a factory argument): `test_every_route_requires_a_token` (for each `/api` route in `app.routes` except `/api/health`: request without a token → 401 with the body above and a `WWW-Authenticate: Bearer` header); the same routes with a valid token no longer return 401 (they may return 404 or 422); `/api/health` is 200/503 without a token; `Authorization: Basic …` → 401; an invalid token does not appear in the response body or in captured log records (`caplog`); with `AUTH_PROVIDER=disabled` requests pass and startup logs one warning; `create_app` with `auth0` and no domain raises.
- [ ] **Step 2: Run** `pt5.sh tests/api/test_auth.py -q` → FAIL.
- [ ] **Step 3: Implement.** The 401 header is added by returning an `AppError` subclass or by extending the error handler with an optional `headers` field; keep the handler's body shape.
- [ ] **Step 4: Run** the whole backend suite, `ruff check .`, `ruff format --check .` → PASS.
- [ ] **Step 5: Commit** `Require a valid Auth0 token on every API route (AUTH0)`.

### Task 3: Backend configuration and records

**Files:**
- Modify: `render.yaml` (`AUTH_PROVIDER` value `auth0`, `AUTH0_DOMAIN` and `AUTH0_AUDIENCE` with `sync: false`), `docs/ARCHITECTURE.md` (§6 configuration and the API section), `docs/TESTING.md` (auth cases)
- Create: `docs/AUTH0_SETUP.md` (the dashboard steps and the table "Auth0 values and where they go" from this plan, written for the project owner, with the deploy order)

- [ ] **Step 1:** Write `docs/AUTH0_SETUP.md` from this plan's sections "Auth0 values and where they go" and "Decisions" (D88/D89); no secret values.
- [ ] **Step 2:** Update `render.yaml`, ARCHITECTURE and TESTING; `docs/DECISIONS.md`: add D88 (CONFIRMED) and D89 (ASSUMED), change D17's status text to "Superseded by D88 (2026-12-21)"; `docs/SAFETY.md` and `docs/SPEC.md` §1 "no login" lines reworded to "Auth0 login (D88)".
- [ ] **Step 3:** Run the whole backend suite → PASS.
- [ ] **Step 4: Commit** `Record D88 and D89 and the Auth0 setup (AUTH0)`.

*(The frontend tasks start here, after S5-UI1 is merged and `auth0` is rebased onto `main`.)*

### Task 4: Same-origin API proxy (frontend)

**Files:**
- Modify: `frontend/package.json` and `package-lock.json` (`npm install @auth0/nextjs-auth0@^4`), `frontend/lib/config.ts` (`getApiBaseUrl()` returns `""`), `frontend/lib/api/client.ts` (drop the null-base error path, add the 401 handling of Task 6 later), `frontend/lib/api/health.ts` callers, `frontend/tests/api-client.test.ts`, `exports-menu.test.tsx`, `health.test.ts`, `workspace.test.tsx` (they stub the base URL)
- Create: `frontend/lib/auth/auth0.ts`, `frontend/lib/auth/backend.ts` (`backendUrl(path: string[], search: string): URL | null`, `authDisabled(): boolean`), `frontend/app/api/[...path]/route.ts`
- Test: `frontend/tests/api-proxy.test.ts`, `frontend/tests/backend-url.test.ts`

**Interfaces:**
- Produces: `auth0` — `new Auth0Client({ authorizationParameters: { audience: process.env.AUTH0_AUDIENCE, scope: "openid profile email" }, session: { rolling: false, absoluteDuration: 43200 }, enableAccessTokenEndpoint: false })` (verify option names against the installed SDK before use).
- Produces: `backendUrl(segments, search)` → the absolute URL under `BACKEND_API_URL` + `/api/…`, or `null` for any segment that is empty, `.`/`..`, contains `/`, `\`, `%2f`, `%5c` or `:`, or when `BACKEND_API_URL` is unset; `authDisabled()` → `true` only for `AUTH_PROVIDER === "disabled"` and `NODE_ENV !== "production"`.
- Produces: route handlers `GET, POST, PATCH, DELETE, HEAD` and `export const maxDuration = 300`, `export const runtime = "nodejs"`.

- [ ] **Step 1: Write the failing tests** (`auth0.getAccessToken` and global `fetch` mocked): `backend-url` table (normal path, `..`, `%2e%2e`, `%2F`, `a:b`, `//evil.test`, empty segment, unset base) and `authDisabled` in dev/production; proxy: forwards method, path, query and body to the backend URL with `Authorization: Bearer abc`; does not forward `cookie`, the browser's `authorization` or `host`; forwards `content-type` (multipart boundary intact), `range`, `accept`; returns the backend status, `content-type`, `content-length`, `content-disposition`, `accept-ranges`, `content-range`, `cache-control` and `location`, drops `set-cookie`; `redirect: "manual"` so a 302 with an S3 `Location` is returned unchanged; no session → 401 `{"code":"unauthenticated",…}` and no backend call, except `/api/health` which is forwarded without a token; `getAccessToken` failing → 401; with `authDisabled()` no token is requested and no `Authorization` header is sent; a network failure to the backend → 502 `{"code":"backend_unreachable","message_vi":"Không kết nối được máy chủ."}`.
- [ ] **Step 2: Run** `npx vitest run tests/api-proxy.test.ts tests/backend-url.test.ts` → FAIL.
- [ ] **Step 3: Implement** (read the Next route-handler and streaming docs in `node_modules/next/dist/docs` first; the request body is passed as a stream with `duplex: "half"`).
- [ ] **Step 4: Run** the new tests and the four updated test files → PASS.
- [ ] **Step 5: Commit** `Add the same-origin API proxy with the Auth0 token (AUTH0)`.

### Task 5: Login routes, protection and header (frontend)

**Files:**
- Create: `frontend/proxy.ts`, `frontend/lib/auth/guard.ts`, `frontend/app/login/page.tsx`, `frontend/components/layout/auth-control.tsx`
- Modify: `frontend/components/layout/app-header.tsx`, `frontend/tests/layout.test.tsx`
- Test: `frontend/tests/auth-guard.test.ts`, `frontend/tests/login-page.test.tsx`, `frontend/tests/layout.test.tsx`

**Interfaces:**
- Consumes: Task 4 `auth0`, `authDisabled`.
- Produces: `guardDecision(pathname: string, signedIn: boolean, isNavigation: boolean): "pass" | "redirect-login" | "unauthorized"` in `guard.ts` — `/auth/*`, `/login`, `/api/health`, `/_next/*` and static files `pass`; a signed-in user always `pass`; logged out: `/api/*` → `redirect-login` when `isNavigation` and `unauthorized` otherwise, anything else → `redirect-login`. `isNavigation(request.headers)` is true only for `Sec-Fetch-Mode: navigate`.
- Produces: `proxy(request)` — `auth0.middleware(request)` first (it serves `/auth/*` and refreshes the cookie); then, unless `authDisabled()`, applies `guardDecision` using `auth0.getSession(request)`: `redirect-login` → redirect to `/login`; `unauthorized` → 401 JSON (`isNavigation` comes from the request's `Sec-Fetch-Mode` header); `config.matcher` per the SDK's documentation (everything except static assets). `<AuthControl />` — async server component inside `Suspense`: logged out → link "Đăng nhập" (`<a href="/auth/login?returnTo=/sessions">`), logged in → link "Đăng xuất" (`<a href="/auth/logout">`); always shows "Đăng xuất" when `authDisabled()` is false and a session exists, nothing when `authDisabled()`.

- [ ] **Step 1: Write the failing tests:** `guardDecision` table (all cases above, including `/api/health`, `/auth/login`, `/login`, `/sessions/abc`, and `/api/sessions` as a navigation → `redirect-login` and as a `fetch` → `unauthorized`); `isNavigation` is true for `Sec-Fetch-Mode: navigate`, false for `cors`, `no-cors`, `same-origin` and a missing header; login page renders the title, the sentence "Đăng nhập để sử dụng ứng dụng." and a link "Đăng nhập" with href `/auth/login?returnTo=/sessions`, and redirects a signed-in user to `/sessions`; header logged out shows only the brand and "Đăng nhập" (no "Lịch sử", no "Phiên mới"); logged in shows the existing buttons plus "Đăng xuất" linking to `/auth/logout`; an `auth0` module source check that `enableAccessTokenEndpoint` is `false`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** (read the SDK's quickstart for `proxy.ts` and the Next docs for the `proxy` file convention and `cacheComponents`; use plain `<a>` for the `/auth/*` links, as the SDK requires).
- [ ] **Step 4: Run** → PASS; then the whole frontend suite, lint, typegen + tsc, build.
- [ ] **Step 5: Commit** `Add login routes, route protection and header sign-in/out (AUTH0)`.

### Task 6: Handle an expired session in the client (frontend)

**Files:**
- Modify: `frontend/lib/api/client.ts`
- Test: `frontend/tests/api-client.test.ts`

**Interfaces:**
- Produces: on a 401 response, `request` throws `ApiError("unauthenticated", "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.", 401)` and, when `window` exists, calls `window.location.assign("/auth/login?returnTo=" + encodeURIComponent(location.pathname))` (only the path, never the query).

- [ ] **Step 1: Write the failing tests:** a 401 body is mapped to the `ApiError` above and triggers `assign` once with the encoded current path; a 403 or 500 does not; the upload queue (S5-UI1) does not retry a 401 (it is a 4xx).
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement. Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `Send the doctor back to login when the session has expired (AUTH0)`.

### Task 7: Frontend configuration and records

**Files:**
- Modify: `.env.example` (add `AUTH_PROVIDER`, `AUTH0_DOMAIN`, `AUTH0_AUDIENCE`, `AUTH0_CLIENT_ID`, `AUTH0_CLIENT_SECRET`, `AUTH0_SECRET`, `APP_BASE_URL`, `BACKEND_API_URL`, remove `NEXT_PUBLIC_API_BASE_URL`; one comment line each saying where it is used), `frontend/README.md`, `frontend/AGENTS.md` (commands and the new env names), `docs/ARCHITECTURE.md` (§6 table: Vercel row), `docs/AUTH0_SETUP.md` (frontend values), `docs/TASKS.md`, `HANDOFF.md`

- [ ] **Step 1:** Update the files; add an "AUTH0" task line to `docs/TASKS.md` with real test counts after the closing checks.
- [ ] **Step 2: Commit** `Document the Auth0 configuration (AUTH0)`.

### Task 8: Manual check

- [ ] **Step 1 (local, auth disabled):** backend with `AUTH_PROVIDER=disabled` and mock providers, `npm run dev` with `AUTH_PROVIDER=disabled`, `BACKEND_API_URL=http://localhost:8000`: create a session, record with the mock ASR, play audio, finalize and download the DOCX through the proxy (relative `/api/...` URLs), upload a recording through the proxy. Screenshots for the user.
- [ ] **Step 2 (local, real Auth0, by the user):** with the Auth0 values from the table in `frontend/.env.local` and `backend/.env`, the user signs in at `http://localhost:3000` (I do not type passwords); I check: logged-out redirect to `/login`, the button leads to Auth0's login page, sign-in lands on `/sessions`, "Đăng xuất" returns to `/login`, typing `/api/sessions` in the address bar while logged out lands on `/login`, and the same URL requested with `fetch` from the browser console returns the 401 JSON.
- [ ] **Step 3 (production, by the user after the env values are set and the PR is merged):** sign in at the Vercel URL, run one full session (record, finalize, download, play audio, delete) and a sign-out; record the result in `docs/TASKS.md` as AUTH0-QA.

## Closing checks
- Backend: `ruff check .`, `ruff format --check .`, full `pytest` (PostgreSQL test DB).
- Frontend: `npx vitest run`, `npm run lint`, `npx next typegen && npx tsc --noEmit`, `npm run build` (with `BACKEND_API_URL`, `AUTH_PROVIDER=disabled` for the local build check).
- `git diff` shows only `@auth0/nextjs-auth0` and `PyJWT[crypto]` as new dependencies; no secret value in any tracked file (`git grep -n "AUTH0_CLIENT_SECRET="` shows only `.env.example` with an empty value).

## Known limits
- The proxy runs in a Vercel function: request bodies are limited to about 4.5 MB and a request to about 300 seconds. A push-to-talk recording of up to 60 seconds is far below the size limit; `MAX_AUDIO_BYTES` stays 10 MB on the backend and larger files would fail at Vercel first.
- Each API call now takes one extra hop (Vercel to Render); the Render free tier's cold start still applies.
- After 12 hours the session ends and the doctor signs in again; work in progress that is not yet saved to the server (an unsent recording) is lost at that moment.
- Vercel preview deployments cannot log in (callback URLs are exact); only production and `localhost:3000` work.
- Accounts are managed only in the Auth0 dashboard; there is no in-app account management, password reset page or role. Auth0's login page handles "forgot password" if the connection allows it.
- Everyone who can sign in sees the same history (D88 item 2); per-user separation needs a user column and a migration, after the MVP.
- The daily utterance cap stays global (D86).
