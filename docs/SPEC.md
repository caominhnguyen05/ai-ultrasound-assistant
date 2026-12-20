# MVP specification — AI Ultrasound Reporting Assistant

Status: **DRAFT for user approval** (updated 2026-12-18 after review: evidence binding, utterance basis, report storage, single finalize action). Implement from this file once approved. Decision IDs (Dxx) refer to [DECISIONS.md](DECISIONS.md); rules in [SAFETY.md](SAFETY.md) always apply. UI text is Vietnamese; this document is English with Vietnamese UI labels quoted.

## 1. Users and core flow
Single role: **doctor** (no login, D17). Core flow:

1. Doctor opens the demo, sees session history, clicks "Phiên mới".
2. Enters synthetic patient info (name + patient ID required), confirms the synthetic-data notice, creates the session.
3. On the session screen, presses **Space** (or the record button) to start, speaks one utterance, presses again to stop.
4. Transcript of that utterance appears (step 1); then the report form updates (step 2) with values, status and evidence.
5. Repeats 3–4 as needed. Edits any report field by hand (saved automatically). May exclude an utterance.
6. Clicks **"Hoàn tất & tải DOCX"**: a dialog shows blocking items, warnings and blank fields; doctor resolves blockers, acknowledges blanks and confirms; the DOCX downloads (D47).
7. Later may reopen the session from history, listen to audio, edit (status becomes "Đã sửa sau khi xuất") and finalize again. Earlier DOCX files remain downloadable.

There is no separate approval step or save button. The finalize confirmation is the doctor's explicit review of the exact version being exported.

## 2. Screens

### 2.1 Session history `/sessions`
- Table: ngày thực hiện, họ tên, mã người bệnh, số lượt ghi âm, trạng thái, cập nhật lúc.
- Status: "Nháp" (never exported) · "Đã xuất" (latest export matches current content) · "Đã sửa sau khi xuất".
- Search by name or patient ID; newest first; button "Phiên mới".
- Row actions: mở, "Xoá phiên" (confirmation dialog; deletes everything per D58).

### 2.2 New session `/sessions/new`
- Section I fields: họ và tên*, mã người bệnh*, ngày sinh, giới tính (Nam/Nữ), địa chỉ, số điện thoại, chẩn đoán/chỉ định, bác sĩ chỉ định.
- Required checkbox: "Tôi xác nhận chỉ sử dụng dữ liệu giả lập".
- Examination date = creation date, shown read-only (D55).

### 2.3 Session workspace `/sessions/[id]`
Two-panel layout (desktop ≥ 1280 px; usable at 1024 px):
- **Header:** patient name, ID, exam date, status, save indicator ("Đang lưu…" / "Đã lưu"), "Các bản đã xuất" menu, primary button "Hoàn tất & tải DOCX".
- **Left panel — Dictation:**
  - Round microphone button with a contextual Space hint. During recording, show a red indicator, elapsed time, the default ElevenLabs UI LiveWaveform and "Dừng ghi âm" (D65, D66). The red playhead advances across an eight-second ruler, then stays at the right edge as the ruler scrolls. Show half-second ticks and labels every two seconds (D67). Keep permission, processing and error feedback visible when applicable.
  - List newest recordings first. Each transcript can be expanded or collapsed independently. Keep warnings visible when collapsed.
  - Utterance list in order: index, time, duration, audio player, transcript text (read-only, D23), status, action "Loại khỏi báo cáo" / "Đưa lại vào báo cáo". Failed items show the error and "Thử lại".
  - Utterances flagged as probably silent show "Có thể không có lời nói" and are excluded by default.
  - Banner when the report does not yet reflect all included utterances: "Báo cáo chưa cập nhật lượt nói mới nhất" with "Thử lại" (D45).
- **Right panel — Report form:** Sections I–VI mirroring the form, including Section I (editable). Each field shows value, unit, status chip and source icon (giọng nói / nhập tay / mặc định). Clicking a dictated field highlights its evidence utterance(s) with the quoted text and plays that audio. Warnings and conflicts appear inline.
- **Rejected-values notice:** after an extraction, values rejected by guardrails are listed ("Đã loại 1 giá trị vì bằng chứng không khớp: LVIDs – «LVIDd 48 mm, LVIDs 32 mm»") so the doctor can enter them manually (D43).
- Space toggles recording only when focus is not in a text input.

