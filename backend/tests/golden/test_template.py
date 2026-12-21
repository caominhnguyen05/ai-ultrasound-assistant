import re
from hashlib import sha256
from xml.etree import ElementTree
from zipfile import ZipFile

import pytest

from app.domain.fields import load_registry
from scripts.build_template import build_template
from tests.golden.docx_text import DOCUMENT, ORIGINAL, TEMPLATE, W, document_xml


def test_template_exists_and_is_valid_zip():
    with ZipFile(TEMPLATE) as package:
        assert package.testzip() is None
        assert ElementTree.fromstring(package.read(DOCUMENT)).tag == W + "document"


def test_original_template_is_unchanged():
    assert sha256(ORIGINAL.read_bytes()).hexdigest() == (
        "a4aa1e5346620983ec94420cb67b12c9e074599fae587b4bc4d9a3ca5de5a51b"
    )


def test_builder_is_reproducible(tmp_path):
    target = tmp_path / "built.docx"
    build_template(ORIGINAL, target)
    assert document_xml(target.read_bytes()) == document_xml(TEMPLATE.read_bytes())
    with ZipFile(ORIGINAL) as source, ZipFile(target) as built:
        assert source.namelist() == built.namelist()
        for name in source.namelist():
            assert source.getinfo(name).compress_type == built.getinfo(name).compress_type
            if name != DOCUMENT:
                assert source.read(name) == built.read(name)


def test_builder_refuses_to_overwrite_reference():
    with pytest.raises(ValueError, match="source"):
        build_template(ORIGINAL, ORIGINAL)


def test_every_registry_field_is_tagged():
    xml = document_xml(TEMPLATE.read_bytes()).decode()
    tags = set(re.findall(r"\{\{([^{}]+)\}\}", xml))
    registry = load_registry()
    keys = {
        "conclusions" if kind == "concl" else key
        for kind, key, *_ in (tag.split(":") for tag in tags)
        if kind in ("val", "box", "detail", "na", "concl")
    }
    assert keys == set(registry.keys())
    for field in registry.all():
        assert {tag for tag in tags if tag.startswith(f"box:{field.key}:")} == {
            f"box:{field.key}:{option.code}" for option in field.options
        }


def test_only_intended_blanks_remain():
    xml = document_xml(TEMPLATE.read_bytes()).decode()
    root = ElementTree.fromstring(re.sub(r"\{\{[^{}]+\}\}", "", xml))
    blanks = {
        (ti, ri, ci)
        for ti, table in enumerate(root.iter(W + "tbl"))
        for ri, row in enumerate(table.findall(W + "tr"))
        for ci, cell in enumerate(row.findall(W + "tc"))
        if any(re.search(r"\.{4,}", node.text or "") for node in cell.iter(W + "t"))
    }
    assert blanks == {(0, 0, 0), (0, 0, 1), (0, 1, 0), (6, 2, 0), (6, 2, 1)}
    assert "☐" not in xml


def test_every_section_iii_field_has_a_note_tag():
    xml = document_xml(TEMPLATE.read_bytes()).decode()
    notes = {tag.split(":")[1] for tag in re.findall(r"\{\{(note:[^{}]+)\}\}", xml)}
    assert notes == {field.key for field in load_registry().all() if field.section == "III"}
