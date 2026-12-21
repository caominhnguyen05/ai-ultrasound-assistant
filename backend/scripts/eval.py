"""Run the full pipeline on recorded synthetic fixtures and write a markdown report (S2-AI4).

Layout: <root>/<case>/utterances/NN.webm, transcript.txt (one reference line per utterance),
expected.json (see scripts/eval_metrics.score_case). Real ASR and LLM, in memory, no DB.

Run from backend/:
  .venv/Scripts/python -m scripts.eval ../fixtures/synthetic --out ../docs/eval/<date>-s2.md
"""

import argparse
import json
import logging
import statistics
import time
from collections.abc import Callable
from datetime import date
from pathlib import Path

from app.ai.asr.base import ASRProvider, AsrResult
from app.ai.extract.base import Extractor, UtteranceInput
from app.ai.guardrails import apply_guardrails
from app.domain.fields import Registry
from app.domain.merge import rebuild_report
from app.domain.report import SectionI, new_report_state
from app.domain.utterance_result import UtteranceResult
from scripts.eval_metrics import score_case, wer

logger = logging.getLogger("eval")
_MIME = {".webm": "audio/webm", ".m4a": "audio/mp4", ".ogg": "audio/ogg", ".wav": "audio/wav"}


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


def run_case(case: Path, asr: ASRProvider, extractor: Extractor, registry: Registry) -> str:
    audio = sorted(p for p in (case / "utterances").iterdir() if p.suffix in _MIME)
    reference = (case / "transcript.txt").read_text(encoding="utf-8").splitlines()
    expected = json.loads((case / "expected.json").read_text(encoding="utf-8"))
    hypotheses: list[str] = []
    results: list[UtteranceResult] = []
    asr_ms: list[int] = []
    llm_ms: list[int] = []
    rejected = 0
    for seq, path in enumerate(audio, 1):
        heard = asr.transcribe(path.read_bytes(), path.name, _MIME[path.suffix])
        asr_ms.append(heard.latency_ms)
        hypotheses.append(heard.text)
        if not heard.text.strip():
            continue
        u = UtteranceInput(id=f"u{seq}", seq=seq, text=heard.text)
        out = extractor.extract([u], registry)
        llm_ms.append(out.latency_ms)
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
        f"| {len(score.unexpected)} | {rejected} | {uncertain} | {_p50(asr_ms)} | {_p50(llm_ms)} |"
    )
    notes = [
        f"- {case.name}: {k} {', '.join(v)}" for k, v in vars(score).items() if v and k != "matched"
    ]
    return row + ("\n" + "\n".join(notes) if notes else "")


def run_eval(root: Path, asr: ASRProvider, extractor: Extractor, registry: Registry) -> str:
    cases = sorted(p for p in root.iterdir() if (p / "expected.json").exists())
    rows = [run_case(c, asr, extractor, registry) for c in cases]
    table = [r.split("\n")[0] for r in rows]
    notes = [line for r in rows for line in r.split("\n")[1:]]
    header = (
        "| Case | WER | Matched | Missing | Wrong | Unexpected | Rejected | Uncertain "
        "| ASR p50 ms | LLM p50 ms |\n|---|---|---|---|---|---|---|---|---|---|"
    )
    body = "\n".join([f"# S2 evaluation {date.today().isoformat()}", "", header, *table])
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
