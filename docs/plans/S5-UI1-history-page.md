# S5-UI1 — History page (paged), navigation, delete dialog and the daily cap message Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

Status: Implemented and verified locally on 2026-12-21. The user approved D87 (ASSUMED). See HANDOFF and TESTING for outcomes. Branch `s5-ui1-history-page` from `main` after PR #40.

**Goal:** The doctor opens the app on the history page listing sessions 20 per page (date, name, code, recordings, status, last update), searches by name or code, pages through the results, opens a session, or deletes one after a confirmation dialog. The header links to the history from every page. An upload refused by the daily cap shows the server's Vietnamese message and is not retried automatically.

**Architecture:** One small backend change first: `GET /api/sessions` gains `page` and returns `{ items, total, page, limit }` instead of a bare list (no migration, no table change). The API client gains `listSessions` and `deleteSession`. A new route `app/sessions/page.tsx` renders a client component `components/history/session-history.tsx` (search input, table, pagination bar, loading, empty and error states) and `components/history/delete-session-dialog.tsx`. `/` redirects to `/sessions`. The status badge used by the workspace header moves into `components/session/status-badge.tsx` so both screens show the same chip. `UploadQueue` stops retrying client errors (4xx), and the failed upload row shows the server's `message_vi`.

**Tech Stack:** FastAPI + SQLAlchemy (backend list); Next.js App Router, TypeScript strict, Tailwind, shadcn/ui `base-nova` (Base UI), lucide icons, Vitest + Testing Library.

**Spec:** `docs/SPEC.md` §1 (flow steps 1 and 7), §2.1 (session history), F01, F15; `docs/DECISIONS.md` D17, D18, D58, D59, D84, D85, D86; `frontend/AGENTS.md`, `backend/AGENTS.md`.

## UI library
- Add with the shadcn CLI, base-nova style, no new npm dependency (Base UI is already installed): `npx shadcn@latest add alert-dialog pagination`. Generated files go to `components/ui/` unchanged. Read the generated `pagination.tsx` first: if its previous/next links need an `href`, use the page-number state with `PaginationPrevious`/`PaginationNext` rendered as buttons through their supported props, without editing the file. `Table`, `Input`, `Badge`, `Button`, `Card`, `Alert`, `Skeleton` are already there.
- shadcn.io and Watermelon UI are not needed: shadcn/ui has every primitive this task uses.
- Consistency with the current design: page in `PageContainer` with the workspace's `py-6` and heading size (`text-xl font-semibold`); table inside a `Card`; status chips as in the workspace (`secondary` for "Đã xuất", `outline` for "Nháp" and "Đã sửa sau khi xuất"); destructive styling only on the delete confirm button and the trash icon; lucide icons (`History`, `Search`, `Trash2`, `Plus`); no new colours.

