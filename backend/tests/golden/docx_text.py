from io import BytesIO
from pathlib import Path
from xml.etree import ElementTree
from zipfile import ZipFile

BACKEND = Path(__file__).resolve().parents[2]
ORIGINAL = BACKEND.parent / "docs/templates/ultrasound_report_template.docx"
TEMPLATE = BACKEND / "templates/cardiac_report.docx"
DOCUMENT = "word/document.xml"
W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"


def document_xml(docx: bytes) -> bytes:
    with ZipFile(BytesIO(docx)) as package:
        return package.read(DOCUMENT)


def paragraph_texts(docx: bytes) -> list[str]:
    root = ElementTree.fromstring(document_xml(docx))
    special = {W + "br": "\n", W + "tab": "\t"}
    return [
        "".join(
            node.text or "" if node.tag == W + "t" else special.get(node.tag, "")
            for node in paragraph.iter()
        )
        for paragraph in root.iter(W + "p")
    ]
