from io import BytesIO
from zipfile import ZipFile

import pytest

from app.domain.fields import load_registry
from app.domain.report import FieldValue, new_report_state
from app.export.docx_renderer import ExportError, format_number, render_docx
from tests.golden.docx_text import DOCUMENT, TEMPLATE, paragraph_texts
from tests.golden.test_empty_render import empty_state


def make_report(**fields: FieldValue) -> list[str]:
    return paragraph_texts(render_docx(empty_state().model_copy(update={"fields": fields})))


def recorded(value, **kwargs) -> FieldValue:
    return FieldValue(value=value, status="recorded", **kwargs)


@pytest.mark.parametrize(
    ("value", "expected"),
    [(46.0, "46"), (46.5, "46.5"), (4.800000000000001, "4.8"), (62, "62"), (-0.0, "0")],
)
def test_number_formatting(value, expected):
    assert format_number(value) == expected


def test_filled_measurements():
    text = make_report(
        lvidd=recorded(46.5, unit="mm", original="4.65 cm"),
        lvef=recorded(62, unit="%"),
        heart_rate=recorded(70, unit="lần/phút"),
        lv_regional_function=recorded("Giảm động vùng thành dưới"),
    )
    pos = text.index("Đường kính thất trái cuối tâm trương (LVIDd)")
    assert text[pos + 1 : pos + 4] == ["46.5", "mm", "." * 16]
    assert {"62", "70 lần/phút", "Giảm động vùng thành dưới"} <= set(text)


def test_enum_and_set_boxes():
    state = empty_state()
    state = new_report_state(state.section_i, state.exam_date, load_registry())
    state.fields.update(
        mitral_valve=recorded(["regurgitation"], detail="Hở nhẹ"),
        modalities=recorded(["2D", "Doppler"]),
        image_quality=recorded("good"),
    )
    assert {
        "☐ Bình thường  ☒ Hở  ☐ Hẹp  Mức độ/nhận xét: Hở nhẹ",
        "☒ 2D  ☐ M-mode  ☒ Doppler",
        "☒ Tốt  ☐ Trung bình  ☐ Hạn chế",
        "☒ Siêu âm tim qua thành ngực",
    } <= set(paragraph_texts(render_docx(state)))


def test_uncertain_prints_like_recorded():
    assert make_report(lvef=FieldValue(value=62, status="uncertain")) == make_report(
        lvef=recorded(62)
    )


def test_not_assessed_each_field_kind():
    blank = FieldValue(status="not_assessed")
    text = make_report(
        lvef=blank, lv_regional_function=blank, lv_contractility=blank, mitral_valve=blank
    )
    assert text.count("Không đánh giá") == 2
    assert sum(line.count("Không đánh giá") for line in text) == 4
    assert "☐ Bình thường  ☐ Giảm nhẹ  ☐ Giảm vừa  ☐ Giảm nặng  Không đánh giá" in text
    assert "☐ Bình thường  ☐ Hở  ☐ Hẹp  Mức độ/nhận xét: " + "." * 32 + "  Không đánh giá" in text


@pytest.mark.parametrize(
    ("birth_date", "expected"), [("1980-03-05", "05/03/1980"), ("khoảng 1980", "khoảng 1980")]
)
def test_section_i_values(birth_date, expected):
    state = empty_state()
    state.section_i.patient_name = "Bệnh nhân tổng hợp"
    state.section_i.patient_code = "SYN-001"
    state.section_i.sex = "Nữ"
    state.section_i.birth_date = birth_date
    state.section_i.address = "Địa chỉ tổng hợp"
    state.section_i.phone = "0000000000"
    state.section_i.indication = "Chỉ định tổng hợp"
    state.section_i.referring_doctor = "Bác sĩ tổng hợp"
    assert {
        "Bệnh nhân tổng hợp",
        "SYN-001",
        "☐ Nam   ☒ Nữ",
        expected,
        "Địa chỉ tổng hợp",
        "0000000000",
        "Chỉ định tổng hợp",
        "Bác sĩ tổng hợp",
        "Ngày thực hiện: 20/12/2026",
    } <= set(paragraph_texts(render_docx(state)))


