import os

import pytest

from app.ai.extract.base import UtteranceInput
from app.ai.extract.openrouter import OpenRouterExtractor
from app.core.config import Settings
from app.domain.fields import load_registry

pytestmark = [
    pytest.mark.real,
    pytest.mark.skipif(os.environ.get("RUN_REAL") != "1", reason="set RUN_REAL=1"),
]


def test_openrouter_extracts_fixed_transcript():
    s = Settings(_env_file=".env")
    ex = OpenRouterExtractor(s.openrouter_api_key or "", s.openrouter_model, timeout_s=60)
    out = ex.extract(
        [UtteranceInput(id="u1", seq=1, text="LVIDd 48 mm, LVIDs 32 mm, EF 62%")], load_registry()
    )
    print(f"\n{out.model} {out.latency_ms} ms {out.candidates}")
    got = {c.field: (c.value, c.unit) for c in out.candidates}
    assert got == {"lvidd": (48, "mm"), "lvids": (32, "mm"), "lvef": (62, "%")}


# Transcripts from the 2026-12-19 browser check (Whisper output, synthetic dictation). Utterances
# with personal talk are left out. Each expected entry must be extracted AND pass the guardrails.
BROWSER_CHECK = [
    ("LVIDD48mm, LVIDS32mm, EF62%.", {("lvidd", 48), ("lvids", 32), ("lvef", 62)}),
    ("LVIDD 48mm, LVIDX 32mm AF 6200F", {("lvidd", 48)}),
    ("LV-IDD 48mm, LV-IDS 32mm, AF 62%", {("lvidd", 48), ("lvids", 32)}),
    ("LVIDD 48mm, LVIDS 32mm, AF 62%", {("lvidd", 48), ("lvids", 32)}),
    (
        "Chỉ số EF là 32% và tôi rất đáng kinh ngạc với cái chỉ số này cũng như là bị nhận "
        "nên làm cái gì đó để tăng chỉ số này lên.",
        {("lvef", 32)},
    ),
    ("LVIDP 48mm, LVIDS và 2mm EF 62%", {("lvef", 62)}),
    ("LVIDD 48mm, LVIDS 32mm, EF 62%.", {("lvidd", 48), ("lvids", 32), ("lvef", 62)}),
    ("LVID-D 48mm, LVID-S 30mm, EF 67%.", {("lvidd", 48), ("lvids", 30), ("lvef", 67)}),
]


@pytest.mark.xfail(
    reason="Known gap (2026-12-19): with all utterances in one call the LLM omits EF 32 from "
    "utterance 5 in 3/3 runs, with prompt extract_v1 and with a stronger 'every utterance' "
    "variant. Fix by extracting per utterance (S1-fixes plan, F3 fallback).",
    strict=False,
)
@pytest.mark.parametrize("run", [1, 2, 3])
def test_every_utterance_with_a_measurement_yields_accepted_values(run):
    from app.ai.guardrails import apply_guardrails

    s = Settings(_env_file=".env")
    ex = OpenRouterExtractor(s.openrouter_api_key or "", s.openrouter_model, timeout_s=90)
    registry = load_registry()
    inputs = [
        UtteranceInput(id=f"u{i + 1}", seq=i + 1, text=text)
        for i, (text, _) in enumerate(BROWSER_CHECK)
    ]
    out = ex.extract(inputs, registry)
    result = apply_guardrails(out.candidates, {u.id: u.text for u in inputs}, registry)
    got = {(a.utterance_id, a.field, int(a.value)) for a in result.accepted}
    missing = [
        (f"u{i + 1}", field, value)
        for i, (_, expected) in enumerate(BROWSER_CHECK)
        for field, value in sorted(expected)
        if (f"u{i + 1}", field, value) not in got
    ]
    print(f"\nrun {run}: missing={missing}")
    assert not missing
