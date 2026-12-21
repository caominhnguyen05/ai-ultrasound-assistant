# S4-BE1 — DOCX template and renderer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

Status: IMPLEMENTED on `s4-docx-template-renderer` on 2026-12-21. Word layout QA follows in S4-QA1.

**Goal:** Produce `backend/templates/cardiac_report.docx` (the reference form with only blanks and ☐ boxes turned into tags) and a pure function that renders a `ReportState` into DOCX bytes. Rendering an empty report reproduces the original form text exactly.

**Architecture:** A one-off, repeatable script derives the tagged template from `docs/templates/ultrasound_report_template.docx` (never modified). The renderer opens the template as a zip, substitutes tags in `word/document.xml` in a single regex pass and copies every other part byte for byte. It uses only the standard library. It touches no database, S3 or HTTP; `POST /finalize`, snapshots, S3 upload and the filename belong to S4-BE2.

**Tech Stack:** Python 3.12 standard library (`zipfile`, `re`, `xml.sax.saxutils`, `xml.etree`), Pydantic models already in `app/domain`, pytest.

**Spec:** `docs/SPEC.md` §4 (report model) and §6 "Rendering"; `docs/GLOSSARY.md`; `docs/DECISIONS.md` D35, D39, D54; `docs/ARCHITECTURE.md` (`export/docx_renderer.py`, `templates/`, "DOCX placeholders break layout"). Template: `docs/templates/ultrasound_report_template.docx` (read only).

## Decisions this plan needs from the user
D82 records the rendering defaults. D76–D78 cover S3 and D79–D81 cover S2b changes.

- **D82 (ASSUMED): export value rules.** All are defaults the user may change.
  1. Numbers print as stored, with a dot as decimal separator like the screen (`String(value)` in the UI), rounded to 6 decimals with trailing zeros removed (`46.0` → `46`, `46.5` → `46.5`).
  2. `not_assessed` (D54): number/text rows print "Không đánh giá" in the value cell. Enum/set rows leave every box ☐ and append "Không đánh giá" at the end of the cell.
  3. `uncertain` prints the value like `recorded`, without a marker. The doctor accepted the exact version in the finalize dialog (D47).
  4. The "Ghi chú / tham chiếu" column prints the doctor's Section III note (`notes["<key>_note"]`, D42) and otherwise stays as the original dots: no reference ranges are invented and warnings are not exported. (Changed in review 2026-12-21; tag `{{note:KEY:N}}`.)
  5. `birth_date`: an ISO string (`YYYY-MM-DD`) prints `dd/mm/yyyy`; any other string prints as stored. A blank value keeps the original dots.
  6. Header facility, address, report ID, and the Section VI "Họ tên" blanks stay as dotted blanks (spec §6; no signatures).
  7. Empty or whitespace-only strings count as blank. The "Giãn (ghi rõ)", "Mức độ/nhận xét" and "Có:" details print whenever text exists, even when no box is ticked.
  8. Conclusions: lines 1–3 always exist (`N. ....` when empty); each further conclusion adds a line `N. text` (D39). Recommendations fill "Đề nghị / khuyến nghị (nếu có):".
- **Open question (no decision needed unless the user objects): no new dependency.** `python-docx`/`docxtpl` would pull in `lxml` and `jinja2`. The template is simple (every blank is a single run in a single `w:t`, no fields or content controls), so standard-library substitution is enough.

## Global Constraints
- Synthetic data only. Never modify `docs/templates/ultrasound_report_template.docx`. Logs contain no field values or patient fields; the renderer logs nothing.
- Record only what the doctor said: the renderer prints stored values and nothing else. No derived, default or invented text (except the D35 method default already stored in the state).
- Fail closed: an option code the registry does not know, a template tag the registry does not know, or malformed output raises `ExportError`. It never prints a partial or guessed value.
- Ticked options print `☒`, others `☐`; blank values keep the original dotted placeholder (D54).
- Code, tags and tests are English; document text stays Vietnamese exactly as in the template.
- No new dependency, no DB migration, no new endpoint, no change to `frontend/openapi.json`.
- Run backend tools from `backend/` with the repo's venv: `.venv/Scripts/python -m pytest`, `.venv/Scripts/python -m ruff check .`, `.venv/Scripts/python -m ruff format --check .`. Run scripts with `PYTHONUTF8=1`.

