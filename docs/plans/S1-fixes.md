# S1 fixes after the browser check — plan

Status: PROPOSED (awaiting user approval). Findings come from the user's real-microphone check in Chrome on production (2026-12-19), see HANDOFF.

## Problems observed
1. **Guardrail too strict:** `LVIDD48mm, LVIDS32mm, EF62%` (name stuck to the number) and `LV-IDD 48mm`, `LVID-D 48mm`, `LVID-S 30mm` (hyphen inside the name) are rejected with `binding_unverified`-style "not bound", although Whisper and the LLM were right.
2. **Silent stale value:** utterance #11 said LVIDs 30 but it was rejected; the report still shows LVIDs 32 (from #9) as "Đã ghi nhận". The only hint is one line in the rejected notice.
3. **LLM omission with several utterances:** with all utterances in one call the LLM sometimes returns no candidate for a later utterance (EF 32 in #5), 3/3 local runs.
4. **No feedback while the report updates:** after a recording the report looks final but is still being updated (10–30 s).
5. **List order:** newest utterance is at the bottom; the doctor wants newest first with a "Mới nhất" tag.
6. **Rejected notice is confusing:** the same value appears several times with no hint of which utterance it came from.

Out of scope here (candidates for S2): per-utterance extraction, LLM correction of misheard field names as `uncertain` (`inferred` bindings, D43), aliases for Whisper errors (decided: none), range warnings, recordings longer than 60 s.

## Decisions to record (ASSUMED until the user confirms)
- **D63:** Guardrail alias matching ignores a hyphen inside a field name (`LVID-D`, `LV-IDD`) and accepts digits directly after the name (`LVIDD48`); the name must still not touch a letter on either side (`EFX62`, `SEF 62` stay rejected). Spaces inside names are not ignored.
- **D64:** New field warning `newer_value_rejected`: when the winning accepted value comes from utterance seq *s* and an utterance with seq > *s* has a rejected candidate for the same field, the field keeps its value, gets this warning, and the UI shows "Cần kiểm tra" with the reason "Lượt #n có giá trị khác bị loại". Recomputed on every applied run. Add the code to SPEC §5 warnings list.

## Tasks (TDD; each test seen failing first)
**Backend — PR A (`s1-extraction-fixes`)**
- **F1 Alias matching** (`backend/app/ai/guardrails.py`, `_alias_spans`): regex allows an optional `-` between alias characters; right boundary becomes "not followed by a letter or underscore" (digits allowed). Tests in `tests/unit/test_guardrails.py`: accept `LVIDD48mm, LVIDS32mm, EF62%.`, `LV-IDD 48mm`, `LVID-D 48mm, LVID-S 30mm, EF 67%.`; still reject `EFX62`, `SEF 62`, `LVIDX 32mm`, and a number bound to the wrong field.
- **F2 `newer_value_rejected`** (`backend/app/domain/merge.py`, `backend/app/services/extraction.py`): `merge_accepted` also receives the rejected candidates and seq map. Tests in `tests/unit/test_merge.py` (warning set; not set when the rejected one is older; cleared on a later clean run; manual fields untouched) and one API test in `tests/api/test_extraction.py` (utterance 1 accepted, utterance 2 rejected → warning present, value unchanged). Update SPEC §5, DECISIONS (D63, D64).
- **F3 Extraction prompt** (`backend/app/ai/prompts/extract_v1.md` → keep file, bump `PROMPT_VERSION` to `extract_v2`): "Read every utterance. Return every spoken value from every utterance, even if the same field appears more than once with different values." Mock extractor and unit tests unchanged. Real check `tests/real/test_extractor_real.py`: inline transcripts of the browser check (#1–#7, #9, #11; not #8/#10, which contain personal talk), 3 runs each; pass when every utterance that contains a measurement yields a candidate in 3/3 runs. Report the actual counts, whatever they are.

**Frontend — PR B (`s1-ui-feedback`)**
- **F4 Loading state** (`report-panel.tsx`, `workspace.tsx`): `ReportPanel` gets `busy` (= `flow.stage !== "idle"`). While busy: a `role="status"` line "Đang cập nhật báo cáo…" with a spinner at the top of the report, fields dimmed and `aria-busy="true"`, existing values stay visible. Tests: status shown when busy, hidden when idle; stale-retry alert unchanged.
- **F5 Order and tag** (`utterance-list.tsx`): rows rendered newest first (#10, #9, #8…); the row with the highest seq shows a "Mới nhất" badge on the right (third grid column); the list scrolls to the top when a row is added (replaces the scroll-to-bottom from PR #7). Tests: render order for seq 1..3, badge only on seq 3, `scrollTop` 0 after adding.
- **F6 Warnings and rejected notice** (`report-panel.tsx`): field with `newer_value_rejected` shows a "Cần kiểm tra" badge and the reason text; each rejected line shows "Lượt #n" (from `seqById`). Tests for both; labels in `lib/session/labels.ts`.

## Verification
- Backend: `pytest -q`, `ruff check`, `ruff format --check`, OpenAPI drift test; real extractor run as described (counts reported).
- Frontend: `npm test` (clear `.next` and `node_modules/.vite` first; rerun if the first run fails), `npm run lint`, `npm run build`.
- Production: after both PRs deploy, the user repeats the Chrome check (recording ≥ 3 utterances including a hyphenated and a stuck-together spelling); I re-check the five fixture clips through the API.

## Order and risks
PR A first (backend), then PR B. If F3's real runs still omit values, stop and propose per-utterance extraction instead of tuning the prompt further. Risk: F1 widens matching slightly; the negative tests above are the guard. Frontend changes are verified in jsdom only; layout needs the user's browser check.
