"""Render an ultrasound report snapshot into the tagged reference form."""

import re
import zlib
from datetime import date
from decimal import Decimal
from io import BytesIO
from pathlib import Path
from xml.etree import ElementTree
from xml.sax.saxutils import escape
from zipfile import BadZipFile, ZipFile

from app.domain.fields import FieldDef, Registry, load_registry
from app.domain.report import FieldValue, ReportState

_TEMPLATE = Path(__file__).resolve().parents[2] / "templates/cardiac_report.docx"
_DOCUMENT = "word/document.xml"
_W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
_TEXT_NODE = re.compile(r"<w:t(?=[\s>])(?P<attrs>[^>]*)>(?P<text>[^<]*)</w:t>")
_TAG = re.compile(r"\{\{([^{}]+)\}\}|\{\{|\}\}")
_XML_SPACE = re.compile(r"""\s+xml:space=(?:"[^"]*"|'[^']*')""")
_XML_INVALID = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\ud800-\udfff\ufffe\uffff]")
_SECTION_I = {"patient_name", "patient_code", "address", "phone", "indication", "referring_doctor"}
_DATE_BLANK = "........../........../.........."
_NOT_ASSESSED = "Không đánh giá"


class ExportError(ValueError):
    """The template or report state could not be rendered safely."""


def format_number(value: float) -> str:
    number = Decimal(str(value))
    if not number.is_finite():
        raise ExportError("Report measurement must be finite")
    rendered = format(number, ".6f").rstrip("0").rstrip(".")
    return "0" if rendered == "-0" else rendered


def _checked_value(definition: FieldDef, field: FieldValue) -> float | str | list[str] | None:
    if field.status not in {"recorded", "uncertain"} or field.value is None:
        return None
    value = field.value
    options = {option.code for option in definition.options}
    match definition.type, value:
        case "number", int() | float() if not isinstance(value, bool):
            if field.unit is not None and field.unit != definition.unit:
                raise ExportError("Report measurement unit differs from the form")
            return value
        case "enum", str() if value in options:
            return value
        case "set", list() if all(isinstance(item, str) and item in options for item in value):
            return value
        case "text", str():
            return value
        case "list", list() if all(isinstance(item, str) for item in value):
            return value
        case _:
            raise ExportError("Report value does not match the field definition")


def _text(value: str | None) -> str:
    """Keep the doctor's lines and tabs, dropping characters XML cannot encode."""
    return _XML_INVALID.sub("", value or "").strip().replace("\r\n", "\n").replace("\r", "\n")


def _word_text(text: str) -> str:
    """Escape text and emit reliable line breaks inside the original Word run."""
    return (
        escape(text)
        .replace("\n", '</w:t><w:br/><w:t xml:space="preserve">')
        .replace("\t", '</w:t><w:tab/><w:t xml:space="preserve">')
    )


def _dots(count: str) -> str:
    if not re.fullmatch(r"[1-9][0-9]{0,2}", count):
        raise ExportError("Invalid dotted placeholder length")
    return "." * int(count)


def _format_date(value: date) -> str:
    return f"{value.day:02d}/{value.month:02d}/{value.year:04d}"


def _birth_date(value: str | None) -> str:
    text = _text(value)
    if re.fullmatch(r"\d{4}-\d{2}-\d{2}", text):
        try:
            return _format_date(date.fromisoformat(text))
        except ValueError:
            pass
    return text or _DATE_BLANK


def _field_text(
    kind: str,
    arg: list[str],
    definition: FieldDef,
    field: FieldValue,
    value: float | str | list[str] | None,
) -> str:
    match kind, arg:
        case "box", [code] if code in {option.code for option in definition.options}:
            selected = code in value if isinstance(value, list) else code == value
            return "☒" if selected else "☐"
        case "na", [] if definition.type in {"enum", "set"}:
            return f"  {_NOT_ASSESSED}" if field.status == "not_assessed" else ""
        case "detail", [count] if definition.detail_label is not None:
            blank = _dots(count)
            return _text(field.detail) or blank
        case "val", [count] if definition.type in {"number", "text"}:
            blank = _dots(count)
            if field.status == "not_assessed":
                return _NOT_ASSESSED
            if isinstance(value, (int, float)):
                return format_number(value)
            return _text(value if isinstance(value, str) else None) or blank
        case _:
            raise ExportError("Invalid field tag in DOCX template")


