# S6-UI1 — Visual refresh Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

Status: Approved by the user and implemented (2026-12-22); step boxes not ticked, progress is in git history. Branch `s6-ui1-visual-refresh` from `main` after PR #46.

**Goal:** Give the app its own look: one blue primary button, a compact recordings list, a new logo and a restyled history page. The report form does not change.

**Architecture:** Frontend only. A `PrimaryButton` built on the shadcn button replaces every filled black button. The colours are new CSS variables; shadcn's own `--primary` is not changed, because checkboxes, links and badges in the report use it. The list, logo and history changes are edits to existing components.

**Tech Stack:** Next.js App Router, TypeScript strict, Tailwind, shadcn/ui (Base UI), lucide icons, Vitest + Testing Library. No new dependency.

**Spec:** the user's decisions below, plus `docs/design/ui-proposals/1-phieu-giay-1-phien-kham.png` (button, list, logo), `1-phieu-giay-2-lich-su.png` (search box, button) and `2-ban-do-tim-2-lich-su.png` (table). Exact values are in `docs/design/ui-proposals/source/1.html` and `2.html`.

## Decisions

Confirmed by the user on 2026-12-22 (recorded as D91 in Task 5):
1. A reusable primary button in the exact style and blue of proposal 1 replaces all default (filled black) shadcn buttons.
2. "Lịch sử ghi âm" takes the list design of proposal 1. The title and count stay. Items read "Lượt #3" and "Nghe lại"; "Mới nhất" and "Đã nhận dạng" are removed. Errors and silence warnings stay.
3. The logo is the one in proposal 1. The font stays Inter.
4. The report UI stays exactly as it is. The paper form is undecided.
5. The history page uses the search box and button of proposal 1 and a table adapted from proposal 2.
6. Pages stay white; only the recordings list sits on a grey-blue panel.
7. The microphone and "Dừng ghi âm" buttons turn blue and keep their shapes.
8. All transcripts are open by default, except recordings flagged as possibly silent (as today).

Assumed, please correct if wrong:
- **Only filled black buttons change.** Outline, ghost, link and red delete buttons keep their style.
- **No line joins the report to the recordings.** It would have to be drawn over the report (decision 4). The amber highlight stays.
- **Table colours:** proposal 2's purple becomes proposal 1's blue, so the page has one accent. The sidebar and heart drawing are not used.
- **"Mở" is removed from the table**, as in proposal 2. The patient name is the link.
- **The new status colours also appear in the exam page header**, since both pages share one status component. The report card is not affected.
- **The browser tab icon** also becomes the new logo.
- **The search box gets a thin border**, because the image shows it on grey and the page is white.

## Global Constraints
- Do not edit `components/report-form/**`, `components/ui/**`, or the existing variables in `app/globals.css`.
- UI text in Vietnamese; code and docs in English. Font: Inter.
- `PrimaryButton`: `#1b3fae`, white text, 40 px high, 16 px side padding, 6 px radius, 14 px semibold, 8 px gap, 18 px icon. Hover `#16348f` (not in the image).
- List: panel `#dfe5e8`; card `#eef2f4`, 8 px radius, padding 14 × 18 px, 10 px apart; selected card white with shadow `0 8px 24px -12px #22384566`; transcript 14.5 px, line height 1.6; secondary text `#51626c` 13 px.
- Tests run offline. Commands run in `frontend/`.

## Review Focus
1. A failed or silent recording whose transcript is collapsed: its message and "Thử lại" stay visible (Task 3).
2. A long quote that wraps over several lines: the highlight wraps too and does not overflow (Task 3, no `nowrap`).
3. A disabled primary button (finalize blocked, form submitting) looks disabled and cannot be clicked (Task 1).
4. A long patient name at 1024 px: the table scrolls inside its own area and the page does not (Task 4, Task 5 check).
5. An empty search result or a failed load: the search box and "Phiên mới" stay usable (Task 4).

## Files
| File | Change |
|---|---|
| `components/common/primary-button.tsx` | New: `PrimaryButton`, `primaryButtonClass` |
| `components/layout/brand-logo.tsx`, `app/icon.svg` | New: logo and tab icon; `app/favicon.ico` deleted |
| `app/globals.css` | New variables only |
| `app/login/page.tsx`, `components/layout/{app-header,new-session-link}.tsx`, `components/finalize/finalize-dialog.tsx`, `components/session/new-session-form.tsx`, `components/recorder/recorder-panel.tsx` | Use the primary button |
| `components/utterances/utterance-list.tsx`, `components/session/workspace.tsx`, `lib/format.ts` | Recordings list |
| `app/sessions/page.tsx`, `components/history/{session-history,delete-session-dialog}.tsx`, `components/session/status-badge.tsx` | History page |

