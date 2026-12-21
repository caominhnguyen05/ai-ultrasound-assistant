# S4-UI1 — Finalize dialog and exports menu Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

Status: DRAFT for user approval (2026-12-21). Branch `s4-finalize-ui` from `main` after PR #36.

**Goal:** In the session workspace, the doctor opens "Hoàn tất & tải DOCX", sees blockers, warnings and blank fields, confirms, and the browser downloads the DOCX. The header shows the session status and a menu "Các bản đã xuất" with every export, older ones labelled "Bản cũ".

**Architecture:** No backend change. The API client gains `finalizeReport` and `exportDownloadUrl`. A pure module `lib/session/finalize.ts` derives blockers, warnings, blank fields and the session status from data the workspace already has (`useDictationFlow` already computes `blocked`; it is split into named reasons). Two components, `components/finalize/finalize-dialog.tsx` and `components/exports/exports-menu.tsx`, are built only from shadcn/ui primitives (`Dialog`, `DropdownMenu`, plus existing `Button`, `Badge`, `Alert`, `Checkbox`, `Label`, `ScrollArea`). The download is a plain navigation to the backend GET URL, which redirects to S3 with `Content-Disposition: attachment` (D83), so the page stays put.

**Tech Stack:** Next.js App Router, TypeScript strict, Tailwind, shadcn/ui `base-nova` (Base UI), lucide icons, Vitest + Testing Library.

**Spec:** `docs/SPEC.md` §2.3 (header), §2.4 (finalize dialog), §2.5 (exported files), §4 (derived status), F11–F13; `docs/DECISIONS.md` D47, D51, D59, D83; `frontend/AGENTS.md`.

## UI library
- Add with the shadcn CLI, base-nova style, no new npm dependency (Base UI is already installed): `npx shadcn@latest add dialog dropdown-menu`. Generated files go to `components/ui/` unchanged.
- shadcn.io and Watermelon UI are not needed: shadcn/ui has every primitive this task uses.
- Consistency with the current design: same `Card`/`Badge`/`Button` variants and spacing as the workspace; status chips use `Badge` (`secondary` for "Đã xuất", `outline` for "Nháp" and "Đã sửa sau khi xuất"); no new colours; icons from lucide (`FileDown`, `History`, `ChevronDown`, `TriangleAlert`); all text Vietnamese.

## Decisions this plan needs from the user
Proposed as **D84 (ASSUMED)**:
1. **Header layout:** left: name, code, exam date, status badge. Right: "Các bản đã xuất" (outline dropdown button, hidden while there is no export) and the primary button "Hoàn tất & tải DOCX". The save indicator stays where it is now, in the report card header (it already shows "Đang lưu…" / "Đã lưu" and is visible while editing).
2. **The primary button is always enabled;** the dialog explains why finalizing is blocked (a disabled button cannot say why). The dialog's own confirm button is disabled while any blocker exists or the blank acknowledgement is unticked.
3. **Blank fields** are listed by section with their Vietnamese label; each entry, and each conflict blocker, is a link that closes the dialog and scrolls to and focuses that field.
4. **Export time** shows as `dd/mm/yyyy HH:mm` in Vietnam time (UTC+7), with `v<version>`; the current version's export shows no label, others "Bản cũ".
5. **After a successful finalize:** the dialog closes, the download starts, the header status becomes "Đã xuất" and the export appears in the menu. A 409 refreshes the session and shows the server's message in the dialog; other errors show `message_vi` and keep the dialog open.

## Vietnamese strings (exact)
- Button: "Hoàn tất & tải DOCX"; dialog title "Hoàn tất báo cáo"; confirm button "Hoàn tất & tải DOCX"; cancel "Hủy"; busy "Đang tạo tệp…".
- Blocker heading "Chưa thể hoàn tất"; reasons: "Còn {n} giá trị chờ xử lý xung đột", "Báo cáo chưa cập nhật lượt nói mới nhất", "Còn lượt ghi âm đang tải lên hoặc đang nhận dạng", "Còn lượt ghi âm bị lỗi: thử lại hoặc loại khỏi báo cáo", "Đang lưu thay đổi".
- Warnings heading "Cảnh báo (không chặn hoàn tất)"; each line "{label}: {WARNING_VI text}".
- Blank heading "Các mục để trống ({n})"; checkbox "Tôi đã xem lại báo cáo và xác nhận các mục để trống".
- Status: "Nháp", "Đã xuất", "Đã sửa sau khi xuất". Menu: "Các bản đã xuất", item "{time} · v{version}", label "Bản cũ".

