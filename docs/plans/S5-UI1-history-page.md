# S5-UI1 — History page, navigation, delete dialog and the daily cap message Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

Status: DRAFT for user approval (2026-12-21). Branch `s5-ui1-history-page` from `main` after PR #40.

**Goal:** The doctor opens the app on a history page listing every session (date, name, code, recordings, status, last update), searches by name or code, opens a session, or deletes one after a confirmation dialog. The header links to the history from every page. An upload refused by the daily cap shows the server's Vietnamese message and is not retried automatically.

**Architecture:** No backend change (S5-BE1 already serves `GET /api/sessions?q=&limit=` and `DELETE /api/sessions/{id}`, see D86). The API client gains `listSessions` and `deleteSession`. A new route `app/sessions/page.tsx` renders a client component `components/history/session-history.tsx` (search input, table, loading, empty and error states) and `components/history/delete-session-dialog.tsx`. `/` redirects to `/sessions`. The status badge used by the workspace header moves into `components/session/status-badge.tsx` so both screens show the same chip. `UploadQueue` stops retrying client errors (4xx), and the failed upload row shows the server's `message_vi`.

**Tech Stack:** Next.js App Router, TypeScript strict, Tailwind, shadcn/ui `base-nova` (Base UI), lucide icons, Vitest + Testing Library.

**Spec:** `docs/SPEC.md` §1 (flow steps 1 and 7), §2.1 (session history), F01, F15; `docs/DECISIONS.md` D17, D18, D58, D59, D84, D85, D86; `frontend/AGENTS.md`.

## UI library
- Add with the shadcn CLI, base-nova style, no new npm dependency (Base UI is already installed): `npx shadcn@latest add alert-dialog`. The generated file goes to `components/ui/` unchanged. `Table`, `Input`, `Badge`, `Button`, `Card`, `Alert`, `Skeleton` are already there.
- shadcn.io and Watermelon UI are not needed: shadcn/ui has every primitive this task uses.
- Consistency with the current design: page in `PageContainer` with the workspace's `py-6` and heading size (`text-xl font-semibold`); table inside a `Card`; status chips as in the workspace (`secondary` for "Đã xuất", `outline` for "Nháp" and "Đã sửa sau khi xuất"); destructive styling only on the delete confirm button and the trash icon; lucide icons (`History`, `Search`, `Trash2`, `FolderOpen`); no new colours.