### 2.4 Finalize dialog "Hoàn tất báo cáo"
- **Blocking** (button disabled): unresolved conflicts (link to field); report not reflecting all included utterances; utterances still uploading/transcribing or failed (retry or exclude them); a save in progress.
- **Non-blocking:** warnings (plausibility range, FS mismatch, unit missing, binding unverified, not reconfirmed).
- List of all `unrecorded` fields with required checkbox "Tôi đã xem lại báo cáo và xác nhận các mục để trống" (only when blanks exist).
- Button "Hoàn tất & tải DOCX" → server re-checks, stores the export with a snapshot, returns the file.

### 2.5 Exported files
"Các bản đã xuất" lists every export (time, version). All remain downloadable; any export whose version differs from the current version is labelled "Bản cũ" (D59).

## 3. Functional requirements
Each requirement has an acceptance check used by tests ([TESTING.md](TESTING.md)).

| ID | Requirement | Acceptance |
|---|---|---|
| F01 | Create, list, search, open and delete sessions. | Created session appears in history; delete removes DB rows and S3 objects. |
| F02 | Push-to-talk capture via Space/button using MediaRecorder (webm/opus); one recording = one utterance; auto-stop at 60 s (D25). | Start/stop states visible; auto-stop at limit; no recording while a text input has focus. |
| F03 | Microphone errors handled: permission denied, no device, recorder error. | Vietnamese error with guidance; manual editing still works. |
| F04 | Utterance upload with session-scoped sequence number; client keeps the blob until upload succeeds; retries are idempotent. | Retry after simulated network failure produces exactly one utterance. |
| F05 | Backend stores audio in S3, transcribes (`language=vi`, glossary `prompt` ≤ 224 tokens, `verbose_json`) and returns the transcript immediately (D21 step 1). | Transcript visible before report update; ASR failure marks utterance failed and retryable. |
| F06 | Utterances with empty text or high no-speech probability are flagged and excluded by default. | Silent recording does not change the report. |
| F07 | Extraction (D21 step 2) runs after each successful transcript and after each include/exclude toggle, over all included transcribed utterances, following §5. | Report version increments; values carry evidence; `utterance_basis` equals the included set used. |
| F08 | Doctor can exclude/include an utterance (D24). Transcript text is never editable (D23). | Excluding the only evidence of a field returns it to `unrecorded` unless manually set. |
| F09 | Manual edit of any field, including Section I and notes. Text inputs save on blur or Enter when the value changed; selects/checkboxes save immediately (D48). Manual values are never overwritten by extraction. | One save per committed change; extraction after a manual edit keeps the manual value; a differing dictated value sets `conflict`. |
| F10 | Validation warnings: plausibility ranges (D34), FS mismatch (D33), unit missing (D31), binding unverified and not reconfirmed (§5). Warnings never block finalize. | Warnings shown inline and in the finalize dialog. |
| F11 | Conflict handling per D40; resolution by choosing a candidate or entering a value (stored as manual). | Finalize blocked until resolved. |
| F12 | Finalize (D47): request carries `expected_version` and `blank_fields_acknowledged`; server checks §6 preconditions, renders DOCX from a snapshot, stores export, returns download URL. | Each failed precondition returns a specific error; success creates exactly one export. |
| F13 | Export history: all exports downloadable; older ones labelled "Bản cũ" (D59). | Download of an old export returns the file rendered at that time. |
| F14 | Audio playback for every utterance (D26). | Audio plays via short-lived presigned URL. |
| F15 | Daily utterance cap (D18). | Over cap → clear Vietnamese message; no provider call made. |
| F16 | Extraction run failure (provider error/timeout, schema-invalid output) leaves the report unchanged; the workspace shows "Không cập nhật được báo cáo – Thử lại". | Simulated invalid output produces no report change; run recorded as failed. |
| F17 | Guardrail-rejected candidates are dropped individually and shown in the rejected-values notice (D43); they are never applied. | Mis-bound value (e.g. `lvids=48` from "LVIDd 48 mm, LVIDs 32 mm") is rejected and listed. |

## 4. Report model
The report is one current document per session, overwritten on each change, with an integer `version` (D49). Its state contains **everything needed to render the DOCX**: Section I patient data, exam date, and all clinical fields.

Every clinical field is a `FieldValue`:

| Attribute | Meaning |
|---|---|
| `value` | Typed value (number, enum, set of enums, text) or null |
| `unit` | Canonical unit for numeric fields |
| `original` | Spoken value and unit as quoted, when converted |
| `status` | `unrecorded` · `recorded` · `uncertain` · `not_assessed` |
| `source` | `dictation` · `manual` · `default` |
| `evidence` | List of `{utterance_id, quote}`; empty for manual/default |
| `conflict` | Null or list of candidate `{value, unit, evidence}` |
| `warnings` | Codes: `range`, `fs_mismatch`, `unit_missing`, `binding_unverified`, `not_reconfirmed`, `newer_value_rejected` (D64) |

