import json
from datetime import date

from app.ai.asr.mock import MockASR
from app.ai.extract.mock import MockExtractor
from app.domain.fields import load_registry
from app.domain.report import FieldValue, SectionI, new_report_state
from scripts.eval import run_eval
from scripts.eval_metrics import CaseScore, score_case, wer

REG = load_registry()


def test_wer_counts_substitution():
    assert wer("ef 62", "ef 64") == 0.5


def test_wer_ignores_case_and_punctuation():
    assert wer("LVIDd 48 mm, EF 62%.", "lvidd 48 mm ef 62%") == 0.0
    assert wer("a b c", "a c") == 1 / 3


def test_score_case_matches_numbers_options_and_counts():
    state = new_report_state(SectionI(patient_name="A", patient_code="1"), date(2026, 1, 1), REG)
    dictated = {"status": "recorded", "source": "dictation"}
    state.fields["lvidd"] = FieldValue(value=48.0, unit="mm", **dictated)
    state.fields["lvef"] = FieldValue(value=60.0, unit="%", **dictated)
    state.fields["mitral_valve"] = FieldValue(value=["regurgitation"], **dictated)
    state.fields["conclusions"] = FieldValue(value=["A", "B"], **dictated)
    state.fields["lv_regional_function"] = FieldValue(value="x", **dictated)
    state.fields["pericardium_other"] = FieldValue(status="not_assessed", source="dictation")
    state.fields["rv"] = FieldValue(value=22.0, unit="mm", **dictated)
    expected = {
        "lvidd": 48,
        "lvef": 62,
        "lvids": 32,
        "mitral_valve": ["regurgitation"],
        "conclusions": 2,
        "lv_regional_function": True,
        "pericardium_other": "not_assessed",
    }
    assert score_case(expected, state) == CaseScore(
        matched=[
            "lvidd",
            "mitral_valve",
            "conclusions",
            "lv_regional_function",
            "pericardium_other",
        ],
        missing=["lvids"],
        wrong=["lvef"],
        unexpected=["rv"],
    )


def test_eval_runs_on_mock_fixture(tmp_path):
    case = tmp_path / "full-01"
    (case / "utterances").mkdir(parents=True)
    (case / "utterances" / "01.webm").write_bytes(b"audio")
    (case / "transcript.txt").write_text("LVIDd 48 mm, LVIDs 32 mm, EF 62%\n", encoding="utf-8")
    (case / "expected.json").write_text(json.dumps({"lvidd": 48, "lvids": 32, "lvef": 62}))
    report = run_eval(tmp_path, MockASR(), MockExtractor(), REG)
    assert "full-01" in report
    assert "| full-01 | 0.00 | 3 | 0 | 0 | 0 | 0 | 0 |" in report


def test_score_case_ignores_option_order_in_sets():
    state = new_report_state(SectionI(patient_name="A", patient_code="1"), date(2026, 1, 1), REG)
    state.fields["aortic_valve"] = FieldValue(
        value=["stenosis", "regurgitation"], status="recorded", source="dictation"
    )
    expected = {"aortic_valve": ["regurgitation", "stenosis"]}
    assert score_case(expected, state).matched == ["aortic_valve"]


def test_fixture_expected_json_keys_are_registry_fields():
    from pathlib import Path

    root = Path(__file__).resolve().parents[3] / "fixtures" / "synthetic"
    for path in sorted(root.glob("full-0*/expected.json")):
        assert set(json.loads(path.read_text(encoding="utf-8"))) <= set(REG.keys()), path
