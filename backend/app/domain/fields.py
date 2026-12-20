from dataclasses import dataclass
from pathlib import Path
from typing import Literal

import yaml

DEFAULT_PATH = Path(__file__).resolve().parents[2] / "config" / "fields.yaml"

FieldType = Literal["number", "enum", "set", "text", "list"]
Section = Literal["II", "III", "IV", "V"]
_TYPES = ("number", "enum", "set", "text", "list")
_SECTIONS = ("II", "III", "IV", "V")


@dataclass(frozen=True)
class OptionDef:
    code: str
    label_vi: str


@dataclass(frozen=True)
class UnitConversion:
    unit: str
    factor: float
    aliases: tuple[str, ...]


@dataclass(frozen=True)
class FieldDef:
    key: str
    label_vi: str
    section: Section
    type: FieldType
    unit: str | None = None
    unit_aliases: tuple[str, ...] = ()
    aliases: tuple[str, ...] = ()
    short: str | None = None
    options: tuple[OptionDef, ...] = ()
    detail_label: str | None = None
    conversions: tuple[UnitConversion, ...] = ()
    range: tuple[float, float] | None = None
    default: str | None = None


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

    def option_codes(self) -> list[str]:
        codes: list[str] = []
        for f in self._fields:
            codes += [o.code for o in f.options if o.code not in codes]
        return codes


def _field(raw: dict) -> FieldDef:
    key = raw["key"]
    ftype = raw["type"]
    if ftype not in _TYPES or raw["section"] not in _SECTIONS:
        raise ValueError(f"{key}: bad type or section")
    options = tuple(OptionDef(o["code"], o["label_vi"]) for o in raw.get("options", []))
    aliases = tuple(raw.get("aliases", []))
    if ftype == "number":
        if not raw.get("unit"):
            raise ValueError(f"{key}: number field without unit")
        if raw["label_vi"] not in aliases:
            aliases += (raw["label_vi"],)  # D73: the form label also names the field
    if ftype in ("enum", "set") and not options:
        raise ValueError(f"{key}: {ftype} field without options")
    if ftype not in ("enum", "set") and options:
        raise ValueError(f"{key}: options on a {ftype} field")
    default = raw.get("default")
    if default is not None and default not in [o.code for o in options]:
        raise ValueError(f"{key}: default is not an option code")
    rng = raw.get("range")
    return FieldDef(
        key=key,
        label_vi=raw["label_vi"],
        section=raw["section"],
        type=ftype,
        unit=raw.get("unit"),
        unit_aliases=tuple(raw.get("unit_aliases", [])),
        aliases=aliases,
        short=raw.get("short"),
        options=options,
        detail_label=raw.get("detail_label"),
        conversions=tuple(
            UnitConversion(c["unit"], float(c["factor"]), tuple(c["aliases"]))
            for c in raw.get("conversions", [])
        ),
        range=(float(rng[0]), float(rng[1])) if rng else None,
        default=default,
    )


def load_registry(path: Path | None = None) -> Registry:
    data = yaml.safe_load((path or DEFAULT_PATH).read_text(encoding="utf-8"))
    fields = [_field(raw) for raw in data["fields"]]
    keys = [f.key for f in fields]
    if len(keys) != len(set(keys)):
        raise ValueError("duplicate field key")
    return Registry(fields)