@pytest.mark.parametrize(
    "conclusions", [[], ["  "], ["Một", "Hai", "Ba"], ["Một", "Hai", "Ba", "Bốn", "Năm"]]
)
def test_conclusion_line_counts(conclusions):
    text = make_report(
        conclusions=recorded(conclusions),
        recommendations=recorded("Khuyến nghị tổng hợp"),
    )
    paragraph = next(line for line in text if line.startswith("1. "))
    expected = [
        f"{i + 1}. {text.strip() or '.' * 120}"
        for i, text in enumerate(conclusions + [""] * (3 - len(conclusions)))
    ]
    assert paragraph.splitlines() == [
        *expected,
        "Đề nghị / khuyến nghị (nếu có): Khuyến nghị tổng hợp",
    ]


def test_markup_and_tag_syntax_in_values_print_literally():
    detail = "<b>&</b> {{val:lvidd:16}}\nDòng hai\tA"
    text = make_report(
        mitral_valve=FieldValue(detail=detail),
        conclusions=recorded(["Một", "Hai", "Ba", "<b>&</b> {{date:exam_date}}"]),
    )
    assert any(line.endswith(detail) for line in text)
    assert any("4. <b>&</b> {{date:exam_date}}" in line for line in text)


def test_missing_field_keys_render_blank():
    empty = make_report()
    legacy = make_report(lvidd=recorded(46.5), lvids=recorded(32), lvef=recorded(62))
    assert [value for before, value in zip(empty, legacy, strict=True) if before != value] == [
        "46.5",
        "32",
        "62",
    ]


@pytest.mark.parametrize(
    ("key", "field"),
    [
        ("lv_contractility", recorded("bogus")),
        ("mitral_valve", recorded(["regurgitation", "bogus"])),
        ("lvef", recorded("62")),
        ("lvidd", recorded(4.65, unit="cm")),
        ("lvef", recorded(float("inf"))),
    ],
)
def test_invalid_field_value_raises(key, field):
    with pytest.raises(ExportError):
        make_report(**{key: field})


@pytest.mark.parametrize(
    "tag",
    [
        b"{{val:unknown:16}}",
        b"{{unknown:lvidd:16}}",
        b"{{note:heart_rate:16}}",
        b"{{note:lvidd:x}}",
        b"{{val:lvidd:wrong}}",
        b"{{val:lvidd:16",
    ],
)
def test_template_rejects_bad_tag(tag):
    output = BytesIO()
    with ZipFile(TEMPLATE) as source, ZipFile(output, "w") as target:
        for entry in source.infolist():
            data = source.read(entry)
            if entry.filename == DOCUMENT:
                data = data.replace(b"{{val:lvidd:16}}", tag)
            target.writestr(entry, data)
    with pytest.raises(ExportError):
        render_docx(empty_state(), template=output.getvalue())


def test_template_rejects_bad_package():
    with pytest.raises(ExportError):
        render_docx(empty_state(), template=b"not a zip")


def test_section_iii_note_prints_in_note_column():
    state = empty_state().model_copy(
        update={"fields": {"la": recorded(41, unit="mm")}, "notes": {"la_note": "Ghi chú <b>&</b>"}}
    )
    text = paragraph_texts(render_docx(state))
    pos = text.index("Đường kính nhĩ trái (LA)")
    assert text[pos + 1 : pos + 4] == ["41", "mm", "Ghi chú <b>&</b>"]


def test_blank_or_unknown_notes_keep_the_dots():
    state = empty_state().model_copy(
        update={"notes": {"la_note": "   ", "heart_rate_note": "x", "bogus": "y"}}
    )
    assert paragraph_texts(render_docx(state)) == paragraph_texts(render_docx(empty_state()))
