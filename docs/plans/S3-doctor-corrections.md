# S3 — Doctor corrections

**Status** · Proposed for review, 2026-12-20. Implementation starts after user approval.

**Outcome** · A doctor can correct any editable report field, compare a correction with later dictation, and exclude or retry a recording. Reopening the session shows the saved choices, their sources and any unresolved conflicts. An extraction finishing in the background cannot erase a correction.

**Example** · Two synthetic dictations give EF 62% and 58%. S2b displays 58% with “Lượt trước có giá trị khác” (D74). The doctor edits EF to 60% and sees “Đã lưu”. A later dictation gives 55%. The report keeps 60%, shows 55% beside it and offers “Nghe lượt #3”. The doctor keeps 60%. Reopening the session and dictating an unrelated measurement leave that decision settled.

## 1. Starting point and parallel work

The planning branch starts at `main` commit `2ef8d42`. It includes per-utterance extraction (D69), playback and section navigation (PR #16), and the [approved S2b plan](S2b-full-form.md). The in-progress `s2b-full-form` branch through `979ced9` adds the registry, typed report model and v2 extraction contract. Its generated field list contains 23 clinical keys. Treat S2b tasks 5–9 as dependencies to verify at integration.

| When | Work that can proceed | Integration boundary |
|---|---|---|
| After S3 approval, while S2b continues | Agree on request and response examples. Build the draft/save logic, isolated field editors and conflict controls against synthetic fixtures and mocked requests. | Use separate modules and tests. Let S2b own the registry, generated types, report rendering, rejection list and rebuild code until integration. |
| After S2b tasks 6–7 | Integrate manual protection, versioned writes and utterance actions with the typed rebuild and stored rejections. | Bring the integrated S2b changes into the S3 branch. Regenerate API types from FastAPI and replace mock-only shapes with generated types. |
| After S2b tasks 8–9 | Connect editors and recording actions to the existing workspace. | Reuse section navigation, field metadata, evidence playback and “Cần xem / Lịch sử”. Run the cross-flow tests below. |
| After the S2 production check and S3 offline checks | Run S3-QA1 on the deployed application with synthetic cases. | Record actual results before closing S3. |

Keep the report read-only in the running app until its writes are connected. Keep transcripts read-only (D23), exam date fixed, Section VI blank and signatures absent. S4 owns finalization, export and DOCX. S3 supplies the state S4 will check.

## 2. Decisions for review

These are **proposals**. Record approved choices in [DECISIONS.md](../DECISIONS.md) during implementation. Preserve the existing statuses of D24 and D75.

| Question | Recommended behavior |
|---|---|
| What does clearing a clinical field mean? | “Xóa giá trị” saves a protected manual blank with status `unrecorded`. “Không đánh giá” requires an explicit choice. “Dùng lại lời đọc” removes the manual override and rebuilds from eligible evidence, falling back to the configured method default or an unrecorded field. |
| When does a conflict open or reopen? | A manual edit settles the dictated evidence already represented in the version the doctor saw. A new, different eligible suggestion opens a conflict. Choosing either side or entering a replacement settles the current evidence. A new utterance with a different result can reopen it. A replay, reload or unrelated rebuild cannot. |
| How should simultaneous edits in two tabs behave? | On a stale write, preserve the local draft, fetch the latest server state and let the doctor compare before explicitly reapplying or discarding the draft. Never silently overwrite another tab. |
| What can be put back into the report? | Allow re-inclusion of a non-empty transcript, including an explicitly selected probable-silence result. Keep a blank transcript excluded. A failed ASR row can be excluded or retried when stored audio exists. Retrying an excluded recording preserves the exclusion. |

**Resolve the documentation mismatches first.** D74 in the approved S2b plan supersedes D40 for two dictated values. Align the outdated D40 sentence in [SAFETY.md](../SAFETY.md), F11 in [SPEC.md](../SPEC.md) and the demo in [IMPLEMENTATION_PLAN.md](../IMPLEMENTATION_PLAN.md) with the approved rule before coding. Replace the old S3-BE1 `discarded_stale` expectation with D69's per-utterance rebuild. A failed extraction leaves that utterance outside the basis while valid results can still advance the report.

## 3. Proposed API and data ownership

Use the existing session routes in [ARCHITECTURE.md §4](../ARCHITECTURE.md). The server owns source, evidence, warnings, conflict candidates, report version and utterance basis. Validate every operation against the session in the path. Return the existing `{code, message_vi}` error format with a session-scoped 404, a stale or ineligible action 409, or a validation 422.

| Operation under `/api/sessions/{id}` | Request | Successful response |
|---|---|---|
| `PATCH /report` | `{expected_version, changes[]}` | Updated `ReportOut` |
| `PATCH /utterances/{uid}` | `{included, expected_version}` | Updated `SessionDetail` including report and rejections |
| `POST /utterances/{uid}/retry` | Retry a failed ASR attempt on this existing recording | Updated `UtteranceOut` with the same ID and sequence |
| `POST /extract` | Existing D69 request after an eligible transcript becomes available | Existing `ExtractResponse` including partial progress |

The extra version check on inclusion is proposed because it changes the report's supporting evidence. Apply the toggle and rebuild from stored results atomically. If an included transcript still needs extraction, the frontend schedules the existing extraction flow once. The server still exposes the gap after a reload. A report edit alone never triggers ASR or extraction.

Example of a single atomic report save using synthetic values

```json
{
  "expected_version": 7,
  "changes": [
    {"op": "patient", "field": "referring_doctor", "value": "Bác sĩ giả lập"},
    {"op": "set", "field": "lvef", "value": 60, "unit": "%"},
    {"op": "note", "field": "lvef_note", "value": "Ghi chú giả lập"}
  ]
}
```

- Accept only a non-empty list of distinct, allowlisted targets. Use explicit `clear`, `not_assessed`, `restore_dictation` and `resolve` operations for clinical fields. A resolution chooses `keep_manual` or `use_dictation` from the locked version. A validated `set` supplies a replacement. Reject stale or missing choices and any client-supplied evidence or metadata.
- Validate Section I using the existing `SectionI` keys. Require name and code. In the same transaction synchronize `SessionRow.patient_name` and `patient_code` with the report so the header, history and reopened form agree. Exclude all patient fields and manual notes from provider calls.
- Use the S2b registry for finite numbers and canonical units, option codes, sets, allowed `detail`, text and ordered conclusions. Require explicit unit confirmation when a unit is missing. Preserve the combined `tricuspid_pulmonary_valve` row. Allow only Section III `<key>_note` text as manual-only notes (D42). Keep notes outside the extraction registry. Support older JSONB reports with missing keys, notes and conflict data.
- Replace `FieldValue.conflict: None` with a nullable list of typed dictated alternatives carrying value, unit, status, detail and exact evidence. Preserve original conversions and warnings for review. A manual field carries `source=manual` and empty evidence. Stored extraction results remain available for playback and rebuild. Guardrail rejections stay in the S2b notice and cannot become resolution choices.

## 4. Implementation checklist

### A. Editable controls and save behavior with mocks — S3-UI1

**Files** · `frontend/components/report-form/field-editor.tsx`, `frontend/lib/session/use-report-edits.ts`, `frontend/tests/field-editor.test.tsx`, `frontend/tests/use-report-edits.test.tsx` (new). Reuse existing shadcn/ui controls and the new-session validation rules.

- [ ] Start with tests for one number, one option and a delayed response. Keep drafts keyed by session and field, separate from the last acknowledged report. Only clear a draft when its own submitted revision succeeds.
- [ ] Keep the compact report layout. Edit in place, keeping “Nghe lượt #…” reachable. Give every control a Vietnamese label. Handle Section I, fixed-unit numbers with decimal comma or point, enum, checkbox set, detail, notes, long text and ordered conclusion lines. Preserve unrecorded and explicitly unassessed states.
- [ ] Save a changed text or numeric input on blur or Enter. Ignore Enter during IME composition and suppress duplicate blur saves. Commit select and checkbox changes immediately (D48). Send the whole typed field including detail so one control cannot erase its sibling. Let Space operate the focused control without starting the microphone.
- [ ] Serialize report writes per session using the last acknowledged version. Keep “Đang lưu…” visible while writes are pending. Show “Đã lưu” only after acknowledgement. Keep failed input visible with “Chưa lưu” and “Thử lại”. Separate these states from the extraction banner.

**Acceptance** · An unchanged blur sends zero requests. Enter followed by blur sends one. Two fast commits use successive versions. A late response cannot replace a newer draft. Switching sessions drops stale responses and keeps each session's values isolated.

### B. Save a correction atomically — S3-BE1

**Files under `backend/`** · `app/api/{schemas.py,routes/reports.py}`, `app/main.py`, `app/services/report_edits.py`, `app/domain/report.py`, `app/storage/repositories.py`. Test in `tests/api/test_report_edits.py`.

- [ ] Lock the report row in a short transaction, check `expected_version` and validate all changes before writing. Roll back the batch on any error. Increment the version once for a real state change. Preserve `utterance_basis`, exam date and export metadata on manual-only saves.
- [ ] Apply the source and blank rules above. Recompute applicable S2b warnings, including range and FS mismatch, without deriving measurements. A manual confirmation of an uncertain value is an explicit edit even if the number stays the same.
- [ ] Wire the route, regenerate OpenAPI and TypeScript types, and add `patchReport` to `frontend/lib/api/client.ts`. Reuse the API error envelope. Check that validation errors and logs contain no field values.

**Acceptance** · Test a successful mixed batch and reload, invalid last change with zero persisted edits, two requests for version 7 with exactly one winner, protected fields, invalid types and units, a legacy three-field session, and matching Section I values in detail and history.

### C. Rebuild and resolve conflicts — S3-BE1 and S3-UI2

**Files** · `backend/app/domain/{merge,report}.py`, `backend/app/services/{extraction,report_edits}.py`, `frontend/components/report-form/{report-panel,field-conflict}.tsx`. Extend rebuild, extraction, report-edit and report-panel tests.

- [ ] Compute the effective dictated result using S2b's existing per-type aggregation. Compare normalized values, status, units and detail. Compare sets without order and conclusions in order. Respect D74 for dictation-only changes. Keep the protected manual or default value visible when a differing suggestion needs review.
- [ ] To prevent recurring conflicts, persist the supporting utterance IDs already reviewed for each protected field in report JSONB, defaulting to an empty list for older reports. Derive them on the server from eligible stored results at edit or resolution time. Compare the current effective suggestion against that reviewed evidence. Remove conflicts when the suggestion matches or loses its support. Test re-inclusion of a previously reviewed utterance and a genuinely new differing utterance.
- [ ] After provider calls, lock and reload the latest report and current inclusion flags. Store results for excluded rows but omit them from the rebuild. A late provider failure must never replace a successfully stored result from another request. Keep provider calls outside database transactions.
- [ ] Show “Giá trị nhập tay” alongside “Giá trị từ lời đọc”, units, detail and playback. Offer “Giữ giá trị nhập tay”, “Dùng giá trị từ lời đọc” and inline replacement. Require explicit completion of missing units or ambiguous choices. Store the resolution as manual and clear the conflict only on acknowledgement.

**Acceptance** · Pause a mock extractor, commit a manual change, then release the extractor. Verify that the manual value survives and a different candidate creates one conflict with the correct quote. Resolve it, reload and rebuild. Repeat with extraction finishing first and require a 409 for the stale edit. Verify the example at the top of this plan.

### D. Change recording inclusion and recover failures — S3-BE2 and S3-UI2

**Files** · `backend/app/api/routes/utterances.py`, `backend/app/storage/audio_store.py`, `backend/app/services/extraction.py`, `frontend/components/utterances/utterance-list.tsx`, `frontend/lib/session/use-dictation-flow.ts`, `frontend/lib/api/client.ts`. Extend the corresponding API, audio-store and UI tests.

- [ ] Set the requested inclusion flag idempotently. Preserve the audio, transcript and stored result. Use the same lock order and rebuild path as extraction. Recompute evidence, warnings, conflicts, rejections, basis and version together. Excluding the sole source clears a dictated field. Earlier eligible evidence can resurface. Manual values and notes survive.
- [ ] Show “Loại khỏi báo cáo” or “Đưa lại vào báo cáo” on the relevant history row. Keep exclusion visible with the transcript collapsed. Preserve playback and scroll position. Refresh “Cần xem / Lịch sử” from current rejections.
- [ ] Distinguish retry paths. A failed upload retries the queued blob with the same sequence. Failed ASR retries stored audio through `ASRProvider`. A missing recording asks the doctor to record again. Failed extraction retries through `POST /extract` and retains successful progress.
- [ ] Add bounded server-side audio reads to `AudioStore` for local files and private S3. Share the existing ASR result and silence handling with upload. Claim a retry atomically, release the connection before storage and ASR work, and guard completion with an attempt ID. Persist a bounded retry lease in `asr_meta` so an interrupted retry can recover and a late attempt cannot overwrite a newer result. Preserve a concurrent exclusion. Only schedule extraction for an included, non-blank successful transcript.

**Acceptance** · Test cross-session IDs, repeated toggles, exclusion during extraction, re-inclusion with zero extra LLM calls for stored results, two simultaneous ASR retries, failure then success, expired attempt, silent result and missing audio. Verify one utterance ID and sequence throughout.

### E. Connect the session and handle stale versions — S3-UI1 and S3-UI2

**Files** · `frontend/components/session/workspace.tsx`, `frontend/components/report-form/report-panel.tsx`, `frontend/lib/session/{use-dictation-flow,use-report-edits}.ts`, `frontend/tests/{workspace,use-dictation-flow,use-report-edits}.test.tsx`.

- [ ] Use one acknowledged report per session. Route save, extraction, toggle and reload responses through the same version check. Ignore older reports. Keep local uploads and drafts when refreshing session rows. If a field changed on the server while being edited, present both values before submitting against a newer version.
- [ ] On 409 pause queued writes and show “Báo cáo đã thay đổi. Vui lòng kiểm tra lại.” Fetch the latest state, retain local edits and offer “Áp dụng lại” or “Bỏ thay đổi” per affected field. On a lost response, reconcile with the server before retrying. Keep the doctor informed if refresh fails.
- [ ] Derive incomplete coverage from both directions of the basis comparison plus pending and failed included rows. Keep “Báo cáo chưa cập nhật lượt nói mới nhất” and “Thử lại” for extraction failures. Manual editing stays available. Expose unsaved, stale and unresolved states for S4.

**Acceptance** · Exercise two tabs, failed saves, a response lost after commit, out-of-order extraction responses, a second edit during a save and navigation between sessions. Verify that an old response cannot reset the header, evidence or active draft.

### F. Verification and handoff — S3-QA1

Run focused tests for each task, then the full suites. Use a dedicated disposable PostgreSQL test database because the repository's fixtures truncate tables. Default checks use synthetic data and mock providers.

| Directory | Commands |
|---|---|
| `backend/` | `.venv/Scripts/python -m pytest -q`, `.venv/Scripts/python -m ruff check .`, `.venv/Scripts/python -m ruff format --check .` |
| `frontend/` | `npm.cmd run gen:api` after exporting the updated OpenAPI schema, `npm.cmd test -- --configLoader runner`, `npm.cmd run lint`, `npm.cmd run build` |

- [ ] Verify generated OpenAPI and field registry drift tests. Run Chrome and Edge at 1024 and 1280 px with synthetic fixtures. Check keyboard navigation, Space while editing, playback, autosave feedback and forced provider failures.
- [ ] On production, use a synthetic session to exercise the EF example, change Section I and a note, exclude and restore the sole evidence for another field, then reopen. Record expected versus actual behavior and counts. Keep provider failure injection in local mock tests.
- [ ] Update [TASKS.md](../TASKS.md), [HANDOFF.md](../../HANDOFF.md), [TESTING.md](../TESTING.md) and the approved decision entries. Report failed or unverified checks separately. Mark S3 complete only after S3-QA1 passes.

**Implementation assumptions** · Existing JSONB can hold optional notes, reviewed evidence IDs and retry metadata. Confirm compatibility with historical sessions and the deployed reader before rollout. Plan a compatible reader release first if older code rejects non-null conflicts. No new dependency is expected. Keep the reference template untouched and keep logs limited to IDs, counts, timings and error codes.