---

### Task 0: Baseline
- [ ] Run `npm ci` (the local `node_modules` lacks `@auth0/nextjs-auth0`, so the app does not start).
- [ ] Run `npm test -- --configLoader runner`, `npm run lint` and `npm run build`. Record the results; stop and report if anything already fails.
- [ ] Commit this plan and `docs/design/`: `docs: plan S6-UI1 visual refresh`.

### Task 1: Primary button
**Files:** create `components/common/primary-button.tsx`, `tests/primary-button.test.tsx`; modify `app/globals.css` and the button files listed above.

**Interfaces — produces:**
- `PrimaryButton(props: Omit<React.ComponentProps<typeof Button>, "variant" | "size">)`
- `primaryButtonClass(className?: string): string`, for `<Link>` and `<a>`
- CSS variables `--action: #1b3fae`, `--action-hover: #16348f`, exposed as Tailwind colours `action` and `action-hover`

- [ ] Write failing tests:
```tsx
it("uses the shared blue style and lets callers override the shape", () => {
  render(<PrimaryButton className="rounded-full">Lưu</PrimaryButton>);
  const classes = screen.getByRole("button", { name: "Lưu" }).className.split(" ");
  expect(classes).toEqual(expect.arrayContaining(["bg-action", "h-10", "rounded-full"]));
  expect(classes).not.toContain("bg-primary");
  expect(classes).not.toContain("rounded-[6px]");
});
it("does not fire while disabled", () => {
  const onClick = vi.fn();
  render(<PrimaryButton disabled onClick={onClick}>Lưu</PrimaryButton>);
  fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
  expect(onClick).not.toHaveBeenCalled();
});
it("gives links the same style", () => {
  expect(primaryButtonClass().split(" ")).toEqual(expect.arrayContaining(["bg-action", "h-10"]));
});
```
- [ ] Run them; expect failure (module missing). Implement on top of shadcn `Button`/`buttonVariants`, merging with `cn`; keep the focus ring and disabled style.
- [ ] Replace all eight default-variant uses: login link, header "Đăng nhập", header "Phiên mới", history "Phiên mới", finalize trigger, finalize confirm, new-session submit, recorder. Recorder keeps its current size and shape classes (80 px circle; 44 px pill). Give "Hủy" in the finalize dialog `min-h-10` so the pair lines up.
- [ ] Check that no filled default remains: `grep -rnE "<Button|buttonVariants\(" app components --include=*.tsx | grep -v components/ui/`; every remaining hit sets another variant (multi-line ones checked by eye).
- [ ] Run the full tests, lint and build. Commit: `feat(ui): add shared primary button`.

### Task 2: Logo
**Files:** create `components/layout/brand-logo.tsx`, `app/icon.svg`; modify `components/layout/app-header.tsx`, `tests/layout.test.tsx`; delete `app/favicon.ico`.

**Interfaces — produces:** `BrandLogo({ className }: { className?: string })`, an `aria-hidden` SVG with `data-slot="brand-logo"` using `currentColor`. The paths are those of `logo()` in `source/lib.js` (viewBox 32, stroke 2.4).

- [ ] Write a failing test in `layout.test.tsx`: the home link contains `[data-slot=brand-logo]`, and its accessible name is still exactly "Trợ lý báo cáo siêu âm tim".
- [ ] Replace the teal tile and `HeartPulse` with `BrandLogo` at 30 px in `text-action`. Add the same drawing in `#1b3fae` as `app/icon.svg`.
- [ ] Run the tests and build. Commit: `feat(ui): replace app logo`.

### Task 3: Recordings list
**Files:** modify `components/utterances/utterance-list.tsx`, `components/session/workspace.tsx`, `lib/format.ts`, `app/globals.css`; tests `utterance-list.test.tsx`, `workspace.test.tsx`.

**Interfaces — produces:** `formatDuration(ms: number): string` → `0:21`, `1:05`. `formatElapsed` (recording timer) is unchanged.