## Review Focus
1. **Doctor text that looks like markup or a tag** (`<`, `&`, `{{val:lvidd:16}}` inside a detail or conclusion): must print literally, escaped, and must not be expanded again. Test: `test_markup_and_tag_syntax_in_values_print_literally` (Task 3).
2. **Conclusion counts 0, 3 and 5, and a whitespace-only conclusion:** empty keeps `N. ....`; five adds two lines; whitespace-only counts as blank. Test: `test_conclusion_line_counts` (Task 3).
3. **Reports created before S2b have only 3 field keys:** missing keys render blank, and unknown option codes raise. Tests: `test_missing_field_keys_render_blank`, `test_unknown_option_code_raises` (Task 3).
4. **`not_assessed` on every row kind** (number, text, enum, set): "Không đánh giá" appears once, boxes stay ☐. Test: `test_not_assessed_each_field_kind` (Task 3).
5. **A registry field without a tag** would be silently missing from the DOCX: every registry key must be tagged in the template. Test: `test_every_registry_field_is_tagged` (Task 1). Float artifacts such as `4.800000000000001` must print `4.8`. Test: `test_number_formatting` (Task 3).

---

## Tag grammar (decided here; used by Tasks 1–3)
Tags are `{{kind:arg[:arg]}}` inside `w:t` text. `N` is the number of dots of the original blank, so a blank value renders `"." * N`.

| Tag | Renders |
|---|---|
| `{{box:KEY:CODE}}` | `☒` if field `KEY` is `status` recorded/uncertain and its value is `CODE` (enum) or contains `CODE` (set); else `☐` |
| `{{val:KEY:N}}` | number, text or a `Không đánh giá` value of field `KEY`; blank → N dots |
| `{{detail:KEY:N}}` | `detail` of field `KEY`; blank → N dots |
| `{{na:KEY}}` | `  Không đánh giá` (two leading spaces) when field `KEY` is `not_assessed`; else empty. Appended to the end of every enum/set cell |
| `{{s1:NAME:N}}` | `section_i.NAME` (`patient_name`, `patient_code`, `address`, `phone`, `indication`, `referring_doctor`); blank → N dots |
| `{{sex:Nam}}`, `{{sex:Nữ}}` | `☒` when `section_i.sex` equals the label, else `☐` |
| `{{date:exam_date}}`, `{{date:birth_date}}` | `dd/mm/yyyy`; blank birth date → `........../........../..........` |
| `{{concl:I:N}}` (I = 1, 2, 3; the table in Task 1 writes `{{concl:I}}` and the builder adds `:N`) | the I-th conclusion; blank → N dots |
| `{{concl:extra}}` | placed between `</w:t>` and the next `<w:br/>`; renders nothing, or `<w:br/><w:t>4. text</w:t>` per further conclusion |

The builder (Task 1) writes `N` from the length of the original dot run it replaces, so the counts cannot drift from the template.

## File structure
- Create `backend/scripts/build_template.py`: derives the tagged template from the original (one responsibility: template generation).
- Create `backend/templates/cardiac_report.docx`: generated output, committed.
- Create `backend/app/export/__init__.py`, `backend/app/export/docx_renderer.py`: tag parsing, value formatting, zip handling.
- Create `backend/tests/golden/__init__.py`, `docx_text.py` (text extraction helper), `test_template.py`, `test_empty_render.py`, `test_filled_render.py`.
- Modify `backend/Dockerfile` (add `COPY templates ./templates`; the image currently copies only `app`, `config`, `alembic`).
- Modify `docs/DECISIONS.md` (D82), `docs/ARCHITECTURE.md` (add `scripts/build_template.py`), `docs/TASKS.md`, `HANDOFF.md`.

---

### Task 1: Tagged template and builder script

**Files:**
- Create: `backend/scripts/build_template.py`, `backend/templates/cardiac_report.docx`
- Create: `backend/tests/golden/__init__.py`, `backend/tests/golden/docx_text.py`, `backend/tests/golden/test_template.py`

**Interfaces:**
- Produces: `paragraph_texts(docx: bytes) -> list[str]` in `tests/golden/docx_text.py`. It walks `word/document.xml` in document order (including table cells) and returns one string per `w:p`, joining `w:t` text, `w:br` as `"\n"` and `w:tab` as `"\t"`. Tasks 2–3 use it on the original and on rendered files.
- Produces: `build_template(original: Path, target: Path) -> None` in `scripts/build_template.py`; the CLI runs it for `docs/templates/ultrasound_report_template.docx` → `backend/templates/cardiac_report.docx`.
- Produces: the tag grammar above, as present in the template file.

