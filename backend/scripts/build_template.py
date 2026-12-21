"""Derive the tagged DOCX from the reference form without changing its formatting."""

import argparse
import re
from io import BytesIO
from pathlib import Path
from xml.etree import ElementTree
from xml.sax.saxutils import escape
from zipfile import ZipFile

BACKEND = Path(__file__).resolve().parents[1]
ORIGINAL = BACKEND.parent / "docs/templates/ultrasound_report_template.docx"
TARGET = BACKEND / "templates/cardiac_report.docx"
DOCUMENT = "word/document.xml"
W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"

_TEXT = re.compile(r"(<w:t(?:\s[^>]*)?>)([^<]*)(</w:t>)")
_TAG = re.compile(r"\{\{([^{}]+)\}\}")
_DOTS = re.compile(r"\.{4,}")
_DATE_BLANK = "........../........../.........."

_MEASUREMENTS = (
    "lvidd",
    "lvids",
    "lvef",
    "fs",
    "la",
    "ao",
    "rv",
    "lv_regional_function",
    "lv_diastolic_function",
    "av_peak_velocity",
    "pasp",
)
_VALVE_OPTIONS = (("normal", "Bình thường"), ("regurgitation", "Hở"), ("stenosis", "Hẹp"))
_VALVE_DETAIL = "Mức độ/nhận xét: "


def _choice(key: str, options: tuple[tuple[str, str], ...], detail: str = "") -> str:
    text = "  ".join(f"{{{{box:{key}:{code}}}}} {label}" for code, label in options)
    if detail:
        text += f"  {detail}{{{{detail:{key}}}}}"
    return f"{text}{{{{na:{key}}}}}"


_SLOTS = {
    (0, 1, 1): ("Ngày thực hiện: {{date:exam_date}}",),
    (1, 0, 1): ("{{s1:patient_name}}",),
    (1, 0, 3): ("{{s1:patient_code}}",),
    (1, 1, 1): ("{{date:birth_date}}",),
    (1, 1, 3): ("{{sex:Nam}} Nam   {{sex:Nữ}} Nữ",),
    (1, 2, 1): ("{{s1:address}}",),
    (1, 2, 3): ("{{s1:phone}}",),
    (1, 3, 1): ("{{s1:indication}}",),
    (1, 3, 3): ("{{s1:referring_doctor}}",),
    (2, 0, 1): (_choice("method", (("transthoracic", "Siêu âm tim qua thành ngực"),)),),
    (2, 0, 3): (
        _choice("modalities", (("2D", "2D"), ("M-mode", "M-mode"), ("Doppler", "Doppler"))),
    ),
    (2, 1, 1): (
        _choice("image_quality", (("good", "Tốt"), ("fair", "Trung bình"), ("limited", "Hạn chế"))),
    ),
    (2, 1, 3): ("{{val:heart_rate}} lần/phút",),
    **{(3, row, 1): (f"{{{{val:{key}}}}}",) for row, key in enumerate(_MEASUREMENTS, 1)},
    **{(3, row, 3): (f"{{{{note:{key}}}}}",) for row, key in enumerate(_MEASUREMENTS, 1)},
    (4, 0, 1): (
        "{{box:chambers:normal}} Kích thước bình thường  {{box:chambers:dilated}} "
        "Giãn (ghi rõ): {{detail:chambers}}{{na:chambers}}",
    ),
    (4, 1, 1): (
        _choice(
            "lv_contractility",
            (
                ("normal", "Bình thường"),
                ("mild", "Giảm nhẹ"),
                ("moderate", "Giảm vừa"),
                ("severe", "Giảm nặng"),
            ),
        ),
    ),
    (4, 2, 1): (_choice("mitral_valve", _VALVE_OPTIONS, _VALVE_DETAIL),),
    (4, 3, 1): (_choice("aortic_valve", _VALVE_OPTIONS, _VALVE_DETAIL),),
    (4, 4, 1): (
        _choice(
            "tricuspid_pulmonary_valve",
            (("normal", "Bình thường"), ("abnormal", "Bất thường")),
            _VALVE_DETAIL,
        ),
    ),
    (4, 5, 1): (
        "{{box:pericardium_other:no_abnormality}} Không ghi nhận bất thường  "
        "{{box:pericardium_other:present}} Có: "
        "{{detail:pericardium_other}}{{na:pericardium_other}}",
    ),
    (5, 0, 0): (
        "1. {{concl:1}}",
        "2. {{concl:2}}",
        "3. {{concl:3}}",
        "Đề nghị / khuyến nghị (nếu có): {{val:recommendations}}",
    ),
}