- [ ] Update the tests first:
  - Item title is `Lượt #1`; order is `["Lượt #3", "Lượt #2", "Lượt #1"]`; the duration for 12300 ms is `0:12`.
  - `queryByText("Đã nhận dạng")` and `queryByText("Mới nhất")` are null for a normal recording (replaces the "Mới nhất" test).
  - The play button's name is `Nghe lại lượt #2` with visible text "Nghe lại"; update `workspace.test.tsx` line 96. The report's own "Nghe lượt #n" buttons keep their names.
  - The active recording's `li` has `data-active="true"`; the others do not.
  - A failed and a silent recording still show "Lỗi nhận dạng" / "Có thể không có lời nói" and "Thử lại" where it applies.
  - A quote longer than one line is highlighted and its `mark` has no `whitespace-nowrap` class.
- [ ] Run them; expect failures on the changed strings.
- [ ] Restyle the items as cards with the Global Constraints values: title row (name, duration, arrow), transcript, then "Nghe lại" (blue, with play icon) and "Loại khỏi báo cáo" on one line. Return nothing from `Status` for a normal finished recording.
- [ ] In `workspace.tsx`, make the wrapper of the list the grey-blue panel, reaching the card's edges and bottom. Keep the sticky position, the scroll box and its `max-h`.
- [ ] Keep unchanged: independent collapse, auto-open and scroll to the amber quote, the audio player in the active card, exclude/include, retries, the empty state.
- [ ] Run the full tests, lint and build. Commit: `feat(ui): compact recordings list`.

### Task 4: History page
**Files:** modify `app/sessions/page.tsx`, `components/history/session-history.tsx`, `components/history/delete-session-dialog.tsx`, `components/session/status-badge.tsx`, `app/globals.css`; tests `session-history.test.tsx`, `status-badge.test.tsx`.

**Interfaces — changes:** `SessionHistory({ heading }: { heading?: React.ReactNode })` renders one top row: heading on the left; search box and "Phiên mới" on the right. The page passes the title and health indicator as `heading`. `StatusBadge` keeps its props.

- [ ] Update the tests first:
  - Column headers in order: Họ và tên, Ngày thực hiện, Lượt ghi âm, Trạng thái, Cập nhật lúc, Thao tác (screen-reader only).
  - The name links to the session, the code is in the same cell, and `queryByRole("link", { name: "Mở" })` is null.
  - "Phiên mới" links to `/sessions/new`, and it and the search box are present while loading, on error and with no results.
  - `StatusBadge` has `data-status` equal to its label for all three statuses.
- [ ] Top row: title 24 px bold; search box 340 × 40 px, 6 px radius, white, 1 px border `#cfd8dd`, icon on the left; it wraps below the title on narrow screens.
- [ ] Table: no card around it; header 44 px in secondary text; rows 66 px with a thin top line; name 16 px semibold with the 13 px code below; grey trash icon. It scrolls sideways inside its own container.
- [ ] Status pills (14 px radius, 13.5 px text): "Đã xuất" `#e9eefc`; "Nháp" outlined; "Đã sửa sau khi xuất" `#ffe9bf` with text `#5b3c00`.
- [ ] Keep unchanged: 300 ms search delay, paging, delete dialog, loading, empty and error states, all dates including the time in "Cập nhật lúc".
- [ ] Run the full tests, lint and build. Commit: `feat(ui): restyle session history`.

### Task 5: Visual check and docs
- [ ] Before/after screenshots with mocked API data at 1440 × 900 and 1024 × 768: exam page (idle, recording, value highlighted), finalize dialog, history, new session, login.
- [ ] Compare the report card before and after at both sizes: it must be pixel-identical. Fix any difference.
- [ ] Compare the button, list and logo with the proposal 1 image, and the table with proposal 2. Check keyboard focus is visible on the new button, cards and search box.
- [ ] Update docs: D91 in `DECISIONS.md` (decisions as CONFIRMED, the assumed list as ASSUMED) with a note that it replaces the D85 brand mark and the D87 table details; `SPEC.md` §2.1 and §2.3; `frontend/AGENTS.md` ("use `PrimaryButton` for primary actions, never the default `Button` variant"); `TASKS.md` (S6-UI1 in progress: loading, empty and error states and the paper form remain); `HANDOFF.md` with actual test output.
- [ ] Commit: `docs: record S6-UI1 visual refresh`. Pushing and opening a pull request wait for the user.

## Out of scope
The paper-form report, the connecting line, field tags on recordings, dark mode, and the layout of the login and new-session pages beyond their button.