**Edits.** Tables are numbered in document order (0 header, 1 Section I, 2 Section II, 3 Section III, 4 Section IV, 5 Section V, 6 Section VI), rows and cells from 0. The builder replaces text node by node: for each listed cell it replaces the `w:t` text with the tagged text below. In the tagged text, `☐` stays only where shown as a tag, and each `{{…}}` that needs `N` is filled from the dot run it replaces, in order of appearance (`\.{4,}`, the date pattern `\.{10}/\.{10}/\.{10}` is replaced whole). It asserts that the original cell text matches the expected shape, that the counts of boxes and dot runs equal the counts of tags, and raises on any mismatch.

| Cell (table, row, cell) | Tagged text |
|---|---|
| 0, 1, 1 | `Ngày thực hiện: {{date:exam_date}}` |
| 1, 0, 1 / 1, 0, 3 | `{{s1:patient_name}}` / `{{s1:patient_code}}` |
| 1, 1, 1 / 1, 1, 3 | `{{date:birth_date}}` / `{{sex:Nam}} Nam   {{sex:Nữ}} Nữ` |
| 1, 2, 1 / 1, 2, 3 | `{{s1:address}}` / `{{s1:phone}}` |
| 1, 3, 1 / 1, 3, 3 | `{{s1:indication}}` / `{{s1:referring_doctor}}` |
| 2, 0, 1 | `{{box:method:transthoracic}} Siêu âm tim qua thành ngực{{na:method}}` |
| 2, 0, 3 | `{{box:modalities:2D}} 2D  {{box:modalities:M-mode}} M-mode  {{box:modalities:Doppler}} Doppler{{na:modalities}}` |
| 2, 1, 1 | `{{box:image_quality:good}} Tốt  {{box:image_quality:fair}} Trung bình  {{box:image_quality:limited}} Hạn chế{{na:image_quality}}` |
| 2, 1, 3 | `{{val:heart_rate}} lần/phút` |
| 3, 1…11, 1 | `{{val:KEY}}` with KEY in order: `lvidd`, `lvids`, `lvef`, `fs`, `la`, `ao`, `rv`, `lv_regional_function`, `lv_diastolic_function`, `av_peak_velocity`, `pasp` |
| 4, 0, 1 | `{{box:chambers:normal}} Kích thước bình thường  {{box:chambers:dilated}} Giãn (ghi rõ): {{detail:chambers}}{{na:chambers}}` |
| 4, 1, 1 | `{{box:lv_contractility:normal}} Bình thường  {{box:lv_contractility:mild}} Giảm nhẹ  {{box:lv_contractility:moderate}} Giảm vừa  {{box:lv_contractility:severe}} Giảm nặng{{na:lv_contractility}}` |
| 4, 2, 1 and 4, 3, 1 | `{{box:KEY:normal}} Bình thường  {{box:KEY:regurgitation}} Hở  {{box:KEY:stenosis}} Hẹp  Mức độ/nhận xét: {{detail:KEY}}{{na:KEY}}` with KEY `mitral_valve`, `aortic_valve` |
| 4, 4, 1 | `{{box:tricuspid_pulmonary_valve:normal}} Bình thường  {{box:tricuspid_pulmonary_valve:abnormal}} Bất thường  Mức độ/nhận xét: {{detail:tricuspid_pulmonary_valve}}{{na:tricuspid_pulmonary_valve}}` |
| 4, 5, 1 | `{{box:pericardium_other:no_abnormality}} Không ghi nhận bất thường  {{box:pericardium_other:present}} Có: {{detail:pericardium_other}}{{na:pericardium_other}}` |
| 5, 0, 0 (four `w:t` nodes) | `1. {{concl:1}}`, `2. {{concl:2}}`, `3. {{concl:3}}` then `{{concl:extra}}` inserted after the third `</w:t>` (before its `<w:br/>`), and `Đề nghị / khuyến nghị (nếu có): {{val:recommendations}}` |

Left untouched on purpose: table 0 row 0 and row 1 cell 0 (facility, report ID, address), the "Ghi chú / tham chiếu" column (table 3, cell 3), Section VI. The title, the "không phải biểu mẫu chính thức" notice and the footer stay as in the original.

- [x] **Step 1: Write the failing tests** in `tests/golden/test_template.py`:
  - `test_template_exists_and_is_valid_zip`: the file opens with `zipfile`, `word/document.xml` parses with `ElementTree`.
  - `test_original_template_is_unchanged`: the SHA-256 of `docs/templates/ultrasound_report_template.docx` equals a constant recorded in the test (the read-only guarantee; record the hash from the current file).
  - `test_builder_is_reproducible`: `build_template(original, tmp_path / "t.docx")` yields a `word/document.xml` identical to the committed template's, and every other zip entry identical byte for byte to the original's.
  - `test_every_registry_field_is_tagged`: for every `f` in `load_registry().all()` at least one tag in `document.xml` references `f.key` (`val`, `box`, `detail`, `na`), and every `box` tag's CODE is one of the field's option codes.
  - `test_only_intended_blanks_remain`: after removing tags, the only remaining dot runs of 4+ are in header table 0 (facility, report ID, address), the "Ghi chú / tham chiếu" cells, and Section VI.
