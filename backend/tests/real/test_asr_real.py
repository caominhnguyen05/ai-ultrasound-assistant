import os
from pathlib import Path

import pytest

from app.ai.asr.groq import GroqASR
from app.core.config import Settings

FIXTURES = Path(__file__).resolve().parents[3] / "fixtures" / "synthetic" / "s1"

pytestmark = [
    pytest.mark.real,
    pytest.mark.skipif(os.environ.get("RUN_REAL") != "1", reason="set RUN_REAL=1"),
]


@pytest.mark.parametrize("path", sorted(FIXTURES.glob("*.m4a")), ids=lambda p: p.name)
def test_groq_transcribes_fixture(path: Path):
    settings = Settings(_env_file=".env")
    asr = GroqASR(settings.groq_api_key or "", settings.groq_asr_model)
    result = asr.transcribe(path.read_bytes(), path.name, "audio/mp4")
    print(
        f"\n{path.name}: {result.text!r} ({result.latency_ms} ms, "
        f"dur={result.duration_s}, nsp={result.max_no_speech_prob})"
    )
    assert result.text or result.max_no_speech_prob is not None
    assert result.latency_ms > 0
