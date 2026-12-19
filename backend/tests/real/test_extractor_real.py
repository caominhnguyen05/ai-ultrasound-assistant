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