## Decisions this plan needs from the user
The user approved **D87 (ASSUMED)**. Items 1, 2 and 5 change D86 (also ASSUMED): D86 item 1's response becomes a page object and item 3 (limit 100/200, no paging) is replaced by item 5 below.
1. **Home and routes:** `/sessions` is the history page and the app's home (SPEC §1 step 1). `/` redirects there (server `redirect`); the brand link points to `/sessions`. The backend health indicator moves from the old home page to the history page, beside the title.
2. **Header and primary action:** a ghost button "Lịch sử" (icon `History`) before "Phiên mới" on every page, with `aria-current="page"` and the `secondary` look on `/sessions`; icon only below 420 px. The history page shows a primary "Phiên mới" button (regular size, icon `Plus`) at the right of its title; therefore the header's "Phiên mới" is hidden on `/sessions` as well as on `/sessions/new`.
3. **Table:** columns per SPEC §2.1 in this order: "Ngày thực hiện" (`dd/mm/yyyy`), "Họ và tên" (a link to the session), "Mã người bệnh", "Số lượt ghi âm" (right-aligned), "Trạng thái" (badge), "Cập nhật lúc" (`dd/mm/yyyy HH:mm`, Vietnam time, the report's `updated_at`), and an actions column: "Mở" (ghost link button) and a trash icon button labelled "Xoá phiên". Newest first (server order). Below `md` the table scrolls horizontally inside the card; no columns are hidden.
4. **Search:** one input with a search icon, placeholder "Tìm theo họ tên hoặc mã người bệnh", 300 ms debounce, trimmed value sent as `q`; changing the query returns to page 1. The query and the page live in component state, not the URL (going back from a session returns to page 1 with no query). Only the response to the latest request is shown.
5. **Paging (replaces D86 item 3):** server-side, 20 sessions per page. `GET /api/sessions?q=&page=&limit=` with `page` ≥ 1 (default 1) and `limit` 1–100 (default 20), 422 outside those ranges, and the response `{ items: SessionSummary[], total: number, page: number, limit: number }` where `total` counts every session matching `q`. Order stays `created_at` descending with `id` descending as tie-breaker, so equal timestamps never move between pages. A `page` past the last one returns `items: []` with the real `total`. The bar below the table shows "Hiển thị {from}–{to} trên {total} phiên", buttons "Trước" and "Sau" (disabled at the ends) and page numbers (first, last, and the neighbours of the current page, with "…" for gaps); it is hidden when `total` fits one page.
6. **Delete:** the trash button opens an `AlertDialog`: title "Xoá phiên này?", text "Phiên của {name} (mã {code}) cùng toàn bộ bản ghi âm, transcript, báo cáo và các tệp DOCX đã xuất sẽ bị xoá vĩnh viễn. Không thể hoàn tác.", buttons "Hủy" and destructive "Xoá phiên" (busy text "Đang xoá…", both buttons disabled while busy). On success the dialog closes and the current page is fetched again (so the gap fills and `total` updates); if that page is now past the last one, the last page is shown. A 404 counts as success (already deleted elsewhere). Any other error keeps the dialog open with the server's `message_vi` (502: "Không xóa được tệp ghi âm hoặc tệp xuất. Vui lòng thử lại.") and the row stays.
7. **Daily cap and other client errors on upload:** `UploadQueue` does not retry an `ApiError` with status 400–499 (cap 429, 413, 415, 422, 404 cannot succeed on an immediate retry); it still retries network errors (status 0) and 5xx with the current delays. A failed upload row shows the server's `message_vi` when there is one (the cap message: "Đã đạt giới hạn số lượt ghi âm trong ngày. Vui lòng thử lại vào ngày mai."), otherwise the current text "Không tải lên được lượt ghi âm này."; "Thử lại" stays. Recording is not disabled when the cap is reached.

## Vietnamese strings (exact)
- Page title "Lịch sử phiên"; header link "Lịch sử"; page button "Phiên mới".
- Columns: "Ngày thực hiện", "Họ và tên", "Mã người bệnh", "Số lượt ghi âm", "Trạng thái", "Cập nhật lúc"; actions "Mở", "Xoá phiên" (accessible name of the trash button: "Xoá phiên {name}").
- Search placeholder "Tìm theo họ tên hoặc mã người bệnh"; accessible label "Tìm phiên".
- Empty: "Chưa có phiên nào. Bấm “Phiên mới” để bắt đầu."; no match: "Không tìm thấy phiên phù hợp."; load error: the server's `message_vi` with the button "Thử lại".
- Paging: "Hiển thị {from}–{to} trên {total} phiên", "Trước", "Sau".
- Status: "Nháp", "Đã xuất", "Đã sửa sau khi xuất" (API `draft`, `exported`, `edited_after_export`).
- Delete dialog strings as in D87 item 6.

## Global Constraints
- shadcn/ui components only (`components/ui` unedited CLI output); no new npm dependency.
- Base URL only via `getApiBaseUrl()`; ids in URLs are `encodeURIComponent`-ed; the search term goes only in the `q` query parameter of the list request.
- No patient data in logs or analytics; no `console.*` calls with row data; the backend logs no `q`.
- Deleting is irreversible: only the dialog's confirm button sends `DELETE`, once per click sequence.
- Backend: Alembic untouched (no schema change); `ruff check`, `ruff format --check`, full `pytest` green; `frontend/openapi.json` and `lib/api/schema.d.ts` regenerated (commands in `backend/AGENTS.md`).
- Vitest from PowerShell with an uppercase `C:\` cwd; `npm run lint`, `npx next typegen` then `npx tsc --noEmit`, `npm run build`.

## Review Focus
1. **Stable pages:** sessions with the same `created_at` never appear twice or vanish across page 1 and page 2, and `total` equals the number of matches with and without `q`. Tests `test_pages_do_not_overlap_with_equal_timestamps`, `test_total_counts_matches_only` (Task 1).
2. **Out-of-order responses:** typing "an" then "anh", or clicking page 2 then page 3, where the older response arrives last must still show the newest request's result. Test `shows only the latest response` (Task 4).
3. **Deleting the last row of the last page:** the view moves to the previous page instead of showing an empty table, and `total` updates. Tests `deleting the only row of the last page goes back one page` (Task 5).
4. **Cap error is final but does not block the queue:** a 429 upload is tried once, shows the cap message, and the next recording still uploads. Tests `client errors are not retried`, `cap message shows on the failed row` (Task 3).
5. **Delete failure and double click:** a 502 keeps the dialog open with the message and the row in the table, a retry then succeeds, and a double click sends one `DELETE`. Tests `failed delete keeps the row and the dialog`, `confirm sends one delete` (Task 5).

---

### Task 1: Paged list endpoint (backend)

**Files:**
- Modify: `backend/app/api/schemas.py` (new `SessionPage`), `backend/app/api/routes/sessions.py`, `backend/app/storage/repositories.py` (`list_sessions`), `frontend/openapi.json`, `frontend/lib/api/schema.d.ts`
- Test: `backend/tests/api/test_sessions.py` (update the existing list/limit tests to the new shape)

**Interfaces:**
- Produces: `class SessionPage(BaseModel): items: list[SessionSummary]; total: int; page: int; limit: int`; route `GET /api/sessions` with query `q: str | None` (max length 200, as now), `page: int = 1` (`ge=1`), `limit: int = 20` (`ge=1, le=100`), `response_model=SessionPage`; `repo.list_sessions(db, q: str | None, page: int, limit: int) -> SessionPage`.

- [ ] **Step 1: Write the failing tests:** default response has `page == 1`, `limit == 20` and `total` equal to the session count; with 25 sessions, page 1 has 20 items and page 2 has 5, `total` 25 on both; `test_pages_do_not_overlap_with_equal_timestamps` (insert sessions sharing one `created_at`, page through with `limit=2`, the union of ids equals all ids with no duplicates); `test_total_counts_matches_only` (a search matching 3 of 5 sessions → `total` 3, a blank `q` → 5); a page past the end returns `items == []` and the real `total`; `page=0`, `limit=0` and `limit=101` return 422; the existing search, status and `utterance_count` tests read `items`.
- [ ] **Step 2: Run** `pt5.sh tests/api/test_sessions.py -q` (the PostgreSQL test helper from S5-BE1) → FAIL.
- [ ] **Step 3: Implement `list_sessions(db, q, page, limit) -> SessionPage`** in `repositories.py`: build the filtered query once, take `total` with `select(func.count())` over the same filter (without the utterance-count join), then `.order_by(SessionRow.created_at.desc(), SessionRow.id.desc()).offset((page - 1) * limit).limit(limit)`.
- [ ] **Step 4: Regenerate OpenAPI** (`backend/AGENTS.md` commands; remember `PYTHONPATH=.`), then run the whole backend suite, `ruff check`, `ruff format --check` → PASS, and `npx tsc --noEmit` in `frontend/` still passes (nothing reads the list yet).
- [ ] **Step 5: Commit** `Page the session list and return its total (S5-UI1)`.

### Task 2: API client and shared status badge

**Files:**
- Modify: `frontend/lib/api/client.ts`, `frontend/lib/api/types.ts`, `frontend/components/session/workspace.tsx`
- Create: `frontend/components/session/status-badge.tsx`
- Test: `frontend/tests/api-client.test.ts`, `frontend/tests/status-badge.test.tsx`

**Interfaces:**
- Consumes: Task 1 `SessionPage` schema (add `export type SessionPage = components["schemas"]["SessionPage"]`).
- Produces: `listSessions(params: { q?: string; page?: number; limit?: number }, signal?: AbortSignal): Promise<SessionPage>` (GET `/api/sessions`; `q` sent only when its trimmed value is not blank; `page` and `limit` only when given); `deleteSession(id: string): Promise<void>` (DELETE, 204 with no body).
- Produces: `STATUS_LABEL: Record<SessionSummary["status"], SessionStatus>`; `<StatusBadge status={SessionStatus} />` (label text, `secondary` for "Đã xuất", otherwise `outline`). The workspace header renders `<StatusBadge status={sessionStatus(report)} />` instead of its inline `Badge`.

- [ ] **Step 1: Write the failing tests:** `listSessions({})` calls `/api/sessions` with no query; `listSessions({ q: "  Đặng ", page: 2 })` calls `/api/sessions?q=%C4%90%E1%BA%B7ng&page=2`; a blank `q` sends none; the `signal` aborts the request; `deleteSession("a/b")` sends `DELETE /api/sessions/a%2Fb` and resolves on 204; a 502 body maps to `ApiError("delete_storage_failed", …, 502)`; `status badge maps every API status` (three statuses → three labels, variant as above).
- [ ] **Step 2: Run** `npx vitest run tests/api-client.test.ts tests/status-badge.test.tsx` → FAIL.
- [ ] **Step 3: Implement.** `request` already tolerates an empty body; `listSessions` passes `signal` through to `fetch` alongside the timeout controller (abort either).
- [ ] **Step 4: Run** the two files plus `tests/workspace.test.tsx` → PASS.
- [ ] **Step 5: Commit** `Add session list and delete API calls and a shared status badge (S5-UI1)`.

### Task 3: Upload errors that cannot succeed on retry

**Files:**
- Modify: `frontend/lib/recorder/upload-queue.ts`, `frontend/lib/session/use-dictation-flow.ts` (keep the failed upload's `message_vi` on the row), `frontend/components/utterances/utterance-list.tsx`
- Test: `frontend/tests/upload-queue.test.ts`, `frontend/tests/utterance-list.test.tsx`, `frontend/tests/use-dictation-flow.test.tsx`

**Interfaces:**
- Produces: `UtteranceRow.errorMessage?: string` set when the row becomes `upload_failed` with an `ApiError`; cleared when it is retried.

- [ ] **Step 1: Write the failing tests:** `client errors are not retried` (upload rejects with `ApiError("daily_cap_reached", msg, 429)` → one call, status `failed`, no sleep; a following enqueued item still uploads); network (`status 0`) and 500 still retry three times; `cap message shows on the failed row` (row with `errorMessage` renders it and "Thử lại"; without it the old text); the flow stores and clears `errorMessage`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.** The no-retry check is `error instanceof ApiError && error.status >= 400 && error.status < 500` (import `ApiError` as a value).
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `Stop retrying uploads the server refused and show its message (S5-UI1)`.

### Task 4: History page, paging, routing and header link

**Files:**
- Create: `frontend/components/ui/pagination.tsx` (shadcn CLI), `frontend/app/sessions/page.tsx`, `frontend/components/history/session-history.tsx`, `frontend/components/history/history-pagination.tsx`, `frontend/components/layout/history-link.tsx`
- Modify: `frontend/app/page.tsx` (redirect), `frontend/components/layout/app-header.tsx` (brand href `/sessions`, add `HistoryLink` in the same `Suspense` as `NewSessionLink`), `frontend/components/layout/new-session-link.tsx` (also hidden on `/sessions`)
- Test: `frontend/tests/session-history.test.tsx`, `frontend/tests/history-pagination.test.tsx`, `frontend/tests/layout.test.tsx`

**Interfaces:**
- Consumes: Task 2 `listSessions`, `StatusBadge`, `STATUS_LABEL`; `formatDate` (`lib/format.ts`), `formatExportTime` (`lib/session/finalize.ts`).
- Produces: `pageWindow(page: number, pages: number): (number | "gap")[]` in `history-pagination.tsx` (first, last, current ± 1, gaps between); `<HistoryPagination page pages total limit onPage />`; `<SessionHistory />` (no props; fetches on mount and whenever the query or page changes; exposes a `reload()` used by Task 5 and renders the delete-dialog slot Task 5 fills).

- [ ] **Step 1: Write the failing tests** (mocked `listSessions`, fake timers for the debounce): loading skeleton then rows with the six columns' values (`19/12/2026`, name link to `/sessions/{id}`, code, count, status label, `20/12/2026 08:05` for `2026-12-20T01:05:00Z`); "Mở" links to the session; empty → "Chưa có phiên nào. Bấm “Phiên mới” để bắt đầu."; page button "Phiên mới" links to `/sessions/new`; search waits 300 ms, calls `listSessions({ q: "anh", page: 1 })` and resets to page 1 from page 3; no match → "Không tìm thấy phiên phù hợp."; `shows only the latest response` (search, then page change, each with the older response resolving last); error → message and "Thử lại" refetches; `pageWindow(1, 1)`, `(1, 5)`, `(5, 12)` and `(12, 12)`; the bar text "Hiển thị 21–40 trên 45 phiên", "Trước" disabled on page 1 and "Sau" disabled on the last page, hidden when `total <= 20`; layout: brand links to `/sessions`, "Lịch sử" has `aria-current="page"` only on `/sessions`, header "Phiên mới" hidden on `/sessions` and on `/sessions/new` but shown on `/sessions/abc`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** with `Card`, `Table`, `Input`, `Skeleton`, `Alert`, `Button`/`buttonVariants`, `StatusBadge`, `Pagination*`. Latest-response rule: each fetch gets an increasing request id (and an `AbortController` that aborts the previous fetch); a response whose id is not the latest is ignored. `app/sessions/page.tsx` exports `metadata` title "Lịch sử phiên – Trợ lý báo cáo siêu âm tim" and renders the health indicator beside the heading. `app/page.tsx` calls `redirect("/sessions")` (read `node_modules/next/dist/docs` for the current `redirect` API first). When a response has `items: []`, `total > 0` and `page > 1`, move to the last page `ceil(total / limit)` and fetch again.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `Add the paged session history page and header navigation (S5-UI1)`.

### Task 5: Delete dialog

**Files:**
- Create: `frontend/components/ui/alert-dialog.tsx` (shadcn CLI), `frontend/components/history/delete-session-dialog.tsx`
- Modify: `frontend/components/history/session-history.tsx`
- Test: `frontend/tests/delete-session-dialog.test.tsx`, `frontend/tests/session-history.test.tsx`

**Interfaces:**
- Consumes: Task 2 `deleteSession`; Task 4 `reload()`.
- Produces: `<DeleteSessionDialog session={SessionSummary} onDeleted={() => void} />` with its own trigger (trash icon button, accessible name "Xoá phiên {name}"); `SessionHistory` passes `onDeleted={reload}`.

- [ ] **Step 1: Write the failing tests:** trigger opens the dialog with the name and code in the text; "Hủy" closes without a request; `confirm sends one delete` (double click → one call, busy text "Đang xoá…", buttons disabled); success calls `onDeleted` and closes; a 404 `ApiError` also calls `onDeleted`; `failed delete keeps the row and the dialog` (502 → message shown, dialog open, row still in the history table; a second confirm succeeds and the row disappears); `deleting the only row of the last page goes back one page` (page 3 of 41 sessions, delete the only row, the next fetch asks for page 2, the bar reads "Hiển thị 21–40 trên 40 phiên"); deleting while a search is active keeps the query and refetches it.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** with `AlertDialog`, `AlertDialogTrigger`, `AlertDialogContent`, `AlertDialogHeader`, `AlertDialogTitle`, `AlertDialogDescription`, `AlertDialogFooter`, `AlertDialogCancel`, and a `Button variant="destructive"` for the confirm (it must not close the dialog before the request finishes), `Alert variant="destructive"` for the error. A ref guards against a second request while one is in flight.
- [ ] **Step 4: Run** the whole frontend suite, lint, typegen + tsc, build → PASS.
- [ ] **Step 5: Commit** `Add the delete session dialog (S5-UI1)`.

### Task 6: Manual check and records

- [ ] **Step 1:** Local backend (mock providers, test DB, local storage, `DAILY_UTTERANCE_CAP=2`) + `npm run dev`; in Chrome at 1280 px and 390 px: `/` lands on the history with a primary "Phiên mới" next to the title; create 21 sessions (a short script against the local API) → two pages, "Hiển thị 1–20 trên 21 phiên", page 2 has one row; search by an accent-free name and by code resets to page 1; open one, record three utterances (the third shows the cap message once, no retries); finalize and edit → "Đã sửa sau khi xuất" in the history; delete the only row of page 2 (cancel once, then confirm) → back on page 1 with 20 rows. Screenshots for the user.
- [ ] **Step 2:** `docs/DECISIONS.md` D87 (and a note on D86 items 1 and 3); `docs/ARCHITECTURE.md` list row (`page`, `limit`, `{ items, total, page, limit }`); `docs/TASKS.md` S5-UI1 DONE with real counts; `HANDOFF.md`; `docs/TESTING.md` history, paging and cap UI cases.
- [ ] **Step 3: Commit** `Record D87 and S5-UI1 status`.

## Execution record

The branch implements all six tasks. Final review covered both behavior and repository standards. The implementation uses a common SQL snapshot for the page and its total, disables stale delete targets during a pending search, and disables Uvicorn access logging to keep search terms out of logs. Several related changes were verified together.

## Closing checks
- Backend: full `pytest` (PostgreSQL test DB), `ruff check .`, `ruff format --check .`.
- Frontend: `npx vitest run`, `npm run lint`, `npx next typegen && npx tsc --noEmit`, `npm run build` (with `NEXT_PUBLIC_API_BASE_URL`).
- `components/ui/alert-dialog.tsx` and `pagination.tsx` equal the CLI output (no local edits); `package.json` and `package-lock.json` unchanged (check with `git diff`).

## Known limits
- The query and the page are not kept in the URL; going back from a session returns to page 1 with no query (D87 item 4).
- The list changes between two requests (another tab creates or deletes a session): a page can show a row twice or skip one until the next fetch. Accepted for a demo with a handful of testers.
- The cap is global; a tester can be blocked by others' recordings (D86 item 5).
- Opening a session deleted from another tab shows the workspace's existing error alert (server message); the list does not refresh by itself.
- The real deletion on Neon and S3 is checked in S5-QA1. No migration is required. Deploy the paginated Render backend before promoting the Vercel frontend because the list response changes from an array to a page object.
