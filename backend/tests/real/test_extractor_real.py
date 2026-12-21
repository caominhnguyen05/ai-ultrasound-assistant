import os

import pytest

from app.ai.extract.base import UtteranceInput
from app.ai.extract.openrouter import OpenRouterExtractor
from app.core.config import Settings
from app.domain.fields import load_registry

pytestmark = [
    pytest.mark.real,
    pytest.mark.skipif(os.environ.get("RUN_REAL") != "1", reason="set RUN_REAL=1"),
]


def test_openrouter_extracts_fixed_transcript():
    s = Settings(_env_file=".env")
    ex = OpenRouterExtractor(s.openrouter_api_key or "", s.openrouter_model, timeout_s=60)
    out = ex.extract(
        [UtteranceInput(id="u1", seq=1, text="LVIDd 48 mm, LVIDs 32 mm, EF 62%")], load_registry()
    )
    print(f"\n{out.model} {out.latency_ms} ms {out.candidates}")
    got = {c.field: (c.value, c.unit) for c in out.candidates}
    assert got == {"lvidd": (48, "mm"), "lvids": (32, "mm"), "lvef": (62, "%")}


# Transcripts from the 2026-12-19 browser check (Whisper output, synthetic dictation). Utterances
# with personal talk are left out. Each expected entry must be extracted AND pass the guardrails.
BROWSER_CHECK = [
    ("LVIDD48mm, LVIDS32mm, EF62%.", {("lvidd", 48), ("lvids", 32), ("lvef", 62)}),
    ("LVIDD 48mm, LVIDX 32mm AF 6200F", {("lvidd", 48)}),
    ("LV-IDD 48mm, LV-IDS 32mm, AF 62%", {("lvidd", 48), ("lvids", 32)}),
    ("LVIDD 48mm, LVIDS 32mm, AF 62%", {("lvidd", 48), ("lvids", 32)}),
    (
        "Chỉ số EF là 32% và tôi rất đáng kinh ngạc với cái chỉ số này cũng như là bị nhận "
        "nên làm cái gì đó để tăng chỉ số này lên.",
        {("lvef", 32)},
    ),
    ("LVIDP 48mm, LVIDS và 2mm EF 62%", {("lvef", 62)}),
    ("LVIDD 48mm, LVIDS 32mm, EF 62%.", {("lvidd", 48), ("lvids", 32), ("lvef", 62)}),
    ("LVID-D 48mm, LVID-S 30mm, EF 67%.", {("lvidd", 48), ("lvids", 30), ("lvef", 67)}),
]


@pytest.mark.parametrize("run", [1, 2, 3])
def test_every_utterance_with_a_measurement_yields_accepted_values(run):
    from app.ai.guardrails import apply_guardrails

    s = Settings(_env_file=".env")
    ex = OpenRouterExtractor(s.openrouter_api_key or "", s.openrouter_model, timeout_s=90)
    registry = load_registry()
    inputs = [
        UtteranceInput(id=f"u{i + 1}", seq=i + 1, text=text)
        for i, (text, _) in enumerate(BROWSER_CHECK)
    ]
    # D69: one call per utterance, guardrails on that utterance only (as the service does).
    got = set()
    for u in inputs:
        out = ex.extract([u], registry)
        result = apply_guardrails(out.candidates, {u.id: u.text}, registry)
        got |= {
            (a.utterance_id, a.field, int(a.value))
            for a in result.accepted
            if isinstance(a.value, (int, float))
        }
    missing = [
        (f"u{i + 1}", field, value)
        for i, (_, expected) in enumerate(BROWSER_CHECK)
        for field, value in sorted(expected)
        if (f"u{i + 1}", field, value) not in got
    ]
    print(f"\nrun {run}: missing={missing}")
    assert not missing