- [x] **Step 2: Run to verify they fail.** `.venv/Scripts/python -m pytest tests/golden/test_template.py -q` → FAIL (missing template and script).
- [x] **Step 3: Implement `paragraph_texts`, then `build_template`** following the table above. The builder works on `document.xml` as text: it locates cells via `ElementTree` for indexing, then rewrites the matching `<w:t>` strings in the raw XML so every other byte of the part is untouched. Copy all other zip entries unchanged, same order and compression. Add a CLI `if __name__ == "__main__"` with the two default paths.
- [x] **Step 4: Generate the template** with `PYTHONUTF8=1 .venv/Scripts/python -m scripts.build_template` and run the tests → PASS.
- [x] **Step 5: Commit** `git commit -m "Add tagged DOCX template and builder (S4-BE1)"` after staging the builder, template and template golden tests.

---

### Task 2: Renderer core and the empty-render golden

**Files:**
- Create: `backend/app/export/__init__.py`, `backend/app/export/docx_renderer.py`
- Test: `backend/tests/golden/test_empty_render.py`

**Interfaces:**
- Consumes: `paragraph_texts` (Task 1); `ReportState`, `FieldValue` (`app/domain/report.py`); `Registry`, `load_registry` (`app/domain/fields.py`).
- Produces: `class ExportError(ValueError)` and `render_docx(state: ReportState, registry: Registry | None = None, template: bytes | None = None) -> bytes` in `app/export/docx_renderer.py`. `registry` defaults to `load_registry()`; `template` defaults to `backend/templates/cardiac_report.docx` read from disk (path relative to the module, not the working directory).