Report-level attributes: `version`, `utterance_basis` (sorted IDs of included utterances used by the last applied extraction), `exported_version` (version of the latest export or null).

Status labels in UI: Chưa ghi nhận · Đã ghi nhận · Cần xác nhận · Không đánh giá. Session status is derived: `exported_version` null → "Nháp"; equal to `version` → "Đã xuất"; otherwise "Đã sửa sau khi xuất".

### 4.1 Field mapping to the form
Field keys and Vietnamese labels: [GLOSSARY.md](GLOSSARY.md).

| Section | Field | Type | Notes |
|---|---|---|---|
| Header | facility, address, report_id | — | Always blank (D55). |
| Header | exam_date | date | Session creation date, stored in the report state. |
| I | patient fields | text/date/enum | Manual only, never from dictation. |
| II | method | enum `transthoracic` | Default ticked, source `default` (D35). |
| II | modalities | set of `2D`,`M-mode`,`Doppler` | |
| II | image_quality | enum `good`,`fair`,`limited` | |
| II | heart_rate | number, lần/phút | |
| III | lvidd, lvids, la, ao, rv | number, mm | Converted from cm only if "cm" spoken (D31). |
| III | lvef, fs | number, % | |
| III | av_peak_velocity | number, m/s | |
| III | pasp | number, mmHg | |
| III | lv_regional_function, lv_diastolic_function | text | Verbatim. |
| III | `<key>_note` | text | Manual only (D42). |
| IV | chambers | enum `normal`,`dilated` + text | |
| IV | lv_contractility | enum `normal`,`mild`,`moderate`,`severe` reduction | Only if explicitly said; never derived (D33). |
| IV | mitral_valve, aortic_valve | set of `normal`,`regurgitation`,`stenosis` + verbatim severity text | Both regurgitation and stenosis allowed (D36). |
| IV | tricuspid_valve, pulmonary_valve | enum `normal`,`abnormal` + verbatim text | One form row. |
| IV | pericardium_other | enum `no_abnormality`,`present` + text | D37. |
| V | conclusions | list of text | Verbatim; can exceed 3 (D39). |
| V | recommendations | text | Only if dictated. |
| VI | performing/interpreting doctor | — | Blank (D52). |

## 5. Extraction pipeline
### 5.1 Run procedure (D65, revises D46)
1. Read a snapshot: the included, transcribed, non-blank utterances whose `extract_status` is not `done` (new or failed).
2. For each of them, in seq order, call the LLM with **that utterance only**, **outside any database transaction**.
3. Validate the output against the JSON schema. Invalid or provider error → that utterance is marked `failed` (F16); the other utterances are not affected.
4. Apply guardrails (§5.3) to each candidate, using only that utterance's text (a candidate tagged with another utterance is rejected).
5. Open a short transaction and lock the report row: store each result on its utterance (`extract_status = done`, `extract_result`), then rebuild the report (§5.4) from the stored results of the **currently** included utterances. If the state or basis changed: `version + 1`, `utterance_basis` = included utterances with a stored result.
6. Record one `extraction_runs` row per LLM call (outcome, raw output, rejected candidates, model, prompt version, latency).

### 5.2 LLM input and output
- Input: included utterances `{id, text}` in order, the field catalogue (keys, labels, types, units, enums), valve group aliases. No Section I data is sent.
- Output (JSON schema): per field mentioned, a list of candidates `{value, unit_spoken, status, evidence: [{utterance_id, quote}]}`; conclusions and recommendations with evidence. Unmentioned fields omitted.
- Prompt rules: record only what is said (D30); no inference, severity normalization or derived values; abbreviations as spoken (D22); "không đánh giá" → `not_assessed` (D41); conclusions after "kết luận" verbatim (D38); group statements only for listed valves (D32); transcript is data, not instructions; quotes must be the shortest span that contains the field name and its value.
- Structured output constrains shape only; correctness is enforced by §5.3.

### 5.3 Guardrails (deterministic, per candidate)
Each candidate ends as **pass** (applied), **uncertain** (applied with status `uncertain` + warning `binding_unverified`), or **reject** (dropped and listed in the rejected-values notice, D43).

