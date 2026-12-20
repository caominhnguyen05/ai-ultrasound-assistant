"""Write the field registry's display data to frontend/lib/session/fields.json.

Run from backend/: .venv/Scripts/python -m scripts.export_fields
"""

import json
from pathlib import Path

from app.domain.fields import Registry, load_registry

OUT = Path(__file__).resolve().parents[2] / "frontend" / "lib" / "session" / "fields.json"


def fields_payload(registry: Registry) -> list[dict]:
    return [
        {
            "key": f.key,
            "label_vi": f.label_vi,
            "section": f.section,
            "type": f.type,
            "unit": f.unit,
            "short": f.short,
            "options": [{"code": o.code, "label_vi": o.label_vi} for o in f.options],
            "detail_label": f.detail_label,
        }
        for f in registry.all()
    ]


def main() -> None:
    text = json.dumps(fields_payload(load_registry()), ensure_ascii=False, indent=2) + "\n"
    OUT.write_text(text, encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
