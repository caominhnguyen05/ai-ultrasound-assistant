from dataclasses import dataclass
from pathlib import Path

import yaml

DEFAULT_PATH = Path(__file__).resolve().parents[2] / "config" / "fields.yaml"


@dataclass(frozen=True)
class FieldDef:
    key: str
    label_vi: str
    unit: str
    unit_aliases: tuple[str, ...]
    aliases: tuple[str, ...]


class Registry:
    def __init__(self, fields: list[FieldDef]) -> None:
        self._fields = fields
        self._by_key = {f.key: f for f in fields}

    def keys(self) -> list[str]:
        return [f.key for f in self._fields]

    def get(self, key: str) -> FieldDef | None:
        return self._by_key.get(key)

    def all(self) -> list[FieldDef]:
        return list(self._fields)


def load_registry(path: Path | None = None) -> Registry:
    data = yaml.safe_load((path or DEFAULT_PATH).read_text(encoding="utf-8"))
    return Registry(
        [
            FieldDef(
                key=f["key"],
                label_vi=f["label_vi"],
                unit=f["unit"],
                unit_aliases=tuple(f["unit_aliases"]),
                aliases=tuple(f["aliases"]),
            )
            for f in data["fields"]
        ]
    )
