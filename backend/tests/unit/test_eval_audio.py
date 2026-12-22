from app.ai.asr.base import AsrResult
from app.ai.extract.base import PROMPT_VERSION, ExtractionOutput
from app.domain.fields import load_registry
from scripts.eval import run_case, run_eval


def test_mp3_recordings_are_sent_to_asr(tmp_path):
    (tmp_path / "utterances").mkdir()
    (tmp_path / "utterances" / "01.mp3").write_bytes(b"audio")
    (tmp_path / "transcript.txt").write_text("xin chào\n", encoding="utf-8")
    (tmp_path / "expected.json").write_text("{}", encoding="utf-8")
    calls = []

    class Silent:
        def transcribe(self, audio, filename, content_type):
            calls.append((filename, content_type))
            return AsrResult("", None, None, 1, "fake")

    run_case(tmp_path, Silent(), None, load_registry())

    assert calls == [("01.mp3", "audio/mpeg")]


def test_report_states_models_prompt_version_denominators_and_p95(tmp_path):
    case = tmp_path / "case-01"
    (case / "utterances").mkdir(parents=True)
    (case / "utterances" / "01.mp3").write_bytes(b"audio")
    (case / "transcript.txt").write_text("xin chào\n", encoding="utf-8")
    (case / "expected.json").write_text('{"hr": 70}', encoding="utf-8")

    class Asr:
        def transcribe(self, audio, filename, content_type):
            return AsrResult("xin chào", None, None, 5, "asr-model-x")

    class Llm:
        def extract(self, utterances, registry):
            return ExtractionOutput(candidates=[], latency_ms=9, model="llm-model-y")

    report = run_eval(tmp_path, Asr(), Llm(), load_registry())

    assert "ASR `asr-model-x`" in report
    assert "LLM `llm-model-y`" in report
    assert f"prompt `{PROMPT_VERSION}`" in report
    assert "1 case, 1 utterance, 1 expected field" in report
    assert "recall 0/1" in report
    assert "ASR p95 ms" in report and "LLM p95 ms" in report
