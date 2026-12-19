from app.ai.extract.output_schema import build_output_schema
from app.domain.fields import load_registry


def test_registry_has_three_fields(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    reg = load_registry()
    assert reg.keys() == ["lvidd", "lvids", "lvef"]
    assert [reg.get(k).unit for k in reg.keys()] == ["mm", "mm", "%"]
    assert "LVIDd" in reg.get("lvidd").aliases
    assert "LVEF" in reg.get("lvef").aliases and "EF" in reg.get("lvef").aliases
    assert reg.get("lvef").label_vi == "Phân suất tống máu thất trái"
    assert reg.get("nope") is None


def test_output_schema_strict():
    schema = build_output_schema(load_registry())
    item = schema["properties"]["candidates"]["items"]
    assert item["properties"]["field"]["enum"] == ["lvidd", "lvids", "lvef"]
    assert schema["additionalProperties"] is False
    assert item["additionalProperties"] is False
    assert set(item["required"]) == set(item["properties"])