# Full synthetic cases (fixtures/synthetic/scripts/S2-full-cases.md). Numbers are asserted;
# other listed fields must not stay unrecorded; everything else is printed for the record.
FULL_CASES = {
    "FULL-01": (
        [
            "Siêu âm tim qua thành ngực, khảo sát 2D, M-mode và Doppler, chất lượng hình ảnh "
            "trung bình. Nhịp tim 78 lần/phút.",
            "LVIDd 52 mm, LVIDs 38 mm, EF 52%, FS 27%.",
            "LA 41 mm, Ao 30 mm, RV 24 mm.",
            "Vận tốc tối đa qua van động mạch chủ 1,4 m/s. PASP 35 mmHg.",
            "Giảm vận động nhẹ vùng thành dưới. Chức năng tâm trương thất trái rối loạn độ 1.",
            "Buồng tim giãn nhẹ thất trái. Chức năng co bóp thất trái giảm nhẹ.",
            "Van hai lá hở nhẹ. Van động mạch chủ bình thường. Van ba lá hở nhẹ. Màng ngoài tim "
            "không tràn dịch.",
            "Kết luận: giãn nhẹ thất trái, giảm nhẹ chức năng tâm thu thất trái. Hở van hai lá "
            "nhẹ.",
            "Đề nghị theo dõi siêu âm tim sau sáu tháng.",
        ],
        {"heart_rate": 78, "lvidd": 52, "lvids": 38, "lvef": 52, "fs": 27, "la": 41, "ao": 30,
         "rv": 24, "av_peak_velocity": 1.4, "pasp": 35},
        {"modalities": ["2D", "M-mode", "Doppler"], "image_quality": "fair",
         "lv_contractility": "mild", "aortic_valve": ["normal"]},
        ["lv_regional_function", "lv_diastolic_function", "chambers", "mitral_valve",
         "tricuspid_pulmonary_valve", "pericardium_other", "recommendations", "conclusions"],
    ),
    "FULL-02": (
        [
            "Khảo sát 2D và Doppler, chất lượng hình ảnh hạn chế. Nhịp tim 96 lần/phút.",
            "LVIDd 6,1 cm, LVIDs 5,0 cm, EF 30%.",
            "EF 32%, à nhầm, EF 28%. FS 18%.",
            "LA 48 mm, Ao 33, RV 29 mm.",
            "Áp lực động mạch phổi ước tính 55 mmHg.",
            "Buồng tim giãn thất trái và nhĩ trái. Chức năng co bóp thất trái giảm nặng.",
            "Van hai lá hở vừa. Van động mạch chủ hở nhẹ và hẹp nhẹ. Van ba lá hở vừa. Màng ngoài "
            "tim không đánh giá.",
            "Kết luận: bệnh cơ tim giãn, giảm nặng chức năng tâm thu thất trái. Hở van hai lá "
            "vừa. Tăng áp động mạch phổi.",
            "Đề nghị khám chuyên khoa tim mạch.",
        ],
        {"heart_rate": 96, "lvidd": 61, "lvids": 50, "lvef": 28, "fs": 18, "la": 48, "ao": 33,
         "rv": 29, "pasp": 55},
        {"image_quality": "limited", "lv_contractility": "severe",
         "aortic_valve": ["regurgitation", "stenosis"]},
        ["chambers", "mitral_valve", "tricuspid_pulmonary_valve",
         "recommendations", "conclusions"],
    ),
    "FULL-03": (
        [
            "Siêu âm tim qua thành ngực, 2D, M-mode, Doppler. Chất lượng hình ảnh tốt. Nhịp tim "
            "70 lần/phút.",
            "LVIDd 46 mm, LVIDs 29 mm, EF 65%, FS 37%. LA 32 mm, Ao 28 mm, RV 22 mm.",
            "Không rối loạn vận động vùng. Chức năng tâm trương thất trái bình thường.",
            "Buồng tim kích thước bình thường. Chức năng co bóp thất trái bình thường. Các van "
            "tim bình thường. Màng ngoài tim không ghi nhận bất thường.",
            "Kết luận: hình ảnh siêu âm tim trong giới hạn bình thường.",
        ],
        {"heart_rate": 70, "lvidd": 46, "lvids": 29, "lvef": 65, "fs": 37, "la": 32, "ao": 28,
         "rv": 22},
        {"image_quality": "good", "chambers": "normal", "lv_contractility": "normal",
         "pericardium_other": "no_abnormality"},
        ["lv_regional_function", "lv_diastolic_function", "conclusions"],
    ),
}  # fmt: skip


