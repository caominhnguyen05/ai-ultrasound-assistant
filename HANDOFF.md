# Agent handoff

## Fewer requests on page load (2026-12-24, branch `perf-list-page-requests`, not merged)
- The `/sessions/{id}?_rsc=` requests on the history page are Next.js link prefetches, not API calls, and stay on purpose: about 1.4 kB per row plus one shared 9.5 kB shell, served by Vercel without the backend. Measured on production on a slow network, two runs each: a click changes the screen in 28 and 57 ms with prefetch, 3.8 and 5.9 s without.
- Only the header brand link has `prefetch={false}` (about 21 kB for the landing page).
- The account menu takes `admin` from the server session, so normal pages no longer call `GET /api/me`. The admin gate still does.
- `/sessions` still calls `GET /api/health` (the connection status badge), left as is.
- Verification (merged with `main`): 375 frontend tests passed, `next build` succeeded; eslint and tsc clean before the merge. Not checked in a browser: needs the deployed site.

## Landing image loading (2026-12-24, branch `landing-image-loading`, not pushed)
- Landing pictures are static imports (`components/landing/photos.ts`) with `placeholder="blur"`; the hero asks for the other full-screen photos only after the first has loaded or failed. `vitest.config.mts` gives picture imports the shape Next gives them.
- Why: production answered optimised images with `max-age=0, must-revalidate`, so every visit asked again. A local build of this branch sends `immutable`; **check the header on the Vercel deploy**.
- Verification: frontend 374 passed, eslint and tsc clean, `next build` succeeded; seen in Chrome at 1536 and 390 px. Local throttled Chrome (100 ms, 1.6 Mbps): first hero photo 3.6 s before, 3.4 s after (3 runs each); at 10 Mbps no clear difference. E2E and backend tests not run (landing page only).

## Admin part in the user guide (2026-12-23, branch `docs-admin-guide`)
- `docs/huong-dan/` guide: new "Phần 3. Dành cho quản trị viên" (3.1 to 3.3, figures 22 and 23 with made-up data), plus the subtitle, table of contents, 2.1, 2.2 and 2.15. "Người quản lý ứng dụng" is now "quản trị viên", as in the app.
- Verification: schema validation passed; rendered with Word (22 pages), changed pages looked at, table of contents page numbers match. No code change, so no tests run.

## ADMIN-QA closed and task statuses updated (2026-12-23, branch `docs-task-status`)
- ADMIN-QA is DONE: the user reports checking it on production and receiving the Auth0 password email. The steps of plan task 10 were not reported one by one (lock and unlock of a signed-in doctor, Render logs).
- `docs/TASKS.md` now shows the landing page and admin work as merged. Open: the S6-INFRA1 real-microphone check.

## Empty session history (2026-12-23, branch `history-empty-table`, not merged)
- With nothing to list, `/sessions` keeps the table headings and says so in one row inside the table, both for no sessions and for a search with no match (`components/history/session-history.tsx`).
- Verification: frontend 370 passed, eslint and tsc clean, 4 E2E scenarios passed; seen at 1280 and 390 px with a mocked API. Backend tests not run (no backend change).
- Open: "Cài đặt tài khoản" in the doctor's account menu does nothing.

## Landing page for admins (2026-12-23, branch `admin-landing-copy`, merged in PR #67; checked on production as admin and as doctor)
- D113: `getViewer` marks an admin (`isAdminSession`), and the hero, closing section and header lead to `/admin` (`StartLink` in `components/landing/landing-button.tsx`). The sidebar's account box is smaller (264 px wide, `components/admin/sidebar-account.tsx`).
- Verification: frontend 369 passed, eslint, tsc and `next build` clean; the box measured in Chrome at 1100 and 390 px. The admin landing texts are covered by tests only, not seen with a real login.

## Admin list without the signed-in admin (2026-12-23, branch `admin-hide-self`, merged in PR #66)
- D112: `list_accounts` and `overview` in `app/storage/admin_queries.py` leave out the caller's own account. The row must stay in `accounts`; deleting it locks the admin out. No migration, no frontend change.
- Verification: backend 494 passed, ruff clean; the 34 frontend admin tests passed. Checked on production after the merge: list, search, overview and log.

## Landing page motion (2026-12-23, branch `landing-motion`, merged in PR #65)
- D111, new dependency `motion` 15 (about 20 kB gzipped on `/`). Shared rhythm in `components/landing/motion.ts`; `rise.tsx` (hero lines), `reveal.tsx` (principles, gallery and closing section), `faq-item.tsx`, a spring in `case-walk.tsx`, photo drift in `hero-slideshow.tsx`.
- The page's markup is always the finished state. Only the hero lines start hidden, and the `landing-rise` class shows them after 3 s if the scripts fail to load. With JavaScript turned off entirely, the header and hero text stay hidden: they wait for the session read (`ForViewer`), as before this change.
- Verification: 368 frontend tests passed. eslint, tsc and `next build` clean. Local production build in Chrome at 1440 and 390 px: walk at 16.7 ms a frame (p95 17.1), no page errors, no horizontal scroll, reduced motion and blocked scripts checked. Not run: E2E and backend tests (landing page only). Not tried: a real phone, Safari, Firefox.