## Global Constraints
- shadcn/ui components only (`components/ui` unedited CLI output); no new npm dependency.
- Base URL only via `getApiBaseUrl()`.
- No patient data in logs or analytics; the download URL contains ids only.
- Nothing is exported without the dialog confirmation; the client never skips the server checks (server is the authority, the client list is guidance).
- Vitest from PowerShell with an uppercase `C:\` cwd; `npm run lint`, `npx next typegen` then `npx tsc --noEmit`, `npm run build`.

## Review Focus
1. **Blocker appears while the dialog is open** (a save or late extraction starts): the confirm button disables at once. Test `confirm disables when a save starts` (Task 3).
2. **Double click on confirm:** one request. Test `confirm sends one request` (Task 3).
3. **Stale version (409):** the session refreshes, the message shows, nothing downloads. Test `stale finalize refreshes and keeps the dialog` (Task 3).
4. **No blanks:** no checkbox, confirm enabled; with blanks, enabled only after ticking. Test `blank acknowledgement gates confirm` (Task 3).
5. **Status after edit:** finalize then edit a field → "Đã sửa sau khi xuất" and the earlier export labelled "Bản cũ". Test `status and old label follow the version` (Task 4).

---

### Task 1: API client and derived state

**Files:**
- Modify: `frontend/lib/api/client.ts`, `frontend/lib/api/types.ts`
- Create: `frontend/lib/session/finalize.ts`
- Test: `frontend/tests/api-client.test.ts`, `frontend/tests/finalize-state.test.ts`

**Interfaces:**
- Produces: `finalizeReport(id: string, body: FinalizeRequest): Promise<FinalizeResponse>`; `exportDownloadUrl(sessionId: string, exportId: string): string | null`; types `FinalizeRequest`, `FinalizeResponse`, `ExportOut`.
- Produces in `finalize.ts`: `sessionStatus(report: ReportOut): "Nháp" | "Đã xuất" | "Đã sửa sau khi xuất"`; `blankFields(report): { key: string; label: string; section: string }[]` (every `FIELDS` key whose field is missing or `unrecorded`, in form order); `warningLines(report): { key: string; text: string }[]`; `conflictFields(report): { key: string; label: string }[]`; `formatExportTime(iso: string): string` (UTC+7, `dd/mm/yyyy HH:mm`).

- [ ] **Step 1: Write the failing tests:** `finalizeReport` POSTs JSON to `/api/sessions/s1/finalize` and maps a 409 body to `ApiError`; `exportDownloadUrl` encodes ids and returns null without a base URL; `sessionStatus` for `exported_version` null / equal / lower; `blankFields` ignores `not_assessed` and recorded fields and includes missing keys; `warningLines` skips unknown warning codes; `formatExportTime("2026-12-21T17:05:00Z") === "22/12/2026 00:05"`.
- [ ] **Step 2: Run** `npx vitest run tests/api-client.test.ts tests/finalize-state.test.ts` → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `Add the finalize API client and derived state (S4-UI1)`.

### Task 2: Flow state for blockers and exports

**Files:**
- Modify: `frontend/lib/session/use-dictation-flow.ts`
- Test: `frontend/tests/use-dictation-flow.test.tsx`

**Interfaces:**
- Produces on the flow: `blockers: { conflicts: {key,label}[]; stale: boolean; processing: boolean; failed: boolean; saving: boolean }` (replacing the boolean `blocked`, which nothing reads yet), `exports: ExportOut[]` (newest first, from `initial.exports` and every `sync`), `finalize(acknowledged: boolean): Promise<ExportOut>` (sends `expected_version` = latest version; on success accepts the returned report and prepends the export if its id is new; on 409 refreshes and rethrows).

- [ ] **Step 1: Write the failing tests:** each blocker flag from a crafted session (conflict field, included pending utterance, included failed utterance, basis mismatch, unsaved draft); `finalize` updates `report.exported_version` and `exports`; a repeat export id is not duplicated; a 409 calls `getSession` and rethrows.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.** `processing` = a row is queued/uploading/retrying, or an included utterance is `pending`, or an extraction is running; `failed` = an included utterance `failed` or an upload failed; `saving` = `edits.unsaved` or an inclusion/retry action in progress.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `Expose finalize blockers and exports in the dictation flow (S4-UI1)`.

### Task 3: Finalize dialog

**Files:**
- Create: `frontend/components/ui/dialog.tsx` (shadcn CLI), `frontend/components/finalize/finalize-dialog.tsx`
- Modify: `frontend/components/report-form/report-panel.tsx` (add `id="field-{key}"` and `tabIndex={-1}` on each field row / table row, for the links)
- Test: `frontend/tests/finalize-dialog.test.tsx`

**Interfaces:**
- Consumes: Task 1 helpers, Task 2 `blockers` and `finalize`.
- Produces: `<FinalizeDialog report blockers onFinalize onDone />` with its own trigger button "Hoàn tất & tải DOCX"; `onDone(export)` starts the download via `window.location.assign(exportDownloadUrl(...))`.

- [ ] **Step 1: Write the failing tests:** opens on click; lists each blocker string and disables confirm; conflict link closes the dialog and focuses `#field-lvef`; warnings listed without disabling; `blank acknowledgement gates confirm`; `confirm sends one request` (double click); `confirm disables when a save starts`; success calls `onDone` with the export and closes; `stale finalize refreshes and keeps the dialog` shows the message; other errors show `message_vi`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** with `Dialog`, `DialogContent`, `DialogHeader`, `DialogTitle`, `DialogDescription`, `DialogFooter`, `ScrollArea` for long blank lists, `Alert` for blockers, `Checkbox` + `Label`.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `Add the finalize dialog (S4-UI1)`.