def _bind(original: str, slots: str) -> str:
    """Fill tag dot counts and verify the exact source label and option spacing."""
    dots = iter(_DOTS.findall(original))
    expected = []
    index = 0
    tagged = slots
    for tag in _TAG.finditer(slots):
        kind = tag[1].split(":", 1)[0]
        expected.append(slots[index : tag.start()])
        index = tag.end()
        if kind in {"box", "sex"}:
            expected.append("☐")
        elif kind == "date":
            expected.append(_DATE_BLANK)
        elif kind != "na":
            blank = next(dots, None)
            if blank is None:
                raise ValueError("Source template is missing a dotted blank")
            expected.append(blank)
            tagged = tagged.replace(tag[0], f"{{{{{tag[1]}:{len(blank)}}}}}", 1)
    expected.append(slots[index:])
    if "".join(expected) != original:
        raise ValueError("Source template text does not match the slot")
    return tagged


def _tag_document(xml: str) -> str:
    root = ElementTree.fromstring(xml)
    tables = list(root.iter(W + "tbl"))
    nodes = list(root.iter(W + "t"))
    matches = list(_TEXT.finditer(xml))
    if len(tables) != 7 or len(nodes) != len(matches):
        raise ValueError("Source template has unexpected tables or text nodes")
    positions = {node: idx for idx, node in enumerate(nodes)}
    edits = {}
    for (table, row, cell), slots in _SLOTS.items():
        try:
            target = tables[table].findall(W + "tr")[row].findall(W + "tc")[cell]
            for node, slot in zip(target.iter(W + "t"), slots, strict=True):
                edits[positions[node]] = _bind(node.text or "", slot)
        except (IndexError, ValueError) as exc:
            raise ValueError(f"Unexpected source template cell {(table, row, cell)}") from exc

    third = tables[5].find(W + "tr/" + W + "tc")
    assert third is not None  # The table and cell were already checked by _SLOTS.
    extra_after = positions[list(third.iter(W + "t"))[2]]
    if not xml.startswith("<w:br/>", matches[extra_after].end()):
        raise ValueError("Source template is missing the break after conclusion 3")

    parts = []
    offset = 0
    for pos, replacement in sorted(edits.items()):
        match = matches[pos]
        parts.extend((xml[offset : match.start(2)], escape(replacement), match[3]))
        if pos == extra_after:
            parts.append("{{concl:extra}}")
        offset = match.end()
    parts.append(xml[offset:])
    return "".join(parts)


def build_template(original: Path, target: Path) -> None:
    if original.resolve() == target.resolve() or (target.exists() and original.samefile(target)):
        raise ValueError("The target must differ from the source reference")
    result = BytesIO()
    with ZipFile(original) as source, ZipFile(result, "w") as output:
        document = _tag_document(source.read(DOCUMENT).decode("utf-8")).encode("utf-8")
        output.comment = source.comment
        for entry in source.infolist():
            output.writestr(entry, document if entry.filename == DOCUMENT else source.read(entry))
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(result.getvalue())


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=ORIGINAL)
    parser.add_argument("--target", type=Path, default=TARGET)
    args = parser.parse_args()
    build_template(args.source, args.target)
