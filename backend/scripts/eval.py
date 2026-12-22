"""Run the full pipeline on recorded synthetic fixtures and write a markdown report (S2-AI4).

Layout: <root>/<case>/utterances/NN.webm, transcript.txt (one reference line per utterance),
expected.json (see scripts/eval_metrics.score_case). Real ASR and LLM, in memory, no DB.

Run from backend/:
  ASR_PROVIDER=groq LLM_PROVIDER=openrouter .venv/Scripts/python -m scripts.eval \\
      ../fixtures/synthetic --out ../docs/eval/<date>-<slice>.md
"""

import argparse
import json
import logging
import math
import statistics
import time
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import date
from pathlib import Path

from app.ai.asr.base import ASRProvider, AsrResult
from app.ai.extract.base import PROMPT_VERSION, Extractor, UtteranceInput
from app.ai.guardrails import apply_guardrails
from app.domain.fields import Registry
from app.domain.merge import rebuild_report
from app.domain.report import SectionI, new_report_state
from app.domain.utterance_result import UtteranceResult
from scripts.eval_metrics import CaseScore, score_case, wer

logger = logging.getLogger("eval")
_MIME = {
    ".webm": "audio/webm",
    ".m4a": "audio/mp4",
    ".mp3": "audio/mpeg",
    ".ogg": "audio/ogg",
    ".wav": "audio/wav",
}


class PacedASR:
    """Waits between ASR calls: Groq whisper-large-v3 allows 10 requests per minute on this tier."""

    def __init__(
        self, inner: ASRProvider, pause_s: float, sleep: Callable[[float], None] = time.sleep
    ) -> None:
        self._inner, self._pause_s, self._sleep, self._calls = inner, pause_s, sleep, 0

    def transcribe(self, audio: bytes, filename: str, content_type: str) -> AsrResult:
        if self._calls:
            self._sleep(self._pause_s)
        self._calls += 1
        return self._inner.transcribe(audio, filename, content_type)


def _p50(values: list[int]) -> str:
    return str(int(statistics.median(values))) if values else "—"


def _p95(values: list[int]) -> str:
    """Nearest rank: with few samples this is close to the maximum."""
    return str(sorted(values)[math.ceil(0.95 * len(values)) - 1]) if values else "—"


@dataclass
class CaseResult:
    row: str
    notes: list[str]
    score: CaseScore
    utterances: int
    expected: int
    asr_models: set[str] = field(default_factory=set)
    llm_models: set[str] = field(default_factory=set)


def run_case(case: Path, asr: ASRProvider, extractor: Extractor, registry: Registry) -> CaseResult:
    audio = sorted(p for p in (case / "utterances").iterdir() if p.suffix in _MIME)
    reference = (case / "transcript.txt").read_text(encoding="utf-8").splitlines()
    expected = json.loads((case / "expected.json").read_text(encoding="utf-8"))
    hypotheses: list[str] = []
    results: list[UtteranceResult] = []
    asr_ms: list[int] = []
    llm_ms: list[int] = []
    rejected = 0
    asr_models: set[str] = set()
    llm_models: set[str] = set()
    for seq, path in enumerate(audio, 1):
        heard = asr.transcribe(path.read_bytes(), path.name, _MIME[path.suffix])
        asr_ms.append(heard.latency_ms)
        asr_models.add(heard.model)
        hypotheses.append(heard.text)
        if not heard.text.strip():
            continue
        u = UtteranceInput(id=f"u{seq}", seq=seq, text=heard.text)
        out = extractor.extract([u], registry)
        llm_ms.append(out.latency_ms)
        llm_models.add(out.model)
        checked = apply_guardrails(out.candidates, {u.id: u.text}, registry)
        rejected += len(checked.rejected)
        results.append(UtteranceResult(u.id, seq, u.text, checked.accepted, checked.rejected))
    state = new_report_state(SectionI(patient_name="A", patient_code="1"), date.today(), registry)
    state = rebuild_report(state, results, registry)
    score = score_case(expected, state)
    uncertain = sum(1 for f in state.fields.values() if f.status == "uncertain")
    logger.info("case=%s utterances=%s rejected=%s", case.name, len(audio), rejected)
    row = (
        f"| {case.name} | {wer(' '.join(reference), ' '.join(hypotheses)):.2f} "
        f"| {len(score.matched)} | {len(score.missing)} | {len(score.wrong)} "
        f"| {len(score.unexpected)} | {rejected} | {uncertain} "
        f"| {_p50(asr_ms)} | {_p95(asr_ms)} | {_p50(llm_ms)} | {_p95(llm_ms)} |"
    )
    notes = [
        f"- {case.name}: {k} {', '.join(v)}" for k, v in vars(score).items() if v and k != "matched"
    ]
    return CaseResult(row, notes, score, len(audio), len(expected), asr_models, llm_models)


def _count(n: int, noun: str) -> str:
    return f"{n} {noun}" + ("" if n == 1 else "s")


def run_eval(root: Path, asr: ASRProvider, extractor: Extractor, registry: Registry) -> str:
    cases = sorted(p for p in root.iterdir() if (p / "expected.json").exists())
    results = [run_case(c, asr, extractor, registry) for c in cases]
    matched = sum(len(r.score.matched) for r in results)
    wrong = sum(len(r.score.wrong) for r in results)
    unexpected = sum(len(r.score.unexpected) for r in results)
    expected = sum(r.expected for r in results)
    asr_models = ", ".join(sorted(set().union(*(r.asr_models for r in results))))
    llm_models = ", ".join(sorted(set().union(*(r.llm_models for r in results))))
    summary = [
        f"Models: ASR `{asr_models}`, LLM `{llm_models}`, prompt `{PROMPT_VERSION}`.",
        f"Set: {_count(len(results), 'case')}, "
        f"{_count(sum(r.utterances for r in results), 'utterance')}, "
        f"{_count(expected, 'expected field')}.",
        f"Totals: precision {matched}/{matched + wrong + unexpected}, recall {matched}/{expected}.",
    ]
    header = (
        "| Case | WER | Matched | Missing | Wrong | Unexpected | Rejected | Uncertain "
        "| ASR p50 ms | ASR p95 ms | LLM p50 ms | LLM p95 ms |\n"
        "|---|---|---|---|---|---|---|---|---|---|---|---|"
    )
    notes = [line for r in results for line in r.notes]
    body = "\n".join(
        [f"# Evaluation {date.today().isoformat()}", "", *summary, "", header]
        + [r.row for r in results]
    )
    return body + ("\n\nField notes:\n" + "\n".join(notes) if notes else "") + "\n"


def main() -> None:
    from app.ai.factory import build_asr, build_extractor
    from app.core.config import Settings
    from app.domain.fields import load_registry

    parser = argparse.ArgumentParser()
    parser.add_argument("root", type=Path)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--pause", type=float, default=7.0, help="seconds between ASR calls")
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO)
    settings = Settings(_env_file=".env")
    asr = PacedASR(build_asr(settings), args.pause)
    report = run_eval(args.root, asr, build_extractor(settings), load_registry())
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(report, encoding="utf-8")


if __name__ == "__main__":
    main()
