import pytest

from app.domain.fields import load_registry

REG = load_registry()

KEYS = [
    "method", "modalities", "image_quality", "heart_rate",
    "lvidd", "lvids", "lvef", "fs", "la", "ao", "rv",
    "lv_regional_function", "lv_diastolic_function", "av_peak_velocity", "pasp",
    "chambers", "lv_contractility", "mitral_valve", "aortic_valve",
    "tricuspid_pulmonary_valve", "pericardium_other",
    "conclusions", "recommendations",
]  # fmt: skip


def test_registry_mirrors_template_rows():
    assert REG.keys() == KEYS


def test_tricuspid_and_pulmonary_are_one_field():
    assert REG.get("tricuspid_pulmonary_valve").label_vi == "Van ba lá / van ĐMP"
    assert REG.get("tricuspid_valve") is None and REG.get("pulmonary_valve") is None


def test_number_fields_have_unit_and_form_label_alias():
    numbers = [f for f in REG.all() if f.type == "number"]
    assert len(numbers) == 10
    for f in numbers:
        assert f.unit, f.key
        assert f.label_vi in f.aliases, f.key


def test_choice_fields_have_options():
    for f in REG.all():
        if f.type in ("enum", "set"):
            assert f.options, f.key
        else:
            assert not f.options, f.key
    mitral = REG.get("mitral_valve")
    assert [(o.code, o.label_vi) for o in mitral.options] == [
        ("normal", "Bình thường"),
        ("regurgitation", "Hở"),
        ("stenosis", "Hẹp"),
    ]
    assert mitral.detail_label == "Mức độ/nhận xét"


def test_method_defaults_to_transthoracic():
    method = REG.get("method")
    assert method.default == "transthoracic"
    assert method.options[0].label_vi == "Siêu âm tim qua thành ngực"


def test_cm_conversion_on_diameters():
    conv = REG.get("lvidd").conversions[0]
    assert (conv.unit, conv.factor, conv.aliases) == ("cm", 10.0, ("cm",))
    assert REG.get("lvef").conversions == ()


def test_option_codes_are_unique_union():
    codes = REG.option_codes()
    assert len(codes) == len(set(codes))
    assert {"regurgitation", "2D", "transthoracic", "no_abnormality"} <= set(codes)


def test_load_registry_rejects_enum_without_options(tmp_path):
    path = tmp_path / "f.yaml"
    path.write_text(
        "fields:\n  - key: x\n    label_vi: X\n    section: IV\n    type: enum\n",
        encoding="utf-8",
    )
    with pytest.raises(ValueError):
        load_registry(path)
