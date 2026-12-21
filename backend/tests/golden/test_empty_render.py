from datetime import date
from io import BytesIO
from xml.etree import ElementTree
from zipfile import ZipFile

from app.domain.report import ReportState, SectionI
from app.export.docx_renderer import render_docx
from tests.golden.docx_text import DOCUMENT, ORIGINAL, TEMPLATE, W, document_xml, paragraph_texts


def empty_state() -> ReportState:
    return ReportState(
        section_i=SectionI(patient_name="", patient_code=""),
        exam_date=date(2026, 12, 20),
        fields={},
    )


def test_empty_report_reproduces_original_text():
    reference = paragraph_texts(ORIGINAL.read_bytes())
    assert reference.count("Ngày thực hiện: ........../........../..........") == 1
    expected = [
        "Ngày thực hiện: 20/12/2026" if text.startswith("Ngày thực hiện: ") else text
        for text in reference
    ]
    assert paragraph_texts(render_docx(empty_state())) == expected


def test_render_keeps_other_parts_identical():
    with ZipFile(BytesIO(render_docx(empty_state()))) as rendered, ZipFile(TEMPLATE) as source:
        assert rendered.namelist() == source.namelist()
        for name in source.namelist():
            if name != DOCUMENT:
                assert source.read(name) == rendered.read(name)


def test_output_is_well_formed():
    xml = document_xml(render_docx(empty_state()))
    assert ElementTree.fromstring(xml).tag == W + "document"
    assert b"{{" not in xml