### Task 4: Header status and exports menu

**Files:**
- Create: `frontend/components/ui/dropdown-menu.tsx` (shadcn CLI), `frontend/components/exports/exports-menu.tsx`
- Modify: `frontend/components/session/workspace.tsx`
- Test: `frontend/tests/exports-menu.test.tsx`, `frontend/tests/workspace.test.tsx`

**Interfaces:**
- Produces: `<ExportsMenu sessionId exports currentVersion />`: hidden when empty; each item is a link to `exportDownloadUrl`, text `{formatExportTime(created_at)} · v{version}`, with `Badge` "Bản cũ" when `version !== currentVersion`.

- [ ] **Step 1: Write the failing tests:** workspace header shows "Nháp" for a new session and "Đã xuất" when `exported_version === version`; menu hidden without exports; items link to the export URL with "Bản cũ" only on older versions; `status and old label follow the version`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** the header layout of D84 item 1, responsive (wraps under the title below `sm`).
- [ ] **Step 4: Run** the whole frontend suite, lint, typegen + tsc, build → PASS.
- [ ] **Step 5: Commit** `Show session status and the exports menu (S4-UI1)`.

### Task 5: Manual check and records

- [ ] **Step 1:** Local backend (mock providers, test DB, local storage) + `npm run dev`; in Chrome: dictation-free session with manual values → dialog shows blanks → tick → DOCX downloads and opens; edit → "Đã sửa sau khi xuất" → finalize again → two exports, first "Bản cũ". Screenshots for the user.
- [ ] **Step 2:** `docs/DECISIONS.md` D84; `docs/TASKS.md` S4-UI1 DONE with real counts; `HANDOFF.md`.
- [ ] **Step 3: Commit** `Record D84 and S4-UI1 status`.

## Closing checks
- `npx vitest run`, `npm run lint`, `npx next typegen && npx tsc --noEmit`, `npm run build` (with `NEXT_PUBLIC_API_BASE_URL`).
- `components/ui/dialog.tsx` and `dropdown-menu.tsx` equal the CLI output (no local edits).

## Known limits
- The client blocker list is guidance; the server re-checks and may still refuse (e.g. another tab).
- Word layout and the production run are S4-QA1.
