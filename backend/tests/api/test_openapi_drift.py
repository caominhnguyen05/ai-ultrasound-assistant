import json
from pathlib import Path

from app.main import create_app

PATH = Path(__file__).resolve().parents[3] / "frontend" / "openapi.json"


def test_committed_openapi_matches_app(settings):
    committed = json.loads(PATH.read_text(encoding="utf-8"))
    current = json.loads(json.dumps(create_app(settings).openapi()))
    assert committed == current, (
        "Regenerate: cd backend && .venv/Scripts/python -m scripts.export_openapi "
        "> ../frontend/openapi.json"
    )
