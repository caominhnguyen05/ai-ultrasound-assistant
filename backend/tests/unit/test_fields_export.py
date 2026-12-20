import json
from pathlib import Path

from app.domain.fields import load_registry
from scripts.export_fields import fields_payload

PATH = Path(__file__).resolve().parents[3] / "frontend" / "lib" / "session" / "fields.json"


def test_committed_fields_json_matches_registry():
    committed = json.loads(PATH.read_text(encoding="utf-8"))
    assert committed == fields_payload(load_registry()), (
        "Regenerate: cd backend && .venv/Scripts/python -m scripts.export_fields"
    )