def _render_xml(xml: str, state: ReportState, registry: Registry) -> bytes:
    blank = FieldValue()
    definitions = registry.all()
    fields = {definition.key: state.fields.get(definition.key, blank) for definition in definitions}
    values = {
        definition.key: _checked_value(definition, fields[definition.key])
        for definition in definitions
    }
    conclusions = values.get("conclusions")
    conclusions = conclusions if isinstance(conclusions, list) else []

    def substitute(match: re.Match[str]) -> str:
        if match[1] is None:
            raise ExportError("Malformed tag in DOCX template")
        parts = match[1].split(":")
        match parts:
            case ["sex", "Nam" | "Nữ" as sex]:
                return "☒" if state.section_i.sex == sex else "☐"
            case ["date", "exam_date"]:
                return _format_date(state.exam_date)
            case ["date", "birth_date"]:
                return _word_text(_birth_date(state.section_i.birth_date))
            case ["s1", key, count] if key in _SECTION_I:
                blank_text = _dots(count)
                return _word_text(_text(getattr(state.section_i, key)) or blank_text)
            case ["concl", "extra"] if "conclusions" in fields:
                items = filter(None, map(_text, conclusions[3:]))
                return "".join(
                    f'<w:br/><w:t xml:space="preserve">{i}. {_word_text(item)}</w:t>'
                    for i, item in enumerate(items, 4)
                )
            case ["concl", "1" | "2" | "3" as number, count] if "conclusions" in fields:
                index = int(number) - 1
                item = conclusions[index] if index < len(conclusions) else None
                blank_text = _dots(count)
                return _word_text(_text(item) or blank_text)
            case ["note", key, count] if (note_def := registry.get(key)) is not None:
                if note_def.section != "III":
                    raise ExportError("Note tag on a field outside Section III")
                blank_text = _dots(count)
                return _word_text(_text(state.notes.get(f"{key}_note")) or blank_text)
            case [kind, key, *arg] if (definition := registry.get(key)) is not None:
                return _word_text(_field_text(kind, arg, definition, fields[key], values[key]))
            case _:
                raise ExportError("Unknown tag in DOCX template")

    def preserve_space(match: re.Match[str]) -> str:
        if "{{" not in match["text"]:
            return match[0]
        attrs = _XML_SPACE.sub("", match["attrs"])
        return f'<w:t{attrs} xml:space="preserve">{match["text"]}</w:t>'

    # Substitution inspects the template only. Patient text resembling a tag stays literal.
    rendered = _TAG.sub(substitute, _TEXT_NODE.sub(preserve_space, xml))
    if ElementTree.fromstring(rendered).tag != _W + "document":
        raise ExportError("Invalid Word document part")
    return rendered.encode("utf-8")


def render_docx(
    state: ReportState, registry: Registry | None = None, template: bytes | None = None
) -> bytes:
    registry = registry if registry is not None else load_registry()
    output = BytesIO()
    try:
        data = _TEMPLATE.read_bytes() if template is None else template
        with ZipFile(BytesIO(data)) as source, ZipFile(output, "w") as target:
            names = source.namelist()
            if names.count(_DOCUMENT) != 1 or "[Content_Types].xml" not in names:
                raise ExportError("DOCX template is missing required parts")
            document = _render_xml(source.read(_DOCUMENT).decode("utf-8"), state, registry)
            target.comment = source.comment
            for entry in source.infolist():
                target.writestr(
                    entry, document if entry.filename == _DOCUMENT else source.read(entry)
                )
    except (
        BadZipFile,
        ElementTree.ParseError,
        OSError,
        RuntimeError,
        UnicodeError,
        zlib.error,
    ) as exc:
        raise ExportError("Unable to render DOCX template") from exc
    return output.getvalue()