## Decisions this plan needs from the user
Proposed as **D87 (ASSUMED)**:
1. **Routes:** `/sessions` is the history page. `/` redirects there (server `redirect`), so the brand link and the "Phiên mới" flow keep working; the brand link now points to `/sessions`. The backend health indicator moves from the old home page to the history page, next to the title.
2. **Header navigation:** a ghost button "Lịch sử" (icon `History`) before "Phiên mới", on every page; `aria-current="page"` and the `secondary` look on `/sessions`; icon only below 420 px, like "Phiên mới". The history page has no second "Phiên mới" button except in its empty state (the header button is always visible there).
3. **Table:** columns per SPEC §2.1 in this order: "Ngày thực hiện" (`dd/mm/yyyy`), "Họ và tên" (a link to the session), "Mã người bệnh", "Số lượt ghi âm" (right-aligned), "Trạng thái" (badge), "Cập nhật lúc" (`dd/mm/yyyy HH:mm`, Vietnam time, the report's `updated_at`), and an actions column: "Mở" (ghost link button) and a trash icon button labelled "Xoá phiên". Newest first (server order). Below `md` the table scrolls horizontally inside the card; no columns are hidden.
4. **Search:** one input with a search icon, placeholder "Tìm theo họ tên hoặc mã người bệnh", 300 ms debounce, trimmed value sent as `q`; only the response to the latest query is shown. The query lives in component state, not the URL (going back from a session clears it).
5. **List size:** the default `limit` of 100 is used. When exactly 100 rows come back, a note below the table says "Đang hiển thị 100 phiên gần nhất. Tìm theo họ tên hoặc mã để thu hẹp kết quả."
6. **Delete:** the trash button opens an `AlertDialog`: title "Xoá phiên này?", text "Phiên của {name} (mã {code}) cùng toàn bộ bản ghi âm, transcript, báo cáo và các tệp DOCX đã xuất sẽ bị xoá vĩnh viễn. Không thể hoàn tác.", buttons "Hủy" and destructive "Xoá phiên" (busy text "Đang xoá…", both buttons disabled while busy). On success the dialog closes and the row disappears without a refetch; a 404 counts as success (already deleted elsewhere). Any other error keeps the dialog open with the server's `message_vi` (502: "Không xóa được tệp ghi âm hoặc tệp xuất. Vui lòng thử lại.") and the row stays.
7. **Daily cap and other client errors on upload:** `UploadQueue` does not retry an `ApiError` with status 400–499 (cap 429, 413, 415, 422, 404 cannot succeed on an immediate retry); it still retries network errors (status 0) and 5xx with the current delays. A failed upload row shows the server's `message_vi` when there is one (the cap message: "Đã đạt giới hạn số lượt ghi âm trong ngày. Vui lòng thử lại vào ngày mai."), otherwise the current text "Không tải lên được lượt ghi âm này."; "Thử lại" stays. Recording is not disabled when the cap is reached.

## Vietnamese strings (exact)
- Page title "Lịch sử phiên"; header link "Lịch sử".
- Columns: "Ngày thực hiện", "Họ và tên", "Mã người bệnh", "Số lượt ghi âm", "Trạng thái", "Cập nhật lúc"; actions "Mở", "Xoá phiên" (accessible name of the trash button: "Xoá phiên {name}").
- Search placeholder "Tìm theo họ tên hoặc mã người bệnh"; accessible label "Tìm phiên".
- Empty: "Chưa có phiên nào." with the button "Phiên mới"; no match: "Không tìm thấy phiên phù hợp."; load error: the server's `message_vi` with the button "Thử lại"; limit note as in D87 item 5.
- Status: "Nháp", "Đã xuất", "Đã sửa sau khi xuất" (API `draft`, `exported`, `edited_after_export`).
- Delete dialog strings as in D87 item 6.

## Global Constraints
- shadcn/ui components only (`components/ui` unedited CLI output); no new npm dependency.
- Base URL only via `getApiBaseUrl()`; ids in URLs are `encodeURIComponent`-ed; the search term goes only in the `q` query parameter of the list request.
- No patient data in logs or analytics; no `console.*` calls with row data.
- Deleting is irreversible: only the dialog's confirm button sends `DELETE`, once per click sequence.
- Vitest from PowerShell with an uppercase `C:\` cwd; `npm run lint`, `npx next typegen` then `npx tsc --noEmit`, `npm run build`.

## Review Focus
1. **Out-of-order search responses:** typing "an" then "anh" where the "an" response arrives last must still show the "anh" result. Test `shows only the latest search result` (Task 3).
2. **Double click on "Xoá phiên" in the dialog:** one `DELETE`. Test `confirm sends one delete` (Task 4).
3. **Delete failure:** 502 keeps the dialog open with the message and the row in the table; a retry then succeeds. Test `failed delete keeps the row and the dialog` (Task 4).
4. **Cap error is final but does not block the queue:** a 429 upload is tried once, shows the cap message, and the next recording still uploads. Test `client errors are not retried` and `cap message shows on the failed row` (Task 2).
5. **Status chip parity:** the history row and the workspace header show the same label and variant for the same state. Test `status badge maps every API status` (Task 1).

---

### Task 1: API client and shared status badge

**Files:**
- Modify: `frontend/lib/api/client.ts`, `frontend/components/session/workspace.tsx`
- Create: `frontend/components/session/status-badge.tsx`
- Test: `frontend/tests/api-client.test.ts`, `frontend/tests/status-badge.test.tsx`

**Interfaces:**
- Produces: `listSessions(q?: string, signal?: AbortSignal): Promise<SessionSummary[]>` (GET `/api/sessions`, adds `?q=` only for a non-blank trimmed `q`); `deleteSession(id: string): Promise<void>` (DELETE, 204 with no body).
- Produces: `STATUS_LABEL: Record<SessionSummary["status"], SessionStatus>`; `<StatusBadge status={SessionStatus} />` (label text, `secondary` for "Đã xuất", otherwise `outline`). The workspace header renders `<StatusBadge status={sessionStatus(report)} />` instead of its inline `Badge`.

- [ ] **Step 1: Write the failing tests:** `listSessions()` calls `/api/sessions` with no query; `listSessions("  Đặng ")` calls `/api/sessions?q=%C4%90%E1%BA%B7ng`; `listSessions("  ")` sends no `q`; `deleteSession("a/b")` sends `DELETE /api/sessions/a%2Fb` and resolves on 204; a 502 body maps to `ApiError("delete_storage_failed", …, 502)`; `status badge maps every API status` (three statuses → three labels, variant attribute as above).
- [ ] **Step 2: Run** `npx vitest run tests/api-client.test.ts tests/status-badge.test.tsx` → FAIL.
- [ ] **Step 3: Implement.** `request` already tolerates an empty body; `listSessions` passes `signal` through to `fetch` alongside the timeout controller (abort either).
- [ ] **Step 4: Run** the two files plus `tests/workspace.test.tsx` → PASS.
- [ ] **Step 5: Commit** `Add session list and delete API calls and a shared status badge (S5-UI1)`.

### Task 2: Upload errors that cannot succeed on retry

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

### Task 3: History page, routing and header link

**Files:**
- Create: `frontend/app/sessions/page.tsx`, `frontend/components/history/session-history.tsx`, `frontend/components/layout/history-link.tsx`
- Modify: `frontend/app/page.tsx` (redirect), `frontend/components/layout/app-header.tsx` (brand href `/sessions`, add `HistoryLink` in the same `Suspense` as `NewSessionLink`)
- Test: `frontend/tests/session-history.test.tsx`, `frontend/tests/layout.test.tsx`

**Interfaces:**
- Consumes: Task 1 `listSessions`, `StatusBadge`, `STATUS_LABEL`; `formatDate` (`lib/format.ts`), `formatExportTime` (`lib/session/finalize.ts`).
- Produces: `<SessionHistory />` (no props; fetches on mount); it renders a `<DeleteSessionDialog />` slot that Task 4 fills, with a callback `onDeleted(id)` that removes the row from state.

- [ ] **Step 1: Write the failing tests** (mocked `listSessions`, fake timers for the debounce): loading skeleton then rows with the six columns' values (`19/12/2026`, name link to `/sessions/{id}`, code, count, status label, `20/12/2026 08:05` for `2026-12-20T01:05:00Z`); "Mở" links to the session; empty list → "Chưa có phiên nào." and a "Phiên mới" link; search waits 300 ms and calls `listSessions("anh")`; no match → "Không tìm thấy phiên phù hợp."; `shows only the latest search result`; error → message and "Thử lại" refetches; 100 rows → the limit note; header: brand links to `/sessions`, "Lịch sử" link has `aria-current="page"` only on `/sessions`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** with `Card`, `Table`, `Input`, `Skeleton`, `Alert`, `Button`/`buttonVariants`, `StatusBadge`. Latest-response rule: each fetch gets an increasing request id (and an `AbortController` that aborts the previous fetch); a response whose id is not the latest is ignored. `app/sessions/page.tsx` exports `metadata` title "Lịch sử phiên – Trợ lý báo cáo siêu âm tim" and renders the health indicator beside the heading. `app/page.tsx` calls `redirect("/sessions")` (read `node_modules/next/dist/docs` for the current `redirect` API first).
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `Add the session history page and header navigation (S5-UI1)`.

### Task 4: Delete dialog

**Files:**
- Create: `frontend/components/ui/alert-dialog.tsx` (shadcn CLI), `frontend/components/history/delete-session-dialog.tsx`
- Modify: `frontend/components/history/session-history.tsx`
- Test: `frontend/tests/delete-session-dialog.test.tsx`, `frontend/tests/session-history.test.tsx`

**Interfaces:**
- Consumes: Task 1 `deleteSession`; Task 3 `onDeleted(id)`.
- Produces: `<DeleteSessionDialog session={SessionSummary} onDeleted={(id: string) => void} />` with its own trigger (trash icon button, accessible name "Xoá phiên {name}").

- [ ] **Step 1: Write the failing tests:** trigger opens the dialog with the name and code in the text; "Hủy" closes without a request; `confirm sends one delete` (double click → one call, busy text "Đang xoá…", buttons disabled); success calls `onDeleted` and closes; a 404 `ApiError` also calls `onDeleted`; `failed delete keeps the row and the dialog` (502 → message shown, dialog open, row still in the history table; a second confirm succeeds and the row disappears); deleting while a search is active leaves the other matching rows.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** with `AlertDialog`, `AlertDialogTrigger`, `AlertDialogContent`, `AlertDialogHeader`, `AlertDialogTitle`, `AlertDialogDescription`, `AlertDialogFooter`, `AlertDialogCancel`, and a `Button variant="destructive"` for the confirm (it must not close the dialog before the request finishes), `Alert variant="destructive"` for the error. A ref guards against a second request while one is in flight.
- [ ] **Step 4: Run** the whole frontend suite, lint, typegen + tsc, build → PASS.
- [ ] **Step 5: Commit** `Add the delete session dialog (S5-UI1)`.

### Task 5: Manual check and records

- [ ] **Step 1:** Local backend (mock providers, test DB, local storage, `DAILY_UTTERANCE_CAP=2`) + `npm run dev`; in Chrome at 1280 px and 390 px: `/` lands on the history; create two sessions; search by an accent-free name and by code; open one, record three utterances (the third shows the cap message once, no retries); finalize and edit → "Đã sửa sau khi xuất" in the history; delete a session (cancel once, then confirm) → row gone and opening its URL shows the workspace's error alert with the server message. Screenshots for the user.
- [ ] **Step 2:** `docs/DECISIONS.md` D87; `docs/TASKS.md` S5-UI1 DONE with real counts; `HANDOFF.md`; `docs/TESTING.md` history and cap UI cases.
- [ ] **Step 3: Commit** `Record D87 and S5-UI1 status`.

## Closing checks
- `npx vitest run`, `npm run lint`, `npx next typegen && npx tsc --noEmit`, `npm run build` (with `NEXT_PUBLIC_API_BASE_URL`).
- `components/ui/alert-dialog.tsx` equals the CLI output (no local edits); `package.json` and `package-lock.json` unchanged unless the CLI adds nothing (check with `git diff`).

## Known limits
- The search query is not kept in the URL; going back from a session clears it (D87 item 4).
- More than 100 sessions: only the newest 100 are listed without a search (D86 item 3, no paging).
- The cap is global; a tester can be blocked by others' recordings (D86 item 5).
- Opening a session deleted from another tab shows the workspace's existing error alert (server message); no live refresh of the list.
- The real deletion on Neon and S3 is checked in S5-QA1.