## Admin account box in the sidebar (2026-12-23, branch `admin-sidebar-account`, merged in PR #64)
- The end of the admin sidebar shows initial, name and email; pressing it opens a box above with the same lines and "Đăng xuất" (`components/admin/sidebar-account.tsx`). Avatar and name lines are shared with the header menu (`components/layout/account-identity.tsx`). No settings entry (user's choice).
- Verification: frontend 358 passed, tsc, eslint (components) and `next build` clean. Seen with Playwright and a mocked API at 1100 and 390 px. E2E and backend tests not run (no doctor page flow or backend change).

## Admin sidebar and list order (2026-12-23, branch `admin-sidebar-brand`, merged in PR #63)
- D110: the toggle is inside the sidebar (`components/admin/sidebar-brand.tsx`); closed, the logo turns into it on hover or keyboard focus. Admin pages have no app header: logo and signed-in account are in the sidebar; phones keep a toggle beside the page heading. Accounts are listed by latest sign-in, never signed in last by name.
- Verification: backend 493 passed, ruff clean; frontend 357 of 358 passed in the full run, the one timeout (`workspace.test.tsx`) passed when rerun alone (10/10); eslint, tsc, `next build` and 4 E2E scenarios passed. Seen with Playwright and login disabled at 1270 and 390 px. Not tried with a real Auth0 login.

## Admin notices as toasts (2026-12-23, branch `admin-toast`, merged in PR #62)
- The results of actions on the accounts page are shadcn/ui toasts at the bottom centre (`components/ui/toast.tsx`, `components/admin/notify.ts`). Success closes after 4 s; warnings and errors stay until closed; one notice at a time. This also settles the two deferred review notes about notices (an unsent email looked like success; an old error stayed beside a later success).
- Verification: frontend 352 passed, eslint, tsc and `next build` clean. Seen in Chrome with login disabled at 1536 and 390 px. No new package.

## Admins do not work with sessions (2026-12-23, branch `admin-no-sessions`, merged in PR #61)
- D109: an account with `manage:accounts` gets 403 `admin_no_sessions` on session routes (`require_doctor` in `app/api/deps.py`); `frontend/proxy.ts` sends it from `/sessions` to `/admin` (`lib/auth/role.ts`), and the header offers it no session links.
- Verification: backend 492 passed, ruff clean; frontend 349 passed, eslint, tsc and `next build` clean; 4 E2E scenarios passed. Not tried with a real Auth0 login.
- Admin work and exams need two accounts. No new settings or migration.

## Admin dashboard (2026-12-23, branch `admin-dashboard`, merged in PR #60)
- `/admin` manages doctor accounts, shows usage numbers and an action log (D108). Backend: `app/auth/gate.py` (who may come in), `app/auth/directory.py` (Auth0), `app/services/accounts.py`, `app/api/routes/admin.py`. Frontend: `components/admin/`.
- **Do not merge before the import.** The app now refuses every Auth0 user who is not in `accounts`. Follow `docs/AUTH0_SETUP.md` section 8: Auth0 settings, Render values, migration `0007_accounts`, `python -m scripts.import_auth0_users`, then merge.
- Verification: backend 489 passed (after the fixes from an independent review of the branch), ruff clean; frontend 343 passed, eslint and tsc clean, `next build` succeeded; the 4 existing E2E scenarios passed. Admin pages checked in Chrome with login disabled at 390, 1024 and 1440 px: no horizontal page scroll, focus visible. The three pages are entries of a shadcn/ui sidebar with sign-out at its end; both tables share one style (`components/admin/admin-table.tsx`): 40 px rows, 15 a page.
- Not checked: anything against the real Auth0 (creating a user, the password email, the `permissions` claim), the "Quản trị" menu entry with a real login, production.
- With login disabled there is no account menu; open `/admin` by its address.
- Next: ADMIN-QA with the user (plan task 10).

## S6-UI2 landing page (2026-12-22, branch `landing-page`)
- `/` is now a public landing page (D103, D104) instead of a redirect to `/sessions`. Code in `frontend/components/landing/`, pictures in `frontend/public/landing/`; the app header is hidden there (`components/layout/app-chrome.tsx`).
- `lib/auth/guard.ts` lets logged-out visitors open `/`; every other page and API rule is unchanged.
- Verification: vitest 301 passed, eslint clean, `next build` succeeded. Checked in Chrome against the production build with a dummy Auth0 configuration and a generated session cookie: signed out and signed in at 1536 and 390 px, signed out also at 1440 and 820 px; no console errors, no horizontal scroll, photo rotation, gallery arrows and mouse drag. The four-step walk was compared with mockup B side by side at six scroll positions (1536 px) and at 390 px.
- The header logo now leads to `/`; a "Lịch sử phiên" link in the header leads back to the history page (D105).
- The landing header is fixed and floats after 24 px of scroll (`components/landing/floating-header.tsx`, D106); it covers the top 68 px, so pinned sections need room for it.
- The principles section is a sample report sheet over the coat photo (D107, `components/landing/principles.tsx`), about 990 px tall at 1536 px. Checked on the dev server at 390, 820, 1100, 1536 and 1920 px; vitest 303 passed, eslint and tsc clean; `next build` succeeded.
- Pictures shown with `object-cover` need a `sizes` that follows the frame's height when the picture is wider than the frame; the blurry coat photo came from that and from a small source file.
- On Windows run vitest from `C:\...` with a capital drive letter; from `c:\...` every file fails with "failed to find the current suite".
- Not checked: a real Auth0 login and logout, production, touch swiping on a real phone. The Playwright E2E was not run for this change.
- Next: merge the PR, then check login, logout and `/` on production. S6-INFRA1 real-microphone check is still open.

## S6-AI1 evaluation (2026-12-22, branch `s6-ai1-eval`)
- `scripts.eval` now reads `.mp3` (full-03 was skipped silently before) and the report states model ids, prompt version, denominators and p95. Run it with `ASR_PROVIDER=groq LLM_PROVIDER=openrouter`; `backend/.env` leaves both at `mock`.
- Result (`docs/eval/2026-12-22-s6.md`, Whisper large-v3 + `openai/gpt-5.4-mini`, `extract_v2`): precision 53/55, recall 53/56, WER 0.255, 0 guardrail rejects.
- **Known limitations:** full-02 `lvef` comes out 18 instead of 28 with only `earlier_value_differs` ("FS 18%" heard as "EF 18%", same as the demo rehearsal); "M-mode" heard as "M1" can drop M-mode; free-text fields keep transcription errors.
- OpenRouter calls failed transiently (429, 402) during the runs; the script has no retry and stops at the first failure.
- Decided by the user: D71 keeps `openai/gpt-5.4-mini`; the wrong `lvef` is an accepted MVP limitation (D102).
- Next: S6-INFRA1 real-microphone check on production.

## S6-INFRA1 docs (2026-12-22, branch `s6-infra1-docs`, stacked on `s6-qa1-e2e`)
- README, `.env.example`, `backend/AGENTS.md`, `frontend/AGENTS.md` brought up to date. The README's Docker run command now sets `AUTH_PROVIDER=disabled` (without it the app refuses to start; from reading the code, image not run).
- Demo rehearsal on production (2026-12-22): the committed `full-01` recordings and one `full-02` clip were played into the app in Chrome instead of the microphone; one test session, deleted afterwards.
  - Passed: the 10 section III values and heart rate matched `full-01`; a manual LVIDd edit followed by dictation raised a conflict that blocked finalize; DOCX values matched the screen; a dictation after export showed "Đã sửa sau khi xuất" and the first export got "Bản cũ".
  - Wrong value: "EF 32%, à nhầm, EF 28%. FS 18%" was transcribed as "EF 32% EF 28% EF 18%", so LVEF became 18 (flagged "Lượt trước có giá trị khác"); corrected by hand.
  - Missed: M-mode (heard "M1") and "Màng ngoài tim không tràn dịch". Transcription errors in free-text findings and conclusions reach the DOCX unless the doctor edits them.
  - The history page showed a server error while the free Render backend was waking (502): open the app a few minutes before a demo.
  - Not checked: a real microphone and its permission prompt; PASP staying "Chưa ghi nhận".
- To check in the Render dashboard: GitHub's deployment records for the backend still say `s0-foundation` at `c22c4ae`; confirm the service deploys `main`.

## S6-QA1 E2E (2026-12-22, branch `s6-qa1-e2e`)
- `npm run e2e` in `frontend/`: Next dev server, the real backend with mock providers (`backend/tests/e2e/server.py`), local PostgreSQL, Chrome with a fake microphone. New dev dependency `@playwright/test` (user approved).
- Result: 4 passed locally. With the finalize dialog's blockers removed on purpose, 3 of them failed.
- The run empties `TEST_DATABASE_URL`; the server refuses a database that is not local or has no "test" in its name.
- Not covered: real providers, S3, Auth0, a real microphone, production. Not part of CI (user decision).
- Next: S6-AI1 (needs the full-03 recording), then S6-INFRA1.

## S6-UI1 done (production, 2026-12-22, after PR #51)
Vercel reported the deploy of `6133af9` as successful. Checked on the live site with test accounts.
- **Passed:** account menu for an account without a name (header shows the part before "@", box shows the email once) and with a name (name beside the avatar; name and full email in the box); sign-out from the menu; 390 px width (avatar only, no horizontal scroll); 404 page; missing session ("Không tìm thấy phiên." with "Về lịch sử phiên", no retry).
- **Not checked on production:** a very long name (checked locally), the crash page, the Space fix, the loading skeletons, the header on the exam screen, a real microphone.
- **Open:** "Cài đặt tài khoản" is a placeholder and does nothing.
- **Next:** S6-QA1 (Playwright E2E; the new dependency needs approval). S6-AI1 waits for the full-03 recording (P07).

## Account menu (2026-12-22, branch `s6-ui1-states`)
- `components/layout/account-menu.tsx` restyled after the Auth0 menu (D101). `main` (with PR #50) is merged into the branch.
- Checked locally with a temporary preview page (long name, email as name, 390 px); not checked on production.
- PR #49 is merged with the skeleton commit only; the later commits on this branch need a new pull request.

## S6-UI1 loading states (2026-12-22, branch `s6-ui1-states`)
- The exam screen skeleton (`components/session/workspace-skeleton.tsx`) has the loaded screen's frame: patient bar, recorder column, report column. The route fallback and the data loading use the same one. The history skeleton is the table with its real headings.
- No paper-form report (D100).
- Verification: vitest 265 passed, eslint clean, `next build` succeeded. Checked on screen locally with a backend that never answers, at full width and in a 1024 px iframe (exam screen).
- Error states: Vietnamese 404 (`app/not-found.tsx`) and crash (`app/error.tsx`) pages; a missing session offers "Về lịch sử phiên" instead of a useless "Thử lại".
- Keyboard: Space no longer starts a recording while a dialog, menu or option list is open (an open select was found doing so on screen).
- Review checklist (local dev, mock backend): 1024/1280/1440 px no horizontal scroll (exam screen, missing session, 404); 75 controls on the exam screen all change style on keyboard focus; 404, crash and missing-session screens seen; Space checked in the finalize dialog, an open select and on the page. Test suite 270 passed, eslint clean.
- Not checked: production, a real microphone, the dialogs and history page in the focus sweep.

## S6-UI1 visual refresh (2026-12-22, branch `s6-ui1-visual-refresh`, pull request to `main`)
- App font is Be Vietnam Pro (D92, chosen during user review).
- The server status badge shows only while checking or on failure (D93).
- The header no longer shows "Dữ liệu giả lập" (D94).
- New session form: "Hủy/Quay lại" beside "Tạo phiên", both filling the card width; each field error clears once corrected.
- Pinned patient bar on the session page (D95).
- Left panel: white, light grey cards, compact recorder, one scroll bar (D96).
- Report rows: soft blue highlight only after a jump from the finalize dialog (D97).
- Finalize dialog restyled (D98).
- Recording cards tightened so more fit on screen.
- Recorder is a soft blue area with a title (D99).
- Shared primary button, new logo and tab icon, compact recordings list, restyled history page (D91). Frontend only.
- Verification (at a53b4ba): vitest 262 passed, eslint clean, `next build` succeeded. Screens checked with a mocked API while being built.
- Not checked: the login page on screen (it redirects when login is disabled), a real microphone, real login, and production.
- Review: one whole-branch review of the first refresh (up to 7a3f1c0), findings fixed. The later changes made during the user's review had tests and screenshots but no independent review.
- Fixed during user review (981e2bf, bug also on `main`): a second session could not be created because the preserved new-session form stayed disabled. 251 tests and lint pass; checked in the browser with a mocked API.
- Merged to `main` as PR #47 (`ced3161`); live check below.
- Next: loading/empty/error state polish. Open: the paper-form report decision, keyboard access, the manual review checklist.

## S6-UI1 live check (production, 2026-12-22, after PR #47)
Vercel reported the deploy of `ced3161` as successful. A new test account; synthetic session QA-S6-001, deleted at the end; clips full-01 01–03.
- **Passed:** login page; history empty and "no search result" states; new-session required-field errors and "Hủy/Quay lại"; session creation; three uploads (201, transcribed); "Báo cáo chưa cập nhật lượt nói mới nhất" then extraction with "Thử lại"; pinned patient bar; "Nghe lượt #2" opens the card, highlights "LVIDD 52mm" and starts the player; finalize dialog (4 warnings, 12 blank items, acknowledgement required) and the jump to PASP with its highlight; finalize (status "Đã xuất") and the DOCX `phieu-sieu-am-tim_QA-S6-001_20261222_v2.docx` with the session code and dictated values; delete (history empty, API 404 `session_not_found`).
- **Layout at 1024 px** (new-session and session pages, in a 1024 px iframe): no horizontal scroll; the session page stacks into one column and the patient bar wraps to two rows.
- **Keyboard:** only checked that Tab reaches "Phiên mới" with a visible focus ring.
- **Observed, by design:** values still marked "Cần xác nhận" (heart rate 78, Ao 30) are written to the DOCX without any mark, because warnings do not block finalize.
- **Not covered:** real microphone; uploads went through the API from the signed-in page, not the record button; "Nghe lượt" at 1024 px; S3 object removal after the delete.

## S5-QA1 result (production, 2026-12-22)
Account `doctor-test-1`, session QA-S5-001 (synthetic, deleted at the end), clips full-01 01–03. Plan: `docs/plans/S5-QA1-reopen-reexport-delete.md`.
- **Prepare:** the session was created in the UI; the three clips were uploaded from the signed-in page (Chrome cannot grant the microphone); extraction ran from "Thử lại" (report v2: LVIDd 52, LVIDs 38, FS 27, LA 41, RV 24 recorded, Ao 30 "cần xác nhận"). Finalize showed 4 non-blocking warnings and 12 blank items; with the acknowledgement ticked it created export v2 (`phieu-sieu-am-tim_QA-S5-001_20261222_v2.docx`) and the browser saved it.
- **Reopen:** search "QA-S5" in the history gave one row ("Đã xuất", 3 recordings); opening it showed the same values and status, and the audio of utterance 2 played through the S3 redirect (readyState 4, 12.8 s).
- **Edit after export:** LA 41 → 43 by hand (source "Nhập tay", "Đã lưu"). The header and the history showed "Đã sửa sau khi xuất" and it survived a reload (report v3).
- **Finalize again:** status back to "Đã xuất"; the exports menu lists v3 and v2 (v2 labelled "Bản cũ"). Downloading from the menu gave v3 (LA 43, no 41) and v2 (LA 41, no 43), both valid zips with the patient name.
- **Delete:** the owner deleted the session in the UI. Afterwards the history was empty, search "QA-S5" found nothing, and the session address answered 404 `session_not_found`.
- **S3 object removal (checked by the owner in the S3 console, 2026-12-22):** the bucket `ai-ultrasound-audio-minh-2026` is private, so an unsigned request is refused whether or not the object exists, and the browser tool hides signatures. Five read-only `aws s3api head-object` calls (3 audio, 2 DOCX) were approved by the owner but stopped at "Unable to locate credentials" (exit 253): the AWS CLI on this machine has no credentials. The owner then listed the `sessions/` prefix in the console: no folder `8ccb0913-...` was left (11 other session folders remained, including the kept QA-S4-001 folder). So the audio and both exports were removed from S3 together with the rows.
- **Findings, no code change:**
  - The first upload of an m4a from a script was refused with 415 `unsupported_audio`, because the browser labels the file `application/octet-stream`; with the type `audio/mp4` it was accepted. The real recorder sends the correct type.
  - The first requests of the session got 502 while Render was starting up; the dashboard showed the service live a few minutes later.
  - Chrome saves only the first automatic download of a site; later downloads need the owner's permission in the browser.
- **Not covered:** real microphone recording; a delete that fails at S3 (502 `delete_storage_failed`) and stale-version edits (409), which have backend tests.

## D90 per-doctor history (2026-12-21, branch `d90-per-doctor-history`)
- [Design](docs/superpowers/specs/2026-12-21-per-doctor-history-design.md), [plan](docs/plans/D90-per-doctor-history.md). D90 CONFIRMED; D88 item 2 superseded.
- Backend only: `sessions.owner_sub` (migration `0006_session_owner`, index on owner and date); `current_owner` reads the token `sub` (`local|dev` when auth is disabled; a token without `sub` is 401); `owner_sub` is keyword-only through `get_session_row`, `load_detail`, `lock_report` and the services; every session route answers 404 `session_not_found` for another doctor's session (audio playback now checks the session too). `scripts/assign_session_owner.py` gives unowned sessions to one doctor.
- Tests: backend `pytest -q` 395 passed (24 real-provider deselected, local test PostgreSQL), ruff check and format clean, OpenAPI document unchanged (no frontend change). Migration up/down/up on the test database passed.
- D90-QA local (2026-12-21, PASS): backend `AUTH_PROVIDER=auth0` on the local database (migrated to 0006), frontend with the Auth0 values, the owner signed in as two Auth0 test users. Doctor 1 created D90-A and saw only it (the older local sessions are hidden, no owner). Doctor 2: empty history, search "D90-A" 0 results, `GET` and `DELETE` of D90-A answered 404 `session_not_found` (the session survived), the page address of D90-A showed "Không tìm thấy phiên.", created D90-B and saw only it. Doctor 1 again: only D90-A, D90-B is 404, D90-A opened (200) and was deleted (204). D90-B stays in the local database (synthetic).
- **D90-QA, production (2026-12-22, PASS):** PR #44 merged. Before the merge `alembic upgrade head` on Neon moved it from `0005_history` to `0006_session_owner`. After the Render deploy, `python -m scripts.assign_session_owner` printed `Assigned 13 session(s).` (the owner's Auth0 user_id is not recorded). On `https://ai-ultrasound-frontend.vercel.app`: signed in as `doctor-test-1`, the history was empty; signed in as the owner's account, the history showed all 13 sessions and session QA-S4-001 opened (API 200, report and 9 utterances, page shown in full); signed in again as `doctor-test-1`, the history was empty, search "QA-S4" found nothing, and that session answered 404 `session_not_found` through the API and "Không tìm thấy phiên." on the page. No production session was edited or deleted during the check.
- Known limits: a blocked doctor keeps access until their session ends (at most 12 hours); between the deploy and the assign command old sessions are hidden from everyone; no admin view, sharing or access audit log.

## Auth0 login (2026-12-21, branch `auth0`, merged in PR #42)
- [Plan](docs/plans/AUTH0-login.md): D88 (CONFIRMED), D89 (ASSUMED); D17 is superseded. Backend (tasks 1-3): `app/auth/`, a token required on every router except health, `AUTH_PROVIDER` fails closed.
- Frontend (tasks 4-7): `@auth0/nextjs-auth0` ^4 (`lib/auth/auth0.ts`, 12 h absolute session, no access-token endpoint); same-origin proxy `app/api/[...path]/route.ts` (adds the bearer token, `redirect: "manual"`, drops cookies and `Set-Cookie`, unsafe paths refused by `lib/auth/backend.ts`); `proxy.ts` + `lib/auth/guard.ts` (logged-out pages and API address-bar visits go to `/login`, `fetch` gets 401 JSON); `/login` page; header shows "Đăng nhập" or "Đăng xuất"; the client turns a 401 into a redirect to `/auth/login?returnTo=<path>`. `getApiBaseUrl()` is now empty (relative URLs); `NEXT_PUBLIC_API_BASE_URL` is retired in favour of server-only `BACKEND_API_URL`.
- Ruling: the plan's `export const runtime = "nodejs"` is rejected by Next with `cacheComponents`; Node.js is already the default, so only `maxDuration = 300` remains.
- Tests (after the rebase): backend `pytest -q` 375 passed (24 real-provider deselected, local test PostgreSQL), ruff clean; frontend `npx vitest run --configLoader runner` 234 passed (30 files); eslint, `tsc --noEmit` clean; `next build` passes (it prints Auth0 "Missing" warnings when the AUTH0_* values are not set). Vitest sometimes fails every file with "failed to find the current suite" on the first run after new files are added; running it again passes.
- Manual check, local with `AUTH_PROVIDER=disabled` and mock providers (curl through `localhost:3000/api`): health, create session, multipart upload, audio playback (200, `audio/webm`, 3000 bytes), list, extract, delete (204) and a `..%2f` path (404) all worked. It found a bug (the proxy called the Auth0 SDK even when login is disabled and returned 500), now fixed and covered by `tests/proxy.test.ts`. Not yet checked: finalize and DOCX download through the proxy (covered by unit tests only), and everything that needs a real Auth0 login.
- Manual check with a real Auth0 login, local (2026-12-21, plan task 8 step 2, DONE): logged-out `/sessions` goes to `/login`; the button reaches Auth0 and sign-in lands on `/sessions` with "Đăng xuất"; creating a session works (`POST /api/sessions` 201 through the proxy, backend accepted the token); `/auth/logout` returns to `/login`; logged out, an address-bar visit to `/api/sessions` lands on `/login` and a `fetch` gets 401 JSON. Auth0 needed one extra dashboard step: the application must be authorized for the API (APIs > AI Ultrasound API > Application Access > User-Delegated Access > Grant Access), otherwise Auth0 answers "not authorized to access resource server" at `/auth/callback`; `docs/AUTH0_SETUP.md` now says so.
- **AUTH0-QA, production (2026-12-21, PR #42 merged, DONE, PASS):** `https://ai-ultrasound-frontend.vercel.app`, session QA-AUTH0-001 (synthetic, deleted afterwards). Logged out: `/sessions` goes to `/login`, `fetch /api/sessions` is 401 JSON, `/api/health` is 200. After the owner signed in: the session list loaded (backend accepted the token), session created, three full-01 clips uploaded through the proxy (3 x 201, Groq ASR done), extraction from "Thử lại" filled LVIDd 52, LVIDs 38, EF 52, FS 27, LA 41, RV 24 (Ao 30 marked "cần xác nhận"), audio played through `/api/.../audio` and the S3 redirect (readyState 4, 8.8 s), finalize gave status "Đã xuất" and export v2, the DOCX downloaded (39,606 bytes, valid zip, contains the patient name, code and values), the session was deleted from the history UI (search returns none), and sign-out returned to `/login` where `/api/sessions` is 401 again.
  - Not covered: real microphone recording (Chrome automation cannot grant the microphone, so the clips were uploaded from the signed-in page, as S4-QA1 did with curl). The 12 blank items in the finalize dialog came from using only three clips; the acknowledgement was ticked.
  - Open limits (unchanged): the history is shared by every signed-in account (D88); a removed Auth0 user keeps access until the 12 h session ends; Vercel preview URLs cannot log in. Next idea: per-doctor history (one `owner_sub` column checked in every session route), needs a new decision before any work.
- **Not deployable in pieces:** one PR. Before merging set every value in `docs/AUTH0_SETUP.md` on Vercel and Render, and remove `NEXT_PUBLIC_API_BASE_URL` from Vercel. Vercel preview URLs cannot log in.

## S5-UI1 paged history (2026-12-21, branch `s5-ui1-history-page`)

- D87 approved as ASSUMED. The history page is home and uses a single-snapshot paged API ordered by creation time and ID. Search resets the page, ignores late responses, and keeps the query after deletion. The dialog stays open on retryable errors and guards duplicate confirmation. The upload queue stops on 4xx and shows the server's message.
- The session list response changes from an array to a page object. Roll out the updated Render API before promoting the Vercel frontend. This slice has no migration. The app request logger omits search parameters and replaces Uvicorn's access log.
- Backend `pytest -q --tb=short` passed 333 tests with disposable PostgreSQL; 24 real tests deselected. Ruff passed. Frontend `npm test -- --configLoader runner` passed 168 tests; lint, type checks and production build passed. OpenAPI and TypeScript schemas were regenerated.
- Local headless Chrome smoke with 21 synthetic sessions, mock providers, PostgreSQL and local storage passed at 1280 and 390 px. It exercised home, search, page controls, a single 429 on the third recording, cancel/delete, and returning from the emptied last page. The smoke called finalize and edit through the local API and verified their resulting status in the browser. Production reopen, re-export and S3 deletion remain S5-QA1.

## S5-BE1 history list, delete and daily cap (2026-12-21, branch `s5-be1-history-api`)
- [Plan](docs/plans/S5-BE1-history-api.md) approved with D86 (ASSUMED). Migration `0005_history`: `sessions.search_key` (backfilled in Python) and `usage_counters`. `GET /api/sessions?q=&limit=` now returns `status`, `utterance_count` and `updated_at`, and searches name or code ignoring case and accents. `DELETE /api/sessions/{id}` deletes the audio and export objects, then the rows (502 `delete_storage_failed` removes nothing). Uploads are refused with 429 `daily_cap_reached` once `DAILY_UTTERANCE_CAP` (default 200, per Vietnam day, whole deployment) is reached, before any provider call. `frontend/openapi.json` and `schema.d.ts` regenerated; no frontend code yet (S5-UI1).
- Tests: backend `pytest -q` 331 passed (24 real-provider deselected) with local PostgreSQL; ruff clean. Frontend `vitest` 149, `eslint`, `tsc`, `next build` clean.
- **Deploy order (user):** run `alembic upgrade head` against Neon (`0004_exports -> 0005_history`: a new column with a default and a new table, so the running code is unaffected), then merge and let Render deploy. `DAILY_UTTERANCE_CAP` needs no Render setting (default 200).
- Known limits: an upload that stores its audio while its session is deleted can leave one orphan object (no prefix listing in `AudioStore`); the cap is global (D17: no authentication); S5-UI1 must handle 429 (the upload queue should treat `daily_cap_reached` as non-retryable and show its message) and add the history page.

## App header and page frame (2026-12-21, branch `ui/page-shell`)
- D85 (ASSUMED): `components/layout/page-container.tsx` is shared by the header, the home page, `/sessions/new` and the session workspace. Before this change the header used 1024 px and the workspace 1280 px, so their left edges differed by about 130 px. The header now has a brand mark and title linking home, a "Dữ liệu giả lập" badge (restoring the S0-UI1 synthetic-data marker) and "Phiên mới". The header is sticky: `--app-header-h` (3.5rem, in `globals.css`) offsets the report tab bar, the recorder panel and the scroll margin of section and field anchors. `NewSessionLink` reads `usePathname()` inside `<Suspense>`, as Next requires for prerendering.
- Tests: `vitest` 148 passed, plus eslint, `tsc` and `next build`. Checked in Chrome at 1536, 1024, 640 and 380 px: edges line up, and the title, badge and button fit.
- Left for S5-UI1: the home page still repeats the title and the "Phiên mới" button until it becomes the history page.

## S4-QA1 result (production, 2026-12-21)
Session QA-S4-001 (synthetic). Section I was entered in the UI. The nine full-01 clips were uploaded by curl, because Chrome cannot grant the microphone. Extraction then ran from "Thử lại" in the UI.
- **Extraction:** all 22 expected full-01 fields were filled with the expected values; `method` was filled by default. HR and Ao were marked `uncertain` (`binding_unverified`).
- **Finalize:** the dialog showed 4 non-blocking warnings (HR and Ao, each "Chưa chắc thuộc chỉ số này" and "Cần xác nhận"). No field was blank, so no acknowledgement was needed. Confirming set the status to "Đã xuất" and showed the exports menu.
- **Export:** v2, `phieu-sieu-am-tim_QA-S4-001_20261221_v2.docx`. `GET /exports/{id}` returned 307 to S3, then 200 with `Content-Disposition: attachment` and that filename.
- **Word comparison:** the export and `docs/templates/ultrasound_report_template.docx` were both exported to PDF with Word (2 pages each). The layout is identical apart from filled values: title, header table, section headings and order, all tables and their column widths, checkbox labels, units, footer, and the page 2 note.
  - The filled values ticked the right boxes (☒) and replaced the dots.
  - Facility, report ID, the Section III note column and the signature names keep their dots (D82).
  - Text reflows only where values are longer or shorter: the address wraps to two lines, and the Section IV rows shrink, so the whole signature table now fits on page 1.
  - **Structural check of the DOCX files:** every part other than `word/document.xml` (styles, fonts, numbering, theme, footer, settings) is byte-identical to the template. `document.xml` is identical once text runs are ignored: the same 7 tables, 30 rows and 106 paragraphs, with the same page size, margins, grids, cell widths, fonts, sizes, colours and shading. Only the text and the `xml:space="preserve"` attribute on text runs differ.
  - **PASS.**
- **Finding, not fixed:** the template puts the pericardium detail after "☐ Có:". When "Không ghi nhận bất thường" is ticked and a detail was dictated, the line reads "☐ Có: không tràn dịch", as if the detail belonged to the unticked option. This needs a decision on where to print the detail.
- **Observed, not S4 bugs:**
  - ASR misspellings were carried into the report and the DOCX: "dối loạn" (rối loạn), "Hở văn 2 là" (van 2 lá), "sơ âm" (siêu âm), "chàn dịch" (tràn dịch). A doctor would correct these before finalizing.
  - The AV velocity prints "1.4" with a decimal point, as D82 specifies; Vietnamese writing uses "1,4".
  - Clips uploaded outside the UI need "Thử lại" before the report reflects them.

## S4-UI1 finalize dialog and exports menu (2026-12-21, branch `s4-finalize-ui`)

- [Plan](docs/plans/S4-UI1-finalize-dialog.md) approved with D84 (ASSUMED). The session header shows the status badge, the "Các bản đã xuất" menu and "Hoàn tất & tải DOCX". The dialog lists blockers, non-blocking warnings and blank fields by section (each a link to the field), requires the blank acknowledgement, calls `POST /finalize` and starts the download. shadcn `dialog` and `dropdown-menu` were added with the CLI (unedited).
- `useDictationFlow` exposes `blockers` (conflicts, stale, processing, failed, saving; replaces `blocked`), `exports` and `finalize()`; a 409 refreshes the session.
- Final review (Opus): 0 Critical; fixed the dialog dropping the D64 "newer value rejected" warning, unsaved/failed drafts shown as "Đang lưu thay đổi" (now "Còn n thay đổi chưa lưu" with links), and the blank acknowledgement surviving a 409.
- Tests: frontend `vitest` 144 passed, `eslint`, `next typegen && tsc`, `next build` clean. Manual Chrome check on a local backend (mock providers, local storage) passed: first finalize -> "Đã xuất"; EF edit -> "Đã sửa sau khi xuất", v2 "Bản cũ"; second finalize -> v3 + v2 "Bản cũ".
- Known limits: the client blocker list is guidance only; the server re-checks. Next: S4-QA1 (finalize on production, check the DOCX layout in Word).

## S4-BE2 finalize and exports (2026-12-21, branch `s4-finalize-exports`)

- [Plan](docs/plans/S4-BE2-finalize-exports.md) approved with D83 (ASSUMED). Migration `0004_exports`; `POST /api/sessions/{id}/finalize` checks SPEC §6 in order inside one transaction, stores the snapshot, renders and uploads the DOCX, then sets `exported_version`. A render or upload failure leaves no row. A repeat finalize of an exported version returns the same export.
- `GET /api/sessions/{id}/exports/{eid}` redirects to a presigned S3 URL (local: streams the file). `GET /api/sessions/{id}` now returns `exports` (newest first) and `report.exported_version`, so the UI derives Nháp / Đã xuất / Đã sửa sau khi xuất. `frontend/openapi.json` and `schema.d.ts` regenerated; no frontend code yet (S4-UI1).
- Tests: backend `pytest -q` 303 passed (24 real-provider deselected) with local PostgreSQL; ruff clean. Frontend `tsc`, `eslint`, `vitest` 111 passed.
- Known limits: an S3 object stays orphaned if the commit fails after upload; the report row stays locked during render and upload (S3 client: 5 s connect, 15 s read, 2 attempts); deleting export objects with a session is S5-BE1. **Deploy order (user):** run `alembic upgrade head` against Neon before merging (`0003_utterance_extraction -> 0004_exports`, a new table only, so the running code is unaffected), then merge and let Render deploy. Next: S4-UI1, then S4-QA1 on production.

## S4-BE1 DOCX template and renderer (2026-12-21, branch `s4-docx-template-renderer`)

- The S4 branch starts at S3 commit `452e8b3`. The [plan](docs/plans/S4-BE1-docx-template-renderer.md) was committed before implementation. Its rendering defaults are D82 (ASSUMED), since D79 already governs units.
- `python -m scripts.build_template` derives `backend/templates/cardiac_report.docx` from the untouched reference. `render_docx` returns a DOCX from a report snapshot and preserves all other package parts. The Dockerfile copies the template into the image.
- `python -m pytest -q -x --tb=short` passed 272 tests with a short workspace temp path, a disposable local PostgreSQL cluster, and mock providers. All 36 DOCX golden tests passed and 24 real-provider tests were deselected. `ruff check .` and `ruff format --check .` passed. The original SHA-256 is unchanged.
- The Docker build could not reach the local Docker daemon. Visual comparison in Word belongs to S4-QA1. A Section III note stored by S3 prints in the note/reference column; without one the column keeps its dots (D82, changed in review 2026-12-21). Next is S4-BE2 for finalize, snapshots and downloads.

## Latest update — 2026-12-21 (CI added, branch `ci-github-actions`)
- `.github/workflows/backend.yml` and `frontend.yml` (no Dependabot, user decision). Not verified locally: the first real run is the PR itself. Branch rules (required checks) are a GitHub setting for the user; see TESTING §2.

## Latest update — 2026-12-21 (S2b closed; next S3 doctor corrections)
- S2 and S2b are closed on main: full form (D72–D75), unit handling (D79), default LLM `openai/gpt-5.4-mini` (D80), conclusions and "không đánh giá" prompt rules (D81), eval script and first report, audio fixtures for full-01/02. S2-QA1 (live dictation of FULL-01..03 on production) was done by the user. P07 is not complete: full-03 audio is still to be recorded, then rerun `scripts.eval`.
- Accepted open items (user decision 2026-12-21, handled later): Whisper hears "FS" as "EF" so EF is overwritten and FS is empty; the LLM sometimes fills `method` although the doctor did not say it (value equals the default, source becomes dictation). Other deferred minors are listed below in the S2b entry.
- Next: S3 doctor corrections (S3-BE1, S3-BE2, S3-UI1, S3-UI2). Branch `s3-doctor-corrections` (worktree `.worktrees/s3-doctor-corrections`, PR #21 open, not merged) has the pinned I–VI header and current-section highlight plus its own decisions D76–D78; it is behind main. Before continuing it: merge main into it (expect a DECISIONS.md conflict: main added D79–D81 after D75), run backend and frontend suites on the result, then write the S3 plan for approval. The next free decision id on main is D82.

## S3 doctor corrections (2026-12-20, local branch `s3-doctor-corrections`)

- Review of S3 against the plan (2026-12-21; the user approved the plan): code matches the plan, no Critical finding. Fixed: `PATCH /report` had no size limits (a 2 MB note and 20,000 conclusions were accepted); now 2000 characters per text, detail and list item, 100 list items, with tests and matching `maxLength` in the editor. Not fixed, minor: a default `method` value is labelled "Giá trị nhập tay" in the conflict box; an upload stuck in `pending` after a server crash cannot be retried (409); out-of-range numbers (EF -5, 1e300) are saved with only the `range` warning, to be decided for S4 finalize. S3-QA1 on production: done 2026-12-21 (session QA-S3-001, scenarios A-E passed; see below).

- The report header now keeps the I–VI navigation in view while scrolling and highlights the current section. Anchor jumps account for the header height when the links wrap. Frontend verification passed with 110 tests, lint, build and browser checks at 390, 1024 and 1280 px.
- Integrated S2b through `2a15e0d`. [S3 implementation](docs/plans/S3-doctor-corrections.md) covers all four development tasks. D24 and D76–D78 govern exclusion, protected blanks, inline review and one-tab editing.
- `PATCH /report` saves versioned manual changes. Each protected field keeps reviewed quotes separately from dictated evidence. New rejected values remain visible. Inclusion changes rebuild the report from stored results. ASR retry reads the original stored audio and uses an expiring attempt ID.
- Editable form, queued saves, draft recovery, inline conflicts, transcript playback, exclusion, restoration and retry are connected in the workspace. No new dependency or migration. Deploy the S3 backend before enabling editor writes. The old reader expects null conflicts.
- [Offline verification](docs/TESTING.md) passed with 199 backend tests and 109 frontend tests, lint, formatting, build and Chrome/Edge flows. No live providers or production writes. Next is S3-QA1 after S2-QA1 and deployment. S2b prompt questions below remain separate.

## Latest update — 2026-12-20 (not_assessed removed from the LLM contract; PR #22 merged)
- Cause of the production bug (session `d2fca357-…`, utterance 5 "…không có bất cứ một cái chỉ số nào hết cả"): the S2b prompt/schema let the LLM return `not_assessed`. It used it for 8–9 measurement fields on that sentence (4 of 4 probes); guardrails accepted it (quote was the whole sentence) and the latest statement replaced LVIDd 46.5.
- User decision (option A): dictation never produces `not_assessed`. Removed from the prompt (an utterance with no values returns an empty list), output schema, `Candidate` and guardrails; the status stays in the report model and UI for the doctor's manual choice (S3) and the export (D54). D41 marked superseded; SPEC §5.2–5.4 and GLOSSARY updated. Stored results with `status: not_assessed` (only the QA-S2B-001 session) are dropped on load.
- Real check: sentence of utterance 5 → empty list 4/4; "Màng ngoài tim không đánh giá." → empty 4/4 (field stays unrecorded; FULL-02 no longer expects `pericardium_other`); "Chỉ số Ế là 55%." → EF 55 (uncertain, D73) 4/4. 3 runs × FULL-01..03 passed, missing=[] wrong={}. Backend 178 passed.
- Needs merge and deploy; the S2b-fixture branch `s2-fixture-texts` has its own `full-02/expected.json` edit.

## Latest update — 2026-12-20 (S2b production API check)
- PR #20 is deployed (production OpenAPI has `SessionDetail.rejected` and the new reject reasons). Synthetic session "Test Synthetic S2b / QA-S2B-001" (id `d2fca357-4b82-49ac-bc8a-d3c69730e681`): the five `fixtures/synthetic/s1/` clips uploaded in order with `/extract` after each; all `applied`, 0 rejected, version 2→6, basis 1→5; a repeated extract returned `noop` in 0.5 s. Latency: upload+ASR 2.2–15.6 s (one slow upload), extraction 1.8–3.5 s.
- Results: #1–#3 values as before (48/32/62, 52/36/58, 46.5/30.5/65). #4 "Chỉ số Ế là 55%." now fills EF 55 as `uncertain` + `binding_unverified` (D73, expected). `earlier_value_differs` shows on EF and LVIDs.
- **Bug found:** #5 ("…chỉ có tiếng nói mà không có bất cứ một cái chỉ số nào hết cả", no value) made the LLM return `lvidd` with `not_assessed`. The guardrails accept it (D41 is not enforced since D72), and as the latest statement it replaced the dictated LVIDd (46.5 from #3) with "Không đánh giá". The doctor never said LVIDd was not assessed. Fixed by PR #22 (see above).

## Latest update — 2026-12-20 (S2b full form implemented; branch `s2b-full-form`, not pushed)
- Plan `docs/plans/S2b-full-form.md` (PR #19), executed natively. Decisions: D72 (form mirrors template rows, LLM decides placement, evidence-only guardrails, "Van ba lá / van ĐMP" = `tricuspid_pulmonary_valve`; D32 superseded), D73 (no field name / names listed together → `uncertain` + `binding_unverified`; missing unit → `uncertain` + `unit_missing`; D63 revised), D74 (D40 revised: latest wins + info warning `earlier_value_differs`), D75 ASSUMED (per-type value rules).
- Backend: `config/fields.yaml` has the 23 template rows (number/enum/set/text/list, units, cm→mm conversion, options, PROPOSED ranges); prompt `extract_v2` and strict schema with `options`/`text`/`not_assessed`; guardrails v2; rebuild v2 with `range`, `fs_mismatch` (5 points, PROPOSED), `earlier_value_differs`; `GET /sessions/{id}` returns stored `rejected`. `frontend/lib/session/fields.json` is exported from the registry (`python -m scripts.export_fields`; drift test). New `scripts/eval.py` (S2-AI4).
- Frontend: every field type rendered with template option labels, "(đọc: 4,8 cm)", warning chips; rejected values split into "Cần xem (n)" (with "Nghe lượt #n") and collapsed "Lịch sử"; rejected list survives reload.
- No migration. Old sessions keep their 3-field state and S2a stored results (read as is, not re-extracted); new utterances fill new fields.
- Real-provider check (openai/gpt-4.1-mini, per utterance, 3 runs of FULL-01..03 in `fixtures/synthetic/scripts/S2-full-cases.md`): all numbers and options correct every run; FULL-02 "Ao 33" uncertain as designed, "6,1 cm" → 61 mm. **Open:** the FULL-01 conclusion utterance ("Kết luận: …") filled the structured rows but omitted `conclusions` in 2 of 3 runs (a probe: 2 of 4 calls). Not fixed: the plan requires asking the user before a prompt change. Proposal: add a prompt line for D38 ("text after 'kết luận' goes to conclusions, one candidate per statement"). Also seen: details often hold the whole sentence; "Tăng áp động mạch phổi" is rejected as `pasp`/schema and listed in "Cần xem".
- Final review (fresh opus reviewer): no Critical. Fixed: numeric binding now uses the whole utterance (a short quote cannot hide the name before the number; a nearer name of another field rejects unless names are listed together); `not_assessed` with a value is rejected. Backend 177 passed. Open prompt issue besides conclusions: the prompt asks for at most one candidate per enum field, so "van ba lá hở vừa, van ĐMP bình thường" may be stored as plain "Bình thường" without the uncertain flag. Deferred minors: narrow unit aliases ("nhịp/phút"), verbatim text may cut words, "2D" before a value, `earlier_value_differs` compares status not detail, old sessions show "(đọc: 48)", decimal point instead of comma, "Lịch sử" heading level/aria-controls, no chip explaining enum disagreement.
- Unit normalisation (2026-12-20): prompt now asks the LLM to return `unit` as one of the field's catalogue units even when Whisper spells it differently ("lần trên 1 phút" -> "lần/phút"); `heart_rate` aliases widened. Found on recorded full-01 audio (heart_rate was rejected `unit_mismatch`). Backend 185 passed offline; `-m real` 12 passed (also fixed the stale real test that called int() on text values). Whisper mishearing the field name ("nhập tim") still gives `uncertain` + `binding_unverified`, by design (D73).
- D79 (2026-12-21, ASSUMED): single-unit fields trust the LLM's normalised unit, so "nhịp tim 96 lần 1 phút" is recorded instead of `unit_missing`; cm/mm fields still need the spoken unit. Backend 188 passed; LLM replay on saved Whisper transcripts of recorded full-01/full-02 OK; real extractor tests 7 passed. Open from full-02 audio: "Kết luận" heard as "Cách luận" loses conclusions; "FS 18%" heard as "EF 18%" overwrites EF; tricuspid "hở vừa" sometimes rejected `option_invalid`. Groq whisper-large-v3 free tier: 100 requests/day.
- D80/D81 (2026-12-21, ASSUMED): default LLM is now `openai/gpt-5.4-mini` (config, `render.yaml`; the Render dashboard value must be changed by hand if it was set there). Prompt: conclusions decided from meaning (misheard "Cách luận" now gives all 4 items), and "không đánh giá" fills nothing (5.4-mini had put pericardium = "Có" + "không đánh giá"). Backend 206 passed; `-m real tests/real/test_extractor_real.py` 19 passed with gpt-5.4-mini; replay of the recorded full-01/full-02 Whisper transcripts: tricuspid "hở vừa" now accepted, conclusions complete. Seen in the replay, not fixed: full-02 utterance 1 gave `method = transthoracic` from the LLM although the doctor did not say it (same value as the form default, but the source becomes dictation).
- Eval (2026-12-21): first `scripts.eval` report on recorded audio, `docs/eval/2026-12-21-s2.md` (full-01 and full-02; full-03 not recorded). full-01 22 matched, nothing missing or wrong; full-02 15 matched, missing `fs`/`chambers`, wrong `lvef` (Whisper wrote "EF 18%" for "FS 18%"). WER 0.27/0.28. Eval now paces ASR calls (7 s) because Groq whisper-large-v3 is limited to 10 requests/minute.
- Production check after D79–D81 (2026-12-21, session QA-S2C-003, id `ad2bce87-bc80-4ef0-99fc-1b2887d06387`, synthetic): the five `fixtures/synthetic/s1/` clips uploaded with `curl` to `/api/sessions/{id}/utterances` and `/extract`; all five `applied`, 0 rejected, report version 2→6, repeated `/extract` → `noop`. Report: lvidd 46.5 mm and lvids 30.5 mm recorded (both with `earlier_value_differs`), lvef 55 uncertain (`binding_unverified`, `earlier_value_differs`), method transthoracic (default). Same outcome as QA-S2B-002. Latency per clip (upload + ASR + extract) 5.5–16 s. The deployed model is not visible from the API; the user confirmed `OPENROUTER_MODEL` is `openai/gpt-5.4-mini` on Render. The session stays in the DB until session deletion (S5).
- Audio fixtures: `fixtures/synthetic/full-01/utterances/01..09.m4a` and `full-02/utterances/01..09.m4a` (the user reading the scripts in `fixtures/synthetic/scripts/S2-full-cases.md`; synthetic, no patient data; 3.6 MB). full-03 still to record.
- Prompt changes approved by the user (2026-12-20) and applied to `extract_v2.md`: (1) everything after "kết luận" → one conclusions candidate per statement (D38); (2) enum rows get one candidate per statement. Re-run (3 runs × FULL-01..03): conclusions present 9/9 (FULL-01 three items each run; FULL-02 3–4 items, "Tăng áp động mạch phổi" now a conclusion, no pasp rejection); all numbers and options correct. One miss: FULL-02 run 2, "Màng ngoài tim không đánh giá" came back as not_assessed plus option no_abnormality and was rejected (`schema`, listed in "Cần xem") by the review fix. Probe "Van ba lá hở vừa, van động mạch phổi bình thường" (3 calls): two candidates each time, but the abnormal one used code `regurgitation` (not an option of this row) → rejected `option_invalid` (listed in "Cần xem"), and the row shows "Bình thường" as recorded. Open for the user.
- Follow-up approved by the user (2026-12-20): `not_assessed` with extra options/text is kept as not_assessed (only a number next to it is rejected); D64 extended so a rejection in the same utterance also flags the row ("Cần kiểm tra"). Re-run 3 × FULL-01..03: 9/9 passed, missing=[] wrong={} every run, FULL-02 pericardium `not_assessed` every run, conclusions present every run. Valve-row probe (3 calls): row "Bình thường" now carries `newer_value_rejected` and the rejected "hở vừa" is in "Cần xem". Backend 180 passed.
- Next: push `s2b-full-form`, PR, merge (no migration), S2-QA1 live dictation on production, P07 recordings then `scripts.eval`.
- Earlier next steps (superseded): push/PR; deploy; S2-QA1 live dictation of FULL-01..03 on production; P07 recordings then `scripts.eval`. Docker build still unverified (Docker Desktop not running).

## Report workspace and evidence playback (2026-12-20, D68)
- Branch `feat/s2-report-evidence` is based on S2a commit `48a9f6c`. The read-only workspace has section links I–VI, compact measurement rows and full-width narrative fields. The report column is wider at desktop sizes. Displayed clinical fields come from the report state. The full S2 field registry, extraction and fixture gate are still pending.
- Each evidence action opens the matching recording, marks the verbatim transcript span (with whitespace and case tolerated for matching), and starts playback. The history remains newest-first and holds the evidence in view when a recording is added. One player is mounted at a time.
- The audio endpoint checks that the utterance belongs to the session. Local files support byte ranges. S3 playback uses a redirect to a five-minute presigned GET. The API schema and frontend types are regenerated.
- Frontend uses shadcn/ui Table, Button and the existing workspace components. The shadcn.io audio player registry required authentication, so playback uses native audio controls with shadcn/ui actions. No package dependencies were added.
- Offline verification: frontend `npm.cmd test -- --configLoader runner`, 79 passed; `npm.cmd run lint` and `npm.cmd run build` passed. Backend `python -m pytest -q -x` against an isolated local PostgreSQL database, 115 passed and 9 real-provider tests deselected; Ruff check and format check passed.
- Headless Chrome on the production build passed at 320, 1024 and 1280 px. A keyboard action opened an older collapsed transcript and played the synthetic audio. The highlight stayed visible while a new recording from the browser's fake microphone was added. The browser used mocked API responses; live S3 playback was not exercised.

## Current state (2026-12-19)
Slice **S0 (foundation) complete and merged to `main`** (PR #1): FastAPI backend (settings, error format, content-free logging, `/api/health` with DB check, Alembic baseline), Next.js frontend shell (banner, health indicator, shadcn/ui), deployed on Render (Docker) + Neon + Vercel, and a provider spike proving S3, Groq and OpenRouter work. Then **S1 (thin thread) was completed** (below): one dictation → transcript → three fields, on production.

## Latest update — 2026-12-20 (S2a closed)
- **S2a-QA1 DONE; S2a complete.** The user reports the Chrome check finished (several utterances repeating EF with different values); user-reported, no figures recorded. Production API run and review are recorded below.
- Carried forward: deferred minors from the S2a review (two-tab overwrite, foreign-tagged rejection seq, re-extraction of pre-migration utterances, session-wide rejected list); the rejected-values notice redesign ("Cần xem" = rejections not superseded by a newer accepted value, shown by default with "Nghe lượt #n"; "Lịch sử" = the rest, collapsed; rejected list returned by `GET /sessions/{id}` so it survives reload) — agreed with the user, belongs to S2-UI2; Docker image build still unverified.
- Next: S2b plan (full form, prompt v2, guardrails v2 evidence-only, merge/warnings, evaluation, production fixtures). The user decided the form sent to the LLM mirrors the template rows and the LLM decides placement (no extra clinical routing rules); D32 must be revised accordingly in that plan.

## Latest update — 2026-12-20 (S2a deployed; production API run)
- Neon migrated by the user (`0002_s1_core -> 0003_utterance_extraction`), then PR #15 merged (`6116f33`) and deployed on Render.
- Production API run, synthetic session "Test Synthetic S2a / QA-S2A-002" (id `0eee79fd-2542-45c8-9b9e-a7e2c6100aa0`), five `fixtures/synthetic/s1/` clips uploaded in order with `/extract` after each: all `applied`, 0 rejected, version 2→6, basis grows 1→5. s1-01 48/32/62 · s1-02 52/36/58 · s1-03 46.5/30.5/65 · s1-04 `Chỉ số Ế là 55%.` changes nothing (EF missed, as before) · s1-05 changes nothing. Every value's evidence points to the right utterance (#1, #2, #3). A repeated `/extract` with nothing new returned `noop` (version unchanged, 0.4 s): this confirms the new per-utterance code is live (the old code re-ran the LLM on every call).
- Latency (Render awake): upload+ASR 3.3–6.2 s, extraction 0.9–2.7 s (S1, all utterances per call: 3.4–8.8 s).
- An earlier attempt hit a 502 during the Render switch-over and left an empty synthetic session "QA-S2A-001" (id `133fc6ea-379a-4181-8296-f6ce527ab0bb`, one failed upload at most); it stays until session deletion exists (S5).
- Open for S2a-QA1: user Chrome check with several utterances that repeat EF with different values (expected: the latest EF shown, no earlier value kept silently).

## Latest update — 2026-12-20 (S2a per-utterance extraction; branch `s2a-per-utterance`, not pushed)
- **Implemented (D69, CONFIRMED by the user; first recorded as D65, which collided with the recorder decision D65 and was renumbered on 2026-12-20):** each included utterance is sent to the LLM alone once; its guardrail-checked result is stored on the utterance (migration `0003_utterance_extraction`: `extract_status`, `extract_result`); the report is rebuilt from all stored results (highest seq wins, later quote wins within one utterance, manual/default untouched, D64 recomputed). A failed utterance does not block the others; "Thử lại" re-sends only failed ones. Endpoint and response unchanged; `discarded_stale` no longer produced. Frontend keeps the partial report on failure outcomes and shows the stale banner.
- Files: `backend/alembic/versions/0003_utterance_extraction.py`, `backend/app/storage/models.py`, `backend/app/domain/{utterance_result,merge}.py` (`rebuild_report`; `merge_accepted` removed), `backend/app/services/extraction.py` (rewritten), `backend/app/ai/extract/mock.py` (scripted candidates filtered by utterance), `frontend/lib/session/use-dictation-flow.ts`; tests `tests/unit/test_rebuild.py`, `tests/unit/test_utterance_result.py` (replace `test_merge.py`), new API tests in `tests/api/test_extraction.py` and `test_utterances.py`, `frontend/tests/use-dictation-flow.test.tsx`.
- Tests (run): backend `pytest -q` 115 passed, 9 deselected; `ruff check` and `ruff format --check` clean; frontend `npx vitest run` 77 passed, lint and build OK. **Real LLM, per utterance, the 8 browser-check transcripts: 6/6 runs with no missing value** (EF 32 of utterance 5 now extracted; the former `xfail` removed).
- **Pre-existing flaky test (not from S2a):** `frontend/tests/use-recorder.test.tsx` "shares one microphone stream with LiveWaveform and releases it on stop" (added in PR #13) fails in about 1 of 3 full-suite runs (assertion at line 68, plus `ResizeObserver is not defined`); passes alone 5/5 with and without the S2a change.
- Docker image check (S1 leftover): **skipped**, Docker Desktop not running.
- **Final review (fresh reviewer, opus):** no Critical. Two Important findings fixed with tests seen failing first: (1) `/extract` returned `noop` without rebuilding when a done utterance had left the included set (latent until S3 exclude) → now rebuilds with no LLM call (`test_extract_rebuilds_when_a_done_utterance_left_the_included_set`); (2) the within-utterance order used the quote start, so a long quote shared by "EF 60%, à nhầm, EF 58%" could apply the retracted 60 → now ranks by the bound number's position and the quote's last occurrence (`test_rebuild_long_shared_quote_later_number_wins_in_either_order`, `test_rebuild_repeated_quote_uses_its_last_occurrence`).
- **Deferred minors (from the review):** (a) two tabs extracting the same pending utterance: a later failure can overwrite a stored result (fix: skip calls whose row is already `done` inside the locked transaction); (b) a rejection tagged with a foreign utterance id is listed under that utterance and its seq is used for D64 (fix: use the owning result's seq); (c) after migration 0003 old utterances are `pending`: the first extract re-sends them all, and if one fails its values become `unrecorded`; before that extract no stale banner shows; (d) the response `rejected` list now covers all included utterances of the session, so the notice grows during a session — **user to confirm this is wanted**.
- **Deploy order (user):** run `alembic upgrade head` against Neon **before** merging (`0002_s1_core -> 0003_utterance_extraction`; additive columns with a default, so the running code is unaffected). Existing utterances become `pending` and are re-extracted one by one on the next extract of their session. Then merge, let Render deploy, and run S2a-QA1.

## Latest update — Recorder and history redesign (S1-UI4, D65–D67)
- The left workspace panel uses ElevenLabs UI LiveWaveform with default rendering. RecordingTimeline restores the red playhead and eight-second scrolling ruler from bd176b7. The ruler follows elapsed time while the waveform shows current microphone activity. The timeline, microphone button, contextual Space hint, timer and stop control remain available without Web Audio.
- Source: [ElevenLabs UI registry](https://github.com/elevenlabs/ui/blob/ab51fc716103525ec3746b4ec70cd868aae3a34c/apps/www/public/r/live-waveform.json). The component and its MIT license are in `frontend/components/ui/`. When updating it, retain the shared stream input. Only `useRecorder` acquires and stops microphone tracks. The waveform runs locally without an ElevenLabs service or API key.
- History stays newest-first. The arrow toggles each read-only transcript. Probably silent transcripts start collapsed and the warning stays visible. The exclusion notice follows the API's inclusion flag. No changes to uploads, ASR, extraction or report logic.
- Frontend verification: `npm.cmd test` passed 77 tests in 14 files, including playhead movement and scrolling after eight seconds. Vitest ran outside the sandbox for esbuild directory access. `npm.cmd run lint` and `npm.cmd run build` passed. Next.js warned about a lockfile outside the repository.
- Checked the production build in headless Chrome at 1360, 375 and 320 px with synthetic audio and mocked API responses. Verified one microphone request per recording, waveform rendering, Space start/stop, track release, new rows, transcript controls and wrapping long text. No physical microphone or live providers used for this change.

## Persistent banner removal
- Removed the site-wide synthetic-data banner from the frontend layout at the user's request (D17). The new-session form still requires synthetic-data confirmation, and the API enforces it.
- Frontend verification: `npm test` passed 72 tests in 14 files, `npm run lint` passed, and `npm run build` compiled and type-checked successfully.

## Earlier update — 2026-12-19 (S1 closed)
- **S1-QA1 DONE; S1 complete.** The user reports the manual browser checks finished (real microphone in Chrome and Edge, cold start); those checks are user-reported, I did not measure them and no figures are recorded. Everything else in S1-QA1 was run by me and is recorded below (production API runs, prompt decision D62, browser findings and the fixes in PRs #7, #9, #10).
- **Known gaps carried into S2** (see the entries below): (1) with several utterances in one call the LLM can omit a later value (EF 32 in utterance 5, 3/3 real runs, kept as an `xfail` real test) → proposal: per-utterance extraction, needs a plan and approval (touches D45/D46); (2) Whisper varies spelling and mishears terms (`LVIDX`, `AF`, `Ế`), so values are sometimes missed (safe) — no aliases by decision, the doctor fills them from the transcript; (3) LLM correction of misheard field names as `uncertain` (D43) not built; (4) range warnings (SPEC §5.4), unit conversion, conflicts, more fields; (5) utterances longer than 60 s are cut; (6) Docker image build never verified locally.
- Test status on `main` after PR #10: backend `pytest -q` 100 passed, 9 deselected (real); frontend `npm test` 73 passed; lint and build clean.
- Production data: synthetic sessions "Test Synthetic S1" (QA-S1-001, QA-S1-002) and the user's own test session stay in the production DB until session deletion exists (S5).
- Next: S2 (full report extraction) — plan not written; start with a plan for per-utterance extraction and the S2 field set.

## Latest update — 2026-12-19 (S1 fixes, frontend part; PR #10)
- **F4:** `ReportPanel` has `busy` (= dictation stage not idle): a `role="status"` line "Đang cập nhật báo cáo…" with a spinner, fields dimmed and `aria-busy`, old values stay visible.
- **F5:** utterance list newest first (#10, #9, #8…), "Mới nhất" tag on the right of the newest row, list scrolls to the top when a row is added (replaces scroll-to-bottom from PR #7).
- **F6:** a field with warning `newer_value_rejected` shows "Cần kiểm tra" and "Lượt #n có giá trị khác bị loại"; each rejected line starts with "Lượt #n —".
- Frontend `npm test` 73 passed (new tests each seen failing first; first run after clearing caches fails with "failed to find the current suite", rerun), `npm run lint` clean, `npm run build` OK. Layout not checked in a real browser yet.

## Latest update — 2026-12-19 (S1 fixes, backend part; PR #9 merged)
- **F1 done (D63):** guardrail alias matching accepts `LVIDD48mm`, `LV-IDD`, `LVID-S`; still rejects `EFX62`, `SEF 62`, `LVIDX`, `AF`. Tests in `tests/unit/test_guardrails.py` (2 failed first, then passed).
- **F2 done (D64):** new warning `newer_value_rejected` (merge + extraction service; unit tests in `test_merge.py`, API test in `test_extraction.py`, all failed first). SPEC §5 warnings list updated.
- **F3 NOT fixed:** a stronger prompt ("read every utterance, return every spoken value") did not make the LLM return EF 32 for utterance 5: missing in 3/3 real runs on the 8 browser-check transcripts (one run also dropped u3 and u6 values). Per the plan I stopped tuning the prompt and reverted it (prompt stays `extract_v1`). The measurement is kept as `tests/real/test_extractor_real.py::test_every_utterance_with_a_measurement_yields_accepted_values`, marked `xfail`. **Proposal for the user: per-utterance extraction** (one LLM call per new utterance, merge by seq as now); it changes D46/D45 basis handling, so it needs a plan and approval.
- Backend: `pytest -q` 100 passed, 9 deselected (real); `ruff check` and `ruff format --check` clean.

## Latest update — 2026-12-19 (utterance list scroll fix, found in the Chrome check)
- Bug: the transcript list stopped at about six utterances and could not be scrolled (shadcn `ScrollArea` with only a root `max-h` does not scroll because its viewport is `size-full`). Fix: `UtteranceList` uses a plain `overflow-y-auto` container (`max-h-[28rem]`) and scrolls to the newest row when one is added. Frontend `npm test` 67 passed (2 new), lint and build OK.
- Other findings from the same Chrome check (not fixed yet, awaiting user decision): the guardrail rejects `LVIDD48mm` and `LV-IDD` (name stuck to the number or hyphenated); with several utterances the LLM can omit a later value (EF 32 in #5); Whisper varies terms (`LVIDX`, `AF`). Proposed: guardrail fix, per-utterance extraction, `inferred` bindings shown as "Cần kiểm tra" (D43).

## Latest update — 2026-12-19 (S1-QA1, production run through the API)
- Deployed: PR #4 merged (`32b1b37`); Render live on it (Blueprint deploy, no extra sync approval needed), Vercel serving `/sessions/new`; Neon migrated with `alembic upgrade head` (`0001_baseline -> 0002_s1_core`, run by the user). `GET /api/sessions` → `[]` 200.
- Run (synthetic only): one production session "Test Synthetic S1 / QA-S1-001" (id `7053b5e9-3f12-477e-af4a-64250dda49dd`), the five `fixtures/synthetic/s1/` clips uploaded with `curl` (real Groq, OpenRouter `openai/gpt-4.1-mini`, S3), `POST /extract` after each. It was done through the API, not through a browser recording (the microphone cannot be granted by the agent).
- Results (sentence-style Whisper prompt in production):
  | Clip | Transcript | Report after extract |
  |---|---|---|
  | s1-01 | `Cách số như sau. LVIDd 48mm, LVIDs 32mm, EF 62%.` | 48 / 32 mm, 62 % — correct, quotes verbatim, no rejects |
  | s1-02 | `… LVIDd 52mm, LVIDs 36mm và EF 58%.` | 52 / 36 mm, 58 % — correct |
  | s1-03 (46,5 / 30,5 / 65) | `LVIDd 6.5mm, LVIDs 30.5mm, EF 65%.` | **LVIDd 6.5 mm recorded — WRONG** (spoken 46.5; Whisper dropped "46"); lvids 30.5, lvef 65 correct |
  | s1-04 (EF only) | `Chỉ số EF là 55%.` | lvef 55 only; other fields kept, nothing invented |
  | s1-05 (no measurements) | transcript without numbers | nothing changed (`applied`, no values) |
- Latency from this machine, Render awake: upload+ASR 6.0 s median (4.2–7.9 s), extraction 6.0 s median (3.9–10.3 s), upload+extract per dictation 13.0 s median (9.9–14.5 s). Not measured: cold start after idle, Edge, browser recording.
- **Gate finding:** a wrong number from the ASR passes every guardrail, because the quote matches the transcript. The glossary-style prompt caused an echo of the prompt on s1-03; the sentence prompt fixed that but drops "46" there (deterministic, 2/2 runs, same in production). Local comparison on all five clips, 2 runs each: **no prompt** → all numbers correct (46.5 / 30.5 / 65 OK) but `EF` heard as `Ế` on s1-04 (value missed: safe failure); **sentence prompt** → EF OK but the 46.5 → 6.5 error. A missing value is safer than a wrong one, so the proposal is to drop the Whisper prompt (empty prompt) and re-run the five clips. Also for S2: range warnings (SPEC §5.4) would flag `LVIDd 6.5 mm` and a doctor-visible "Ế" alias must be confirmed by the user before it is added to `fields.yaml` (GLOSSARY allows observed variants).
- **Change (D62, ASSUMED, not yet deployed):** Whisper prompt dropped (`whisper_prompt.txt` empty; `GroqASR` omits the `prompt` field when the file is empty). Local re-run of the five clips with real Groq (ASR only): s1-01 `Cách số như sau, LVIDD 48mm, LVIDS 32mm, EF 62%.` · s1-02 `…LVIDD 52mm, LVIDS 36mm và EF 58%.` · s1-03 `LVIDD 46.5mm, LVIDS 30.5mm và EF 65% …` (correct, "46" kept) · s1-04 `Chỉ số Ế là 55%.` (EF misheard: value missed, nothing wrong recorded) · s1-05 no numbers. Backend tests 90 passed, ruff clean. The first s1-03 call timed out at 30 s (Groq latency from this network); the retry passed (32 s). Production re-run pending deploy.
- **Production re-run without Whisper prompt (2026-12-19, PR #5 deployed):** new synthetic session "Test Synthetic S1 / QA-S1-002" (id `b43328ce-0df6-43b6-a02f-162795bf0481`, stays in prod DB until S5), clips uploaded in order through the API, `POST /extract` after each, all `applied`, 0 rejected. s1-01 48 / 32 mm, 62 % · s1-02 52 / 36 mm, 58 % · **s1-03 46.5 / 30.5 mm, 65 % (the earlier wrong 6.5 is gone)** · s1-04 transcript `Chỉ số Ế là 55%.`, report unchanged (EF value missed, nothing wrong recorded; doctor fills it from the transcript, no "Ế" alias by decision) · s1-05 report unchanged. Latency this time (upload+ASR 10.7–26.8 s, extraction 3.4–8.8 s) was slower than the first run (ASR median 6.0 s): Groq latency from this network varies a lot; browser-side timeouts must tolerate ~30 s.
- Open for S1-QA1: browser check with a real microphone in Chrome and Edge, cold-start timing after 15 min idle. S1 is not closed until then.

## Earlier update — 2026-12-19 (S1-QA1 preparation; production steps pending)
- S1 tasks 1–9 are DONE on branch `s1-thin-thread`. S1-QA1 is **NOT done**: it needs the user's dashboard steps and a production run.
- Done for QA: `backend/Dockerfile` now copies `backend/config/` (without it the container would crash at startup loading `fields.yaml`; found while preparing the deploy, the image itself could not be built here because Docker Desktop was not running, so rebuild and run `docker run --rm <image> python -c "from app.domain.fields import load_registry; print(load_registry().keys())"` before deploying); `render.yaml` declares the provider variables (secrets `sync: false`); `.env.example` and `README.md` updated. Real-provider opt-in tests already passed locally: ASR on the five `fixtures/synthetic/s1/` clips (see S1-AI1 entry) and the OpenRouter extractor on the fixed sentence (3290 ms).
- Needed from the user before the production run: (1) merge the S1 PR; Render will show a Blueprint sync for the new env vars — approve it; (2) enter in the Render dashboard `GROQ_API_KEY`, `OPENROUTER_API_KEY`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_S3_BUCKET` (the service refuses to start without them, so the previous version keeps serving until they are set); (3) run `alembic upgrade head` against Neon with the URL only in a shell variable; (4) allow the production scenario (create session, dictate the S1 sentence 5 times, silent clip, Edge once, after a 15 min idle once) and record latency p50 (`extraction_runs.latency_ms`, `utterances.asr_meta.latency_ms`, browser network panel).
- Final whole-branch review: self-review only (no separate reviewer was run); weaker than a fresh reviewer.

## Earlier update — 2026-12-19 (S1-UI3, utterance list, report panel, extraction wiring)
- Task: S1-UI3 DONE. Files: `frontend/lib/session/{labels,use-dictation-flow}.ts`, `frontend/components/utterances/utterance-list.tsx`, `frontend/components/report-form/report-panel.tsx`, `frontend/components/session/workspace.tsx` (uses the flow hook; replaces the S1-UI2 wiring), `frontend/components/recorder/recorder-panel.tsx` (stage type), tests `use-dictation-flow`, `utterance-list`, `report-panel`.
- Behaviour: every recording goes through one upload queue; after an upload whose transcript is `done` and included, `POST /extract` runs, one at a time; the report updates only on `applied`/`noop`; any other outcome or a network error sets "Báo cáo chưa cập nhật lượt nói mới nhất" with "Thử lại" and leaves the report unchanged; rejected values are listed under "Giá trị bị loại" with a Vietnamese reason; stage labels "Đang nhận dạng" (upload + ASR in flight) and "Đang cập nhật báo cáo" (extraction in flight); fields are shown in a fixed order from `lib/session/labels.ts`.
- Verification: `npm test` → 65 passed (14 files); `npm run lint` clean; `npm run build` OK. Manual Chrome check: a session created through the local mock backend API (upload + extract) opens with the transcript, the three recorded fields with quotes and "Lượt nói #1". Real microphone recording was not tested (user check pending, see S1-UI2).
- Ruling (plan deviation): the plan asked for "Thử lại" on an ASR failure that "re-uploads the same seq", but the server is idempotent per `seq` and returns the existing failed row, so that cannot retry ASR (the retry endpoint is S3-BE2). In S1 an ASR failure shows "Lỗi nhận dạng" and "Không nhận dạng được lượt nói này. Hãy ghi lại."; "Thử lại" appears only for failed uploads (client queue, same `seq`) and for extraction (banner).
- Test gotcha update: the first `npm test` after deleting `frontend/.next` / `node_modules/.vite` can fail every file with "failed to find the current suite"; run it again.

## Earlier update — 2026-12-19 (S1-UI2, recorder and upload queue)
- Task: S1-UI2 DONE in code; **manual microphone check in Chrome and Edge is still to be done by the user** (I cannot grant the microphone). Files: `frontend/lib/recorder/{recorder-machine,use-recorder,mime,keys,upload-queue}.ts`, `frontend/components/recorder/recorder-panel.tsx`, `frontend/components/session/workspace.tsx` (mounts the panel, queues uploads with the next `seq`; S1-UI3 replaces this wiring with the dictation-flow hook), tests `recorder-machine`, `upload-queue`, `recorder-keys` (Space handling and MIME choice), `use-recorder`.
- Behaviour: Space or button toggles recording; Space is ignored in inputs, buttons, checkboxes, selects, with modifiers or on key repeat; auto-stop at 60 s; mic denied, mic missing, unsupported browser, recorder failure show Vietnamese messages; leaving the page or unmounting stops all tracks; uploads are sequential, 3 retries (1 s, 2 s, 4 s) with the same `seq` (server is idempotent), then `failed` and the queue continues.
- Verification: `npm test` → 47 passed (11 files); `npm run lint` clean; `npm run build` OK.
- Gotcha (important): after `next build` or `next dev`, Vitest fails every file with "failed to find the current suite" until `frontend/.next` and `frontend/node_modules/.vite` are deleted. If every file fails this way, delete `.next` and `node_modules/.vite` and run `npm test` again (the first run after clearing can still fail).
- Manual check for the user: run the backend with mock providers and `npm run dev`; record with the button and with Space in Chrome and Edge; deny the microphone and confirm "Không truy cập được micro. Hãy cấp quyền micro cho trình duyệt."; record over 60 s and confirm auto-stop; confirm utterances appear in `GET /api/sessions/{id}`.

## Earlier update — 2026-12-19 (S1-UI1, typed client, new-session page, workspace skeleton)
- Task: S1-UI1 DONE. Files: `frontend/lib/api/{client,types,schema.d.ts}` (types generated with `npm run gen:api` from `frontend/openapi.json`), `frontend/lib/validation/new-session.ts`, `frontend/lib/format.ts`, `frontend/components/session/{new-session-form,workspace}.tsx`, `frontend/app/sessions/new/page.tsx`, `frontend/app/sessions/[id]/page.tsx`, `frontend/app/page.tsx` (link "Phiên mới"), shadcn components added with the CLI: input, label, checkbox, select, card, separator, skeleton, scroll-area, progress. New dev dependency: `openapi-typescript`. UI uses only shadcn/ui components.
- Verification: `npm test` → 27 passed (13 S0 + 14 new); `npm run lint` clean; `npm run build` OK. Manual Chrome check against the local backend on mock providers: filled the form, created the session, workspace shows name, code, exam date and the two panels.
- Gotchas: (1) a stale `frontend/node_modules/.vite` cache made every Vitest file fail with "failed to find the current suite" after a few failed runs; `rm -rf node_modules/.vite` fixes it. (2) Next 16 needs `await params` inside `<Suspense>`, and clock reads (`Date.now()`) must not run during prerender (the exam date uses `useSyncExternalStore` with an empty server snapshot). (3) `@testing-library/user-event` is not installed; tests use `fireEvent`.

## Earlier update — 2026-12-19 (S1-BE3, extraction service + `POST /extract`)
- Task: S1-BE3 DONE; backend S1 complete. Files: `backend/app/domain/merge.py`, `backend/app/services/extraction.py` (`run_extraction`), `backend/app/api/routes/extraction.py`, `backend/app/api/{deps,schemas}.py`, `backend/app/main.py` (extractor on `app.state`), `model_name` on both extractors, `frontend/openapi.json` regenerated, tests `test_merge.py`, `test_extraction.py`.
- Behaviour (D46): snapshot of included `done` utterances → extractor with no open DB connection → guardrails → `SELECT … FOR UPDATE`; included set changed → `discarded_stale`; else merge against latest state, `version+1`, `utterance_basis`. Outcomes: `applied`, `noop` (nothing included, no run row), `discarded_stale`, `failed_provider`, `failed_schema` (report unchanged, run stored). Rejected candidates are returned with a reason.
- Verification: `pytest -q` → 90 passed, 6 deselected (real); ruff clean; drift test passes. Tests cover: three fields filled with evidence, later utterance overrides, mis-bound `lvids=48` rejected and listed, provider/schema failures leave the report unchanged, stale discard, no connection held during the LLM call, Section I never reaches the extractor, logs hold no transcript.

## Earlier update — 2026-12-19 (S1-BE2, audio store + utterance upload)
- Task: S1-BE2 DONE. Files: `backend/app/storage/audio_store.py` (`LocalAudioStore`, `S3AudioStore`, `build_audio_store`), `backend/app/api/routes/utterances.py` (`POST /api/sessions/{id}/utterances`), `backend/app/api/deps.py`, `backend/app/main.py` (asr + audio_store on `app.state`), `backend/app/core/config.py` (audio/AWS/limit settings), `frontend/openapi.json` regenerated, tests `test_audio_store.py`, `test_utterances.py`.
- Behaviour: 201 new / 200 repeat of same `seq` (no second ASR call or file); ASR error → utterance `failed` with `error_code: asr_failed`, storage error → `storage_failed`; blank transcript or `no_speech_prob >= 0.6` → `no_speech_flag`, `included=false`; 415 `unsupported_audio`, 422 `audio_empty`, 413 `audio_too_large`. ASR runs with no DB transaction open.
- Verification: `pytest -q` → 73 passed, 6 deselected (real); ruff clean; OpenAPI drift test passes.

## Earlier update — 2026-12-19 (S1-BE1, migration, report model, session endpoints)
- Task: S1-BE1 DONE. Files: `backend/alembic/versions/0002_s1_core.py` (sessions, utterances, reports, extraction_runs; reversible), `backend/app/storage/{models,repositories}.py`, `backend/app/domain/report.py`, `backend/app/api/{deps,schemas}.py`, `backend/app/api/routes/sessions.py`, `backend/app/main.py` (session factory + registry on `app.state`), `backend/scripts/export_openapi.py`, `frontend/openapi.json`, tests `test_report_state.py`, `test_sessions.py`, `test_openapi_drift.py`, conftest fixtures `migrated_db_url`, `db_app`, `db_client` (run `alembic upgrade head` on `TEST_DATABASE_URL`, truncate tables per test).
- Verification: `pytest -q` → 56 passed, 6 deselected (real); ruff clean. Migration applied to the local dev DB (`alembic upgrade head`), downgrade/upgrade round trip OK. Regenerate API types source: `cd backend && .venv/Scripts/python -m scripts.export_openapi > ../frontend/openapi.json`.
- Gotcha: PostgreSQL JSONB does not preserve key order, so `report.state.fields` comes back unordered (`lvef, lvidd, lvids`); the UI must order fields by its own list, never by object order.
- Neon (production) is NOT migrated yet; that happens in S1-QA1.

## Earlier update — 2026-12-19 (S1-AI3, guardrails v1)
- Task: S1-AI3 DONE. Files: `backend/app/ai/guardrails.py` (`apply_guardrails`, `RejectReason`), `backend/tests/unit/test_guardrails.py` (13 tests: `lvids=48` from "LVIDd 48 mm, LVIDs 32 mm" rejected `binding`, `lvids=32` accepted, invented quote, uppercase Whisper output with commas, missing/other unit, decimal comma, order and individual listing).
- Verification: `pytest -q` → 47 passed, 6 deselected; ruff clean. Tests and implementation were written together, so the red run was not observed separately (import of the missing module would have failed).

## Earlier update — 2026-12-19 (S1-AI2, field registry + extractor)
- Task: S1-AI2 DONE. Files: `backend/config/fields.yaml` (lvidd, lvids, lvef; labels and aliases from GLOSSARY.md), `backend/app/domain/fields.py`, `backend/app/ai/extract/{base,mock,openrouter,output_schema}.py`, `backend/app/ai/prompts/extract_v1.md`, `backend/app/ai/factory.py` (`build_extractor`), `backend/app/core/config.py` (LLM settings), `backend/requirements.txt` (`pyyaml`), tests `test_fields_registry.py`, `test_extractors.py`, `tests/real/test_extractor_real.py`.
- Verification: `pytest -q` → 34 passed, 6 deselected (real); ruff clean. `RUN_REAL=1 pytest -m real tests/real/test_extractor_real.py -s` → passed: `openai/gpt-4.1-mini`, 3290 ms, three candidates (48 mm, 32 mm, 62 %) with verbatim quotes.
- Note: `pytest -m real` is needed to run real tests (default addopts `-m "not real"`).

## Earlier update — 2026-12-19 (S1-AI1, ASR interface + Mock + Groq)
- Task: S1-AI1 DONE on branch `s1-thin-thread`. Files: `backend/app/ai/asr/{base,mock,groq}.py`, `backend/app/ai/factory.py`, `backend/app/ai/prompts/whisper_prompt.txt`, `backend/tests/unit/test_asr.py`, `backend/tests/real/test_asr_real.py`, `backend/app/core/config.py` (ASR settings), `backend/pyproject.toml` (`real` marker, default `-m "not real"`).
- Verification: `pytest -q` → 22 passed, 5 deselected (real); `ruff check` and `ruff format --check` clean. `RUN_REAL=1 pytest -m real -s` on the user's 5 fixtures `fixtures/synthetic/s1/` → 5 passed; Groq 3.0–5.2 s per clip (one run had upload write timeouts, retried OK).
- **Finding:** the bare glossary prompt `LVIDd, LVIDs, EF, mm, %` made Whisper echo the prompt instead of transcribing `s1-03` ("LVIDd, LVIDs, EF, %", no numbers, deterministic). No prompt: `LVIDD 46.5mm, LVIDS 30.5mm và EF 65%` but `s1-04` heard as "Chỉ số Ế là 55%". Sentence-style prompt `Báo cáo siêu âm tim. LVIDd, LVIDs, EF.` fixed the echo but heard `s1-03` as `LVIDd 6.5mm` (46 lost). Chosen: sentence-style prompt; one sample per clip, so re-evaluate in S2-AI4 (WER, precision). Guardrails and the doctor's review are the safety net; a wrong number is worse than a missing one.
- Fixture transcripts (sentence prompt unless noted): s1-01 `Cách số như sau, LVIDd, 48mm, LVIDs, 32mm, EF, 62%,` · s1-02 `Cách chỉ số như sau, LVIDd 52mm, LVIDs 36mm, EF 58%` · s1-04 `Chỉ số EF là 55%.` · s1-05 (no measurements spoken) transcript contained no numbers.

## Earlier update — 2026-12-19 (post-merge switch to main)
- PR #1 (`s0-foundation` → `main`) merged. Merge commit `b07f016`.
- Vercel: production branch set to `main` (Settings → Environments → Production → Branch Tracking, saved and re-read). The merge deployed before the setting changed, so one production deployment was created from `main` via the API (`dpl_7LhhL2iHPCounkN8Tv4fUNqdYJPe`, READY); `ai-ultrasound-frontend.vercel.app` aliases it.
- Render: the Blueprint `ai-ultrasound` branch changed to `main` (Blueprint → Settings → Branch). Render created a sync that needed approval ("Update web service ai-ultrasound-backend branch to main"); approved, sync completed. Service restarted briefly.
- Verification: `GET https://ai-ultrasound-backend.onrender.com/api/health` → `{"status":"ok","db":"ok","version":"0.1.0"}` 200 after the restart; Chrome: https://ai-ultrasound-frontend.vercel.app shows `Máy chủ: hoạt động · CSDL: hoạt động`.
- The two "switch to main after merge" items below are resolved. `s0-foundation` can be deleted on GitHub.
- Still open: Render idle wake-up time and Edge check not measured; Vercel 2FA due 2027-01-20; Render's GitHub app has access to all repos.

## Earlier update — 2026-12-19 (S0-INFRA2 and S0 summary)
- Task: S0-INFRA2 DONE. All S0 tasks done (S0-BE1, S0-BE2, S0-UI1, S0-INFRA1, S0-INFRA2).
- Files: `scripts/spike/provider_spike.py`, `scripts/spike/README.md`, `fixtures/synthetic/spike/utt01.m4a` (user's own synthetic recording, 13.4 s), `backend/requirements.txt` (`httpx` moved to runtime, `boto3` added), `backend/requirements-dev.txt`.
- Verification: `backend/.venv/Scripts/python scripts/spike/provider_spike.py --audio fixtures/synthetic/spike/utt01.m4a` → exit 0. Backend `pytest -q` → 15 passed after the requirements change; ruff clean on backend and the script.
- Spike report (2026-12-19, verbatim):

    # Provider spike report
    
    Date: 2026-12-19 19:56 SE Asia Standard Time
    
    ## S3: PASS
    Region `ap-southeast-2`, object key `spike/62a94fbc-ee7c-4b6b-9e01-721e435c7cc5.txt`
    - put (SSE AES256): pass, 1354 ms
    - get: pass, 397 ms
    - presigned GET generated (expiry 300 s) and fetched: pass, 2175 ms
    - delete: pass, 170 ms
    
    ## Groq: PASS
    Model `whisper-large-v3`, HTTP 200, 4898 ms
    Audio duration: 13.397312512 s
    Transcript (synthetic): `Cách số như sau, LVIDD, 48mm, LVIDS, 32mm, EF, 62%,`
    Max no_speech_prob: 0.0021820068
    Expected tokens present: {'LVIDd': True, '48': True, 'LVIDs': True, '32': True}
    
    ## OpenRouter: PASS
    Attempt zdr=True: HTTP 200, 4176 ms
    ZDR accepted: yes
    Model returned: `openai/gpt-4.1-mini`
    Schema parse: ok
    Parsed items: `[{"field": "LVIDd", "value": 48, "unit": "mm", "quote": "LVIDd 48 mm"}, {"field": "LVIDs", "value": 32, "unit": "mm", "quote": "LVIDs 32 mm"}, {"field": "EF", "value": 62, "unit": "%", "quote": "EF 62%"}]`
    Matches expected 3 items: True
    Quotes verbatim: True
    
    **Overall: PASS**

- Findings:
  - S3: bucket in `ap-southeast-2` (Sydney), not Singapore: the AWS account is restricted to Sydney until "advanced features" are activated. Presigned GET works. Latencies from Vietnam: put about 1.4 s (first call, includes connection setup), get 0.4 s.
  - Groq `whisper-large-v3`: about 4.9 s for 13.4 s of audio. Abbreviations came back upper-cased (`LVIDD`, `LVIDS`), so later field matching must be case-insensitive and LVIDd vs LVIDs must be told apart by the final letter. Numbers and units were exact (`48mm`, `32mm`, `62%`). The transcript starts with `Cách số như sau`; the user did say an opening phrase ("Các chỉ số như sau"), so Whisper slightly misheard a lead-in phrase but did not invent content.
  - OpenRouter `openai/gpt-4.1-mini`: strict JSON schema works; ZDR routing (`provider.zdr=true`) accepted on the first try; 3 items, all quotes verbatim; about 4.2 s.
- Decisions recorded: D14 note (bucket region Sydney), D16 note (ZDR accepted with gpt-4.1-mini). D71 (default model) stays PENDING.
- S0 summary — URLs: backend https://ai-ultrasound-backend.onrender.com, frontend https://ai-ultrasound-frontend.vercel.app. Open issues: Vercel production branch and Render service still track `s0-foundation` (switch to `main` after merge); idle wake-up time and Edge check not measured; Vercel 2FA due 2027-01-20; Render's GitHub app can see all repos.

## Earlier update — 2026-12-19 (S0-INFRA1, deployed)
- Task: S0-INFRA1 deployed and verified; remaining: README Deployment section and TESTING.md commands (S0-INFRA1 Step 8).
- URLs:
  - `BACKEND_URL` = https://ai-ultrasound-backend.onrender.com (Render, Docker, free plan, Singapore)
  - `FRONTEND_URL` = https://ai-ultrasound-frontend.vercel.app (Vercel project `ai-ultrasound-frontend`, root `frontend`, Next.js)
  - Vercel preview pattern: `https://ai-ultrasound-frontend-<hash-or-git-branch>-cao-minh-nguyens-projects.vercel.app`; branch alias for this branch: `https://ai-ultrasound-frontend-git-s0-f243a0-cao-minh-nguyens-projects.vercel.app`
  - Database: Neon project `ai-ultrasound`, AWS Singapore, direct (non-pooled) connection; migrated with `alembic upgrade head` → `0001_baseline` (run manually, URL only in a shell variable).
- Configuration (values never recorded here): Render env `DATABASE_URL`, `CORS_ORIGINS` = FRONTEND_URL, `CORS_ORIGIN_REGEX` = `https://ai-ultrasound-frontend-[a-z0-9-]+-cao-minh-nguyens-projects\.vercel\.app`, `LOG_LEVEL=INFO`. Vercel env `NEXT_PUBLIC_API_BASE_URL` = BACKEND_URL (production + preview).
- Verification (2026-12-19): `GET BACKEND_URL/api/health` → `{"status":"ok","db":"ok","version":"0.1.0"}` 200 in 1.2 s (warm). CORS header returned for the production origin, the branch alias and a deployment URL; none for `https://evil.example`. Chrome: production page and a real preview deployment (`…-rg6ybp2rh-…`) both show the synthetic-data banner and `Máy chủ: hoạt động · CSDL: hoạt động`, no console errors.
- Rulings / deviations:
  - Vercel production branch set to `s0-foundation` (default `main` has no `frontend/`; first build failed with NEXT_NO_VERSION). **Switch it back to `main` after merging S0.** Deployments were triggered through the Vercel API from `s0-foundation`, not by a push.
  - Render Blueprint deploys the branch chosen in the UI (`branch:` line removed from `render.yaml` in commit 0f22548). After merge, make sure the Render service tracks `main`.
  - Not yet measured: free-tier wake-up time after 15 min idle (plan Step 7); Edge browser check.
- Open items: set up Vercel 2FA (prompt postponed, deadline 2027-01-20); GitHub app for Render has access to all repos (consider limiting).

## Earlier update — 2026-12-19 (S0-INFRA1, in progress)
- Done: `backend/Dockerfile`, `backend/.dockerignore`, `render.yaml` (commit on `s0-foundation`). Local image verified: build OK; DB up → `{"status":"ok","db":"ok","version":"0.1.0"} 200`; DB down → `degraded`/`error` 503 in 0.04 s; `whoami` → `appuser`; image has no `tests`, `.venv`, `.env`.
- Ruling: `render.yaml` uses `dockerfilePath: ./backend/Dockerfile` + `dockerContext: ./backend` with no `rootDir`, so all paths are unambiguously repo-root relative (plan used `rootDir: backend`). Branch in file is `main`; the first Blueprint deploy selects `s0-foundation` in the Render UI. Cost if wrong: re-point one field.
- Docker build warns `JSONArgsRecommended` for the shell-form CMD; intentional so `$PORT` expands.
- Remaining (user accounts): Neon DB + migration, Render Blueprint, Vercel project, CORS, verification, README Deployment section.

## Earlier update — 2026-12-19 (S0-UI1)
- Task: S0-UI1 DONE on branch `s0-foundation`.
- Files: `frontend/` (create-next-app scaffold, shadcn init + `badge`, `alert`, Vitest config, `lib/config.ts`, `lib/api/health.ts`, `components/layout/{app-header,synthetic-banner,health-indicator}.tsx`, `app/layout.tsx`, `app/page.tsx`, `tests/*`), `frontend/AGENTS.md`.
- Verification: `npm test` → 3 files, 13 tests passed; `npm run lint` → clean; `npm run build` → success (strict TS); manual in Chrome with local backend + `CORS_ORIGINS=http://localhost:3000`: banner shown, `Máy chủ: hoạt động · CSDL: hoạt động`, no console errors; backend stopped and reloaded → `Không kết nối được máy chủ`.
- Rulings: (1) banner uses shadcn `Alert` with `role="note"` and amber classes instead of a hand-made strip, per the user's instruction to use only shadcn/ui components (adds `alert` component). (2) Dependency pins to resolve npm peer conflicts: `@types/node` ^22 (scaffold had ^20, vitest 5 needs >=22), `vite` ^7 + `@vitejs/plugin-react` ^5 (v6 requires Babel 8 RC, conflicts with shadcn's Babel 7). (3) Plan's timeout test typed the mock's first argument as `string`, which fails the strict build type-check; changed to `RequestInfo | URL`. Cost if wrong: none functional.
- Note: shadcn init (base-nova style) uses the `cn` npm package (shadcn-ui/cn) for `lib/utils.ts`.
- Next: S0-INFRA1 (Docker, Render, Neon, Vercel) needs P06 accounts; S0-INFRA2 needs provider keys.

## Earlier update — 2026-12-19 (S0-BE2)
- Task: S0-BE2 DONE on branch `s0-foundation`.
- Files: `backend/app/storage/db.py`, `app/main.py` (engine + lifespan), `app/api/routes/health.py` (DB check, 503 when down), `backend/alembic*` (baseline `0001_baseline`), `tests/api/test_health_db.py`, `tests/conftest.py` (`db_settings`), requirements (sqlalchemy, alembic, psycopg).
- Local DB: PostgreSQL 17 on localhost:5432; role `ultrasound`, databases `ultrasound_dev` and `ultrasound_test`, created by the user running a setup SQL script (superuser password never shared). Credentials only in git-ignored `backend/.env`.
- Verification: `pytest -v` → 15 passed, 0 skipped; `alembic upgrade head` → `Running upgrade  -> 0001_baseline`; `select version_num from alembic_version` → `0001_baseline`; ruff check/format clean. DB-down health returns 503 `db: error` in about 2 s.
- Next: S0-UI1 (Next.js frontend).

## Earlier update — 2026-12-19 (S0-BE1)
- Task: S0-BE1 DONE on branch `s0-foundation` (Task 1 of `docs/plans/S0-foundation.md`). P05 approved by user.
- Files: `backend/` (requirements, pyproject, `app/core/{config,errors,logging}.py`, `app/api/routes/health.py`, `app/main.py`, tests), `.env.example` (names only), `backend/AGENTS.md`.
- Verification: `.venv/Scripts/python -m pytest -v` → 14 passed; `ruff check .` and `ruff format --check .` → clean; manual uvicorn run: `GET /api/health` → `{"status":"ok","version":"0.1.0"} 200`, unknown route → standard 404 body.
- Ruling: `test_request_log_has_no_body_or_query` filters caplog to logger `app.request`, because the httpx test client logs the full URL (with query) itself; the app's own log was correct. Cost if wrong: none (test-only).
- Next: S0-BE2 (SQLAlchemy/Alembic, DB health), then S0-UI1.

## Previous update — 2026-12-18
- Tasks: P01–P04 DONE; P05 (approval), P06 (accounts/keys), P07 (synthetic fixtures) NOT STARTED; all S0–S6 tasks NOT STARTED. See `docs/TASKS.md`.
- Changes:
  - Rewrote `AGENTS.md`, `docs/PROJECT_CONTEXT.md`, `docs/SPEC.md`, `docs/ARCHITECTURE.md`, `docs/IMPLEMENTATION_PLAN.md`, `docs/TASKS.md`, `docs/DECISIONS.md` (renumbered), `docs/GLOSSARY.md`, `docs/SAFETY.md`, `docs/TESTING.md`.
  - Deleted `docs/REQUIREMENTS.md` (content merged into `docs/SPEC.md`).
  - Reference form now at `docs/templates/ultrasound_report_template.docx` (moved by user).
  - Previous drafts backed up outside the repo (assistant scratchpad, temporary).
- Key decisions: Next.js on Vercel; FastAPI in Docker on Render (D13); PostgreSQL; S3 audio; Groq `whisper-large-v3`; OpenRouter LLM; push-to-talk, transcript first then LLM; transcript not editable; DOCX only; no auth on demo link; record only what the doctor says. Full list in `docs/DECISIONS.md`.
- Revision after external review (same day), all accepted by user:
  - Guardrails now check field–value binding, negation and verbatim text; failing candidates are rejected individually and shown to the doctor; unverifiable bindings become `uncertain` (D43). Values not reconfirmed by a re-run are retained with a warning (D44).
  - Report records `utterance_basis`; finalize requires it to match the included utterances (D45). No DB lock during provider calls (D46).
  - Approval step, save button and review screen removed: single "Hoàn tất & tải DOCX" dialog (D47); autosave on blur/Enter (D48).
  - Report stored as one overwritten row with `version`; exports keep full snapshots; LLM calls logged in `extraction_runs` (D49). Old exports downloadable, labelled "Bản cũ" (D59).
  - Implementation plan restructured into vertical slices S0–S6 with layer-tagged tasks (INFRA/AI/BE/UI/QA), each independently verifiable; S1 is a thin end-to-end thread (record → transcript → 3 fields) deployed by day 3.
- Verification: documentation only; no tests exist. Cross-doc search confirmed no remaining references to the removed approval/revision model.
- Environment notes (read-only check): Windows 11, Python 3.12.5, Node 22.14, local PostgreSQL 17 on PATH, ffmpeg not installed (not needed: Groq accepts webm).

## Next agent action
1. Write the S1 plan (`docs/plans/S1-*.md`) from `docs/IMPLEMENTATION_PLAN.md` §3 S1 and get the user's approval before implementing. S1 needs at least 3 synthetic utterance fixtures (P07) before S1-AI1.
2. Optional S0 leftovers: measure Render wake-up after 15 min idle; check the production page in Edge.

## Open decisions
D70 (clinical validation, unresolved for MVP). ASSUMED items listed in `docs/SPEC.md` §8 may still be changed by the user.

## Update template (after each task)
- Task ID / status:
- Changes / files:
- Verification commands and actual results:
- Decisions and approval status:
- Remaining blockers / next task:
- Evaluation results, model ids and dates (if applicable):

## S3-QA1 result (production, 2026-12-21)
Session QA-S3-001 (synthetic). UI edits in Chrome; audio uploaded by curl (Chrome cannot grant the microphone).
- A manual edit EF 62 -> 60: "Đang lưu" then "Đã lưu", badge "Nhập tay", "Nghe lượt #1" kept. PASS.
- B clear EF, then an unrelated clip: EF stays empty, no conflict. PASS.
- C EF 30 dictation vs manual 60: conflict shown; "Giữ giá trị nhập tay" kept 60. HR clip made no new EF conflict. A second EF 52 clip made a new conflict; "Dùng giá trị từ lời đọc" set 52. PASS (badge still reads "Nhập tay" after resolve, by design of resolve).
- D Section I (referring doctor, patient name) and the LA note persisted after reload (the note is stored in `notes.la_note`). PASS.
- E Exclude utterance #4: HR, modalities and quality emptied, manual values and the audio list unchanged; restore brought them back. PASS.
- F size cap: checked earlier on production (2001 characters gives `validation_error`).
- Observed, not S3 bugs: Whisper heard "Ao" as "AU" so Ao is `uncertain`; "chất lượng hình ảnh hát chế" was still mapped to "Hạn chế".
