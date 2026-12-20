# S2 full synthetic cases — dictation scripts
Used by S2-QA1 (live dictation), P07 fixtures and `backend/tests/real/test_extractor_real.py::test_full_cases_per_utterance`. All content is invented, with no real patient. Each line is one push-to-talk utterance.

**FULL-01 (mildly abnormal)**
1. Siêu âm tim qua thành ngực, khảo sát 2D, M-mode và Doppler, chất lượng hình ảnh trung bình. Nhịp tim 78 lần/phút.
2. LVIDd 52 mm, LVIDs 38 mm, EF 52%, FS 27%.
3. LA 41 mm, Ao 30 mm, RV 24 mm.
4. Vận tốc tối đa qua van động mạch chủ 1,4 m/s. PASP 35 mmHg.
5. Giảm vận động nhẹ vùng thành dưới. Chức năng tâm trương thất trái rối loạn độ 1.
6. Buồng tim giãn nhẹ thất trái. Chức năng co bóp thất trái giảm nhẹ.
7. Van hai lá hở nhẹ. Van động mạch chủ bình thường. Van ba lá hở nhẹ. Màng ngoài tim không tràn dịch.
8. Kết luận: giãn nhẹ thất trái, giảm nhẹ chức năng tâm thu thất trái. Hở van hai lá nhẹ.
9. Đề nghị theo dõi siêu âm tim sau sáu tháng.

Expected:
- Numbers: heart_rate 78, lvidd 52, lvids 38, lvef 52, fs 27, la 41, ao 30, rv 24, av_peak_velocity 1.4, pasp 35.
- Fields: modalities `[2D, M-mode, Doppler]`, image_quality fair, lv_contractility mild, mitral_valve contains regurgitation, aortic_valve `[normal]`.
- Recorded: lv_regional_function, lv_diastolic_function, chambers, tricuspid_pulmonary_valve, pericardium_other, recommendations; conclusions ≥ 2.

**FULL-02 (corrections, cm, missing unit, not assessed)**
1. Khảo sát 2D và Doppler, chất lượng hình ảnh hạn chế. Nhịp tim 96 lần/phút.
2. LVIDd 6,1 cm, LVIDs 5,0 cm, EF 30%.
3. EF 32%, à nhầm, EF 28%. FS 18%.
4. LA 48 mm, Ao 33, RV 29 mm.
5. Áp lực động mạch phổi ước tính 55 mmHg.
6. Buồng tim giãn thất trái và nhĩ trái. Chức năng co bóp thất trái giảm nặng.
7. Van hai lá hở vừa. Van động mạch chủ hở nhẹ và hẹp nhẹ. Van ba lá hở vừa. Màng ngoài tim không đánh giá.
8. Kết luận: bệnh cơ tim giãn, giảm nặng chức năng tâm thu thất trái. Hở van hai lá vừa. Tăng áp động mạch phổi.
9. Đề nghị khám chuyên khoa tim mạch.

Expected:
- Numbers: heart_rate 96, lvidd 61 (original "6,1 cm"), lvids 50, lvef 28 with `earlier_value_differs`, fs 18, la 48, ao 33 (uncertain, `unit_missing`), rv 29, pasp 55.
- Fields: image_quality limited, lv_contractility severe, aortic_valve `[regurgitation, stenosis]`, pericardium_other stays unrecorded ("không đánh giá" is not recorded by dictation).
- Recorded: chambers, mitral_valve, tricuspid_pulmonary_valve, recommendations; conclusions ≥ 2.

**FULL-03 (normal)**
1. Siêu âm tim qua thành ngực, 2D, M-mode, Doppler. Chất lượng hình ảnh tốt. Nhịp tim 70 lần/phút.
2. LVIDd 46 mm, LVIDs 29 mm, EF 65%, FS 37%. LA 32 mm, Ao 28 mm, RV 22 mm.
3. Không rối loạn vận động vùng. Chức năng tâm trương thất trái bình thường.
4. Buồng tim kích thước bình thường. Chức năng co bóp thất trái bình thường. Các van tim bình thường. Màng ngoài tim không ghi nhận bất thường.
5. Kết luận: hình ảnh siêu âm tim trong giới hạn bình thường.

Expected:
- Numbers: heart_rate 70, lvidd 46, lvids 29, lvef 65, fs 37, la 32, ao 28, rv 22.
- Fields: image_quality good, chambers normal, lv_contractility normal, pericardium_other no_abnormality.
- Recorded: lv_regional_function, lv_diastolic_function; conclusions = 1.
- Valves after "Các van tim bình thường" are the LLM's choice (D72): print them, do not assert.