- [x] **Step 1: Write the failing test** `test_empty_report_reproduces_original_text`. Build an empty state: every registry key `FieldValue()` (not `new_report_state`, whose D35 default would tick the method box), `SectionI(patient_name="", patient_code="")`, `exam_date=date(2026, 12, 20)`. Assert `paragraph_texts(render_docx(state))` equals `paragraph_texts(original)` except that the one paragraph starting `Ngày thực hiện:` ends with `20/12/2026`. Also `test_render_keeps_other_parts_identical` (every zip entry other than `word/document.xml` is byte-identical to the template's) and `test_output_is_well_formed` (`document.xml` parses).
- [x] **Step 2: Run to verify it fails** → FAIL (no module).
- [x] **Step 3: Implement `render_docx`.** One `re.sub(r"\{\{(.+?)\}\}", fn, xml)` pass so replacement text is never rescanned; `fn` dispatches on the tag kind and returns XML-escaped text (`xml.sax.saxutils.escape`; remove invalid XML characters and preserve newlines and tabs as Word elements). An unknown kind, unknown field key or a malformed tag raises `ExportError`. Resolution rules follow the grammar table; this task implements blanks, `box`, `na`, `date`, `s1`, `sex` and `val`/`detail` for blank values only (all other values come in Task 3). Missing keys in `state.fields` count as `FieldValue()`. When a substituted `w:t` begins or ends with a space, ensure `xml:space="preserve"` on it.
- [x] **Step 4: Run to verify it passes** → PASS.
- [x] **Step 5: Commit** Commit the renderer and both sets of golden tests together with Task 3.

---

### Task 3: Filled rendering rules (D82)

**Files:**
- Modify: `backend/app/export/docx_renderer.py`
- Test: `backend/tests/golden/test_filled_render.py`

**Interfaces:**
- Consumes: `render_docx`, `paragraph_texts`. A helper `make_state(**fields)` in the test builds a state from `FieldValue` objects.
- Produces: no new public names; adds `format_number(value: float) -> str` (module-level, tested directly).

- [x] **Step 1: Write the failing tests** (each asserts on `paragraph_texts` of the render):
  - `test_number_formatting`: `format_number(46.0) == "46"`, `46.5 → "46.5"`, `4.800000000000001 → "4.8"`, `62 → "62"`.
  - `test_filled_measurements`: `lvidd=46.5`, `lvef=62`, `heart_rate=70`, text field `lv_regional_function="Giảm động vùng thành dưới"` appear in their cells; the unit and the note column are unchanged.
  - `test_enum_and_set_boxes`: `mitral_valve` value `["regurgitation"]` with `detail="Hở nhẹ"` → `☐ Bình thường  ☒ Hở  ☐ Hẹp  Mức độ/nhận xét: Hở nhẹ`; `modalities` `["2D", "Doppler"]` ticks two boxes; `image_quality` `"good"`; the `method` default (status `recorded`, source `default`) → `☒ Siêu âm tim qua thành ngực`.
  - `test_uncertain_prints_like_recorded` (D82 rule 3).
  - `test_not_assessed_each_field_kind`: one field each of number (`lvef`), text (`lv_regional_function`), enum (`lv_contractility`), set (`mitral_valve`) with status `not_assessed` and value `None`: the number/text cells read `Không đánh giá`; the enum/set cells end with `  Không đánh giá` and all boxes are ☐; the phrase occurs exactly once per cell.
  - `test_section_i_values`: name, code, address, phone, indication, referring doctor, `sex="Nữ"` → `☐ Nam   ☒ Nữ`, `birth_date="1980-03-05"` → `05/03/1980`, `birth_date="khoảng 1980"` verbatim; `exam_date` `20/12/2026`.
  - `test_conclusion_line_counts`: 0 conclusions → `1. ....` `2. ....` `3. ....` (full original dots); 3 → no extra line; 5 → lines `4. …` and `5. …` after line 3 and before the recommendations line; `["  "]` counts as blank. Recommendations text fills its line.
  - `test_markup_and_tag_syntax_in_values_print_literally`: `detail="<b>&</b> {{val:lvidd:16}}"` appears as that literal text and `document.xml` still parses.
  - `test_missing_field_keys_render_blank`: a state with only `lvidd`, `lvids`, `lvef` renders without error and matches the empty golden elsewhere.
  - `test_unknown_option_code_raises`: `lv_contractility` value `"bogus"` raises `ExportError`; so does a number field holding a string.
- [x] **Step 2: Run to verify they fail** → FAIL.
- [x] **Step 3: Implement the value rules** of D82 in the renderer: `format_number` rounds to 6 decimals via `Decimal` and removes trailing zeros; `box` ticks only when `status` is `recorded` or `uncertain`; `detail` and strings are stripped, with empty meaning blank; `concl:extra` emits `<w:br/><w:t xml:space="preserve">N. text</w:t>` per conclusion beyond three; value type checks raise `ExportError`.
- [x] **Step 4: Run the whole backend suite and linters:** `.venv/Scripts/python -m pytest -q`, `.venv/Scripts/python -m ruff check .`, `.venv/Scripts/python -m ruff format --check .` → 272 passed, 24 real-provider tests deselected, with disposable PostgreSQL and a short local temp path. Ruff checks passed.
- [x] **Step 5: Commit** `git commit -m "Render filled values into the DOCX template (S4-BE1)"`.

---

### Task 4: Packaging and records

**Files:**
- Modify: `backend/Dockerfile`, `docs/DECISIONS.md`, `docs/ARCHITECTURE.md`, `docs/TASKS.md`, `HANDOFF.md`

- [x] **Step 1: Dockerfile.** Add `COPY templates ./templates` next to the other `COPY` lines. Check `.dockerignore` does not exclude `templates`. If Docker is installed, `docker build backend` succeeds and `docker run --rm <image> python -c "from app.export.docx_renderer import render_docx"` exits 0; if not, state that it was not run.
- [x] **Step 2: Records.** Add D82 (ASSUMED) to `docs/DECISIONS.md` with the eight rules; add `scripts/build_template.py` to the layout in `docs/ARCHITECTURE.md`; mark S4-BE1 `DONE` in `docs/TASKS.md` only after Task 3's run passes, quoting the real counts; add a short `HANDOFF.md` entry with the commands and outcomes.
- [x] **Step 3: Commit** `git commit -m "Package the DOCX template and record D82 (S4-BE1)"`.

## Closing checks
- `.venv/Scripts/python -m pytest -q` shows the real totals (new golden tests included) and still skips the DB tests only for `TEST_DATABASE_URL`.
- Ruff check and format pass.
- The original template's hash is unchanged.
- Open one rendered sample (a synthetic full report) by hand in Word and compare it with the original form. This is the start of S4-QA1; S4-BE1 closes on the automated checks only, and the Word check is recorded as not yet done.

## Known limits kept for later
- Finalize preconditions, snapshots, `exports` table, S3 upload, filename and download URL: S4-BE2.
- Dialog and exports menu: S4-UI1.
- Visual layout in Word, including long conclusions, a long indication and the page break: S4-QA1.
- Real hospital header (facility, address, report ID) and signatures stay blank by design.