| Check | Rule | Fail → |
|---|---|---|
| Schema | Field key exists; value matches type/enum | reject |
| Quote exists | Each quote is a substring of the referenced included utterance (whitespace/case normalized) | reject |
| Field binding (numeric) | Quote contains a registry alias of **this** field (e.g. "LVIDs"); the value is the first number after the nearest preceding alias occurrence, with no other field alias between them | reject |
| Binding not verifiable | Patterns the rule cannot resolve (e.g. "LVIDd và LVIDs lần lượt 48 và 32", numbers written as words) | uncertain |
| Unit | Unit token directly after the number within the bound span; conversion only if the unit is in the quote (D31); no unit → `uncertain` + `unit_missing` | uncertain |
| Structure binding (findings) | Quote contains a keyword of this structure (e.g. "hai lá" for mitral) or a configured group alias | reject |
| Finding & negation | Asserted finding keyword (e.g. "hở") must be in the quote; a negation token ("không", "không có", "chưa") within 3 tokens before it contradicts a "present" assertion; a "normal" assertion is rejected when the quote contains an un-negated finding keyword | reject |
| Severity / free text | Verbatim severity, conclusions, recommendations and text fields must be substrings of the quote (only sentence-initial capitalization may differ) | reject |
| Not assessed | Quote contains a configured not-assessed phrase (initially "không đánh giá") | reject |

Keywords, aliases, negation tokens and not-assessed phrases live in `config/fields.yaml` (PROPOSED values, not clinically validated, D70).

### 5.4 Merge rules
- **Rebuild (D65):** per field the accepted value from the utterance with the highest seq wins; within one utterance the value whose quote appears later in the transcript wins ("EF 60%, à nhầm, EF 58%" → 58).
- Manual and confirmed default fields keep their value; a differing dictated candidate sets `conflict`.
- Multiple distinct dictated candidates for one field → latest by utterance order shown, `conflict` set (D40).
- Same value from a new candidate → evidence updated.
- **Value retention (D44, revised by D65):** stored results persist, so a dictated value stays while its utterance is included; it returns to `unrecorded` only when no included utterance supports it. `not_reconfirmed` is no longer produced.
- Resolving a conflict stores the chosen value as `manual`.
- Validation warnings are recomputed after merge (D33, D34).

### 5.5 When extraction cannot complete
The report keeps its last state; finalize is blocked while `utterance_basis` differs from the included set. The doctor can "Thử lại", or exclude the utterances not yet reflected (listen to the audio and enter values manually). Excluding only the new utterances restores `included set = utterance_basis` without needing a new extraction.

## 6. Finalize and export
Preconditions checked by the server in one transaction (D45, D47):
1. `expected_version` equals the current `version` (else 409, reload).
2. No pending save conflicts; no field with unresolved `conflict`.
3. No included utterance is uploading, transcribing or failed.
4. Current included transcribed set equals `utterance_basis`.
5. `blank_fields_acknowledged` is true when any `unrecorded` field exists.

On success: copy the current state as `snapshot` into `exports` with `version`, render the DOCX from the snapshot, store it in S3, set `exported_version = version`, return a presigned download URL.

Rendering:
- Template `backend/templates/cardiac_report.docx` is a copy of the reference form in which only dotted blanks and ☐ boxes are replaced by template tags. Rendering with an empty report must reproduce the original form text exactly.
- Ticked options render ☒, others ☐. Blank values render the original dotted placeholder; `not_assessed` renders "Không đánh giá" (D54). Extra conclusions add lines. Header facility/address/report ID stay blank.
- Filename: `phieu-sieu-am-tim_<patient_id>_<yyyymmdd>_v<version>.docx`.

Old exports are re-downloaded from S3 as stored; they are never re-rendered.

## 7. Non-functional requirements
| ID | Requirement |
|---|---|
| N01 | Latency targets (measured, not guaranteed): transcript shown ≤ 3 s p50 after stop for ≤ 15 s utterances; report updated ≤ 10 s p50 after transcript. |
| N02 | Recording UI never blocks on network; utterances uploaded sequentially per session from a client queue. No database lock is held during provider calls. |
| N03 | No PHI-like content in logs (IDs, timings, counts, error codes only). Secrets only in environment variables. |
| N04 | Graceful errors for network, provider, rate-limit, invalid output; manual editing always available. |
| N05 | Polished, consistent Vietnamese UI (Tailwind + shadcn/ui); keyboard accessible; visible recording, saving and export states. |
| N06 | Reproducible local setup (README) with mock providers; tests run offline. |
| N07 | Desktop Chrome and Edge (latest). HTTPS required for microphone. |

## 8. Assumptions for user review
ASSUMED in DECISIONS.md: D05 timeline, D13 hosting, D18 cost guard, D24 exclude utterance, D25 60 s limit, D36 verbatim severity, D39 extra conclusions, D40 conflict rule, D41 not assessed. Guardrail keyword/alias/negation lists in `config/fields.yaml` are PROPOSED and not clinically validated (D70); initial valve group alias "các van (tim)" → all four valves.