@pytest.mark.parametrize("case", list(FULL_CASES))
def test_full_cases_per_utterance(case):
    from datetime import date

    from app.ai.guardrails import apply_guardrails
    from app.domain.merge import rebuild_report
    from app.domain.report import SectionI, new_report_state
    from app.domain.utterance_result import UtteranceResult

    texts, numbers, choices, recorded = FULL_CASES[case]
    s = Settings(_env_file=".env")
    ex = OpenRouterExtractor(s.openrouter_api_key or "", s.openrouter_model, timeout_s=90)
    registry = load_registry()
    results, rejected = [], []
    for i, text in enumerate(texts):
        u = UtteranceInput(id=f"u{i + 1}", seq=i + 1, text=text)
        out = ex.extract([u], registry)
        checked = apply_guardrails(out.candidates, {u.id: u.text}, registry)
        results.append(UtteranceResult(u.id, u.seq, text, checked.accepted, checked.rejected))
        rejected += checked.rejected
    state = new_report_state(SectionI(patient_name="A", patient_code="1"), date.today(), registry)
    fields = rebuild_report(state, results, registry).fields
    print(f"\n{case}")
    for key, f in fields.items():
        if f.status != "unrecorded":
            extra = f" detail={f.detail!r}" if f.detail else ""
            print(f"  {key}: {f.value!r} {f.unit or ''} [{f.status}] {f.warnings}{extra}")
    for r in rejected:
        print(f"  REJECTED {r.field} {r.value!r} {r.reason.value} quote={r.quote!r}")
    missing = [k for k in [*numbers, *choices, *recorded] if fields[k].status == "unrecorded"]
    wrong = {k: fields[k].value for k, v in numbers.items() if fields[k].value != v}
    wrong |= {k: fields[k].value for k, v in choices.items() if fields[k].value != v}
    print(f"  missing={missing} wrong={wrong}")
    assert not missing and not wrong


# Whisper output of the recorded full-01/full-02 audio (2026-12-21): the conclusion keyword may be
# misheard ("Cách luận") or written without a colon. Each conclusion must still be a [list] item.
MISHEARD_CONCLUSIONS = [
    (
        "Kết luận Giãn nhẹ thất trái Giảm nhẹ chức năng tâm thu thất trái Hở văn 2 là nhẹ",
        3,
    ),
    (
        "Cách luận bệnh cơ tim giãn, giảm nặng chức năng tâm thu tất trái, hở văn hai lá vừa, "
        "tăng áp động mạch phổi",
        4,
    ),
]


@pytest.mark.parametrize("run", [1, 2, 3])
@pytest.mark.parametrize(("text", "count"), MISHEARD_CONCLUSIONS)
def test_conclusions_found_when_keyword_misheard(text, count, run):
    from app.ai.guardrails import apply_guardrails

    s = Settings(_env_file=".env")
    ex = OpenRouterExtractor(s.openrouter_api_key or "", s.openrouter_model, timeout_s=60)
    registry = load_registry()
    u = UtteranceInput(id="u1", seq=1, text=text)
    checked = apply_guardrails(ex.extract([u], registry).candidates, {u.id: text}, registry)
    items = [a.value for a in checked.accepted if a.field == "conclusions"]
    print(f"\nrun {run}: {items} rejected={[(r.field, r.reason.value) for r in checked.rejected]}")
    assert len(items) == count


# "Not assessed" is never recorded from dictation (D41 superseded): the field stays empty, and in
# particular an enum row must not become "Có" with the words "không đánh giá" as its detail.
NOT_ASSESSED = [
    "Màng ngoài tim không đánh giá.",
    "Van hai lá hở vừa. Van ba lá hở vừa. Màng ngoài tim không đánh giá.",
    "Màng ngoài tim không khảo sát được do cửa sổ siêu âm kém.",
]


@pytest.mark.parametrize("run", [1, 2])
@pytest.mark.parametrize("text", NOT_ASSESSED)
def test_not_assessed_statement_fills_nothing(text, run):
    from app.ai.guardrails import apply_guardrails

    s = Settings(_env_file=".env")
    ex = OpenRouterExtractor(s.openrouter_api_key or "", s.openrouter_model, timeout_s=60)
    registry = load_registry()
    u = UtteranceInput(id="u1", seq=1, text=text)
    checked = apply_guardrails(ex.extract([u], registry).candidates, {u.id: text}, registry)
    got = [(a.field, a.value, a.detail) for a in checked.accepted if a.field == "pericardium_other"]
    print(f"\nrun {run}: {got}")
    assert not got
