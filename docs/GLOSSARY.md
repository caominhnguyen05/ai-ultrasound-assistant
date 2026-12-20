# Glossary — cardiac ultrasound terms

Shared vocabulary for `backend/config/fields.yaml`, the Whisper glossary prompt, the extraction prompt, UI labels and tests. Vietnamese labels are copied verbatim from the reference form ([templates/ultrasound_report_template.docx](templates/ultrasound_report_template.docx)); this terminology is the hospital standard (D02). Field keys are the implementation keys used in [SPEC.md](SPEC.md) §4.1.

Spoken forms: doctors are assumed to say the abbreviations as written (D22). Add other spoken variants only when the user or a clinician confirms them, or they are observed in synthetic recordings; never invent them.

## Section I — patient (manual entry only)
| Key | Vietnamese label |
|---|---|
| `patient.full_name` | Họ và tên |
| `patient.patient_id` | Mã người bệnh |
| `patient.birth_date` | Ngày sinh |
| `patient.sex` | Giới tính (Nam / Nữ) |
| `patient.address` | Địa chỉ |
| `patient.phone` | Số điện thoại |
| `patient.indication` | Chẩn đoán/Chỉ định |
| `patient.referring_doctor` | Bác sĩ chỉ định |

## Section II — technical information
| Key | Vietnamese label | Options on form |
|---|---|---|
| `method` | Phương pháp | Siêu âm tim qua thành ngực (default ticked, D35) |
| `modalities` | Kiểu khảo sát | 2D · M-mode · Doppler |
| `image_quality` | Chất lượng hình ảnh | Tốt · Trung bình · Hạn chế |
| `heart_rate` | Nhịp tim | lần/phút |

## Section III — measurements
| Key | Vietnamese label (form) | English | Unit | Spoken (default) |
|---|---|---|---|---|
| `lvidd` | Đường kính thất trái cuối tâm trương | LV internal diameter, end-diastole | mm | LVIDd |
| `lvids` | Đường kính thất trái cuối tâm thu | LV internal diameter, end-systole | mm | LVIDs |
| `lvef` | Phân suất tống máu thất trái | LV ejection fraction | % | EF, LVEF |
| `fs` | Phân suất co ngắn sợi cơ | Fractional shortening | % | FS |
| `la` | Đường kính nhĩ trái | Left atrial diameter | mm | LA |
| `ao` | Đường kính gốc động mạch chủ | Aortic root diameter | mm | Ao |
| `rv` | Đường kính thất phải | Right ventricular diameter | mm | RV |
| `lv_regional_function` | Vận động vùng / chức năng thất trái | LV regional wall motion / function | text | — |
| `lv_diastolic_function` | Chức năng tâm trương thất trái | LV diastolic function | text | — |
| `av_peak_velocity` | Vận tốc tối đa qua van động mạch chủ | Peak aortic valve velocity | m/s | — |
| `pasp` | Áp lực động mạch phổi ước tính | Estimated PA systolic pressure | mmHg | PASP |

Each row also has a manual-only notes field `<key>_note` ("Ghi chú / tham chiếu").

## Section IV — structure and function
| Key | Vietnamese label | Options on form |
|---|---|---|
| `chambers` | Buồng tim | Kích thước bình thường · Giãn (ghi rõ) |
| `lv_contractility` | Chức năng co bóp thất trái | Bình thường · Giảm nhẹ · Giảm vừa · Giảm nặng |
| `mitral_valve` | Van hai lá | Bình thường · Hở · Hẹp + Mức độ/nhận xét |
| `aortic_valve` | Van động mạch chủ | Bình thường · Hở · Hẹp + Mức độ/nhận xét |
| `tricuspid_pulmonary_valve` | Van ba lá / van ĐMP (one row on the form, D72) | Bình thường · Bất thường + Mức độ/nhận xét |
| `pericardium_other` | Màng ngoài tim / khác | Không ghi nhận bất thường · Có (text) |

No valve group alias list: the LLM decides where a group statement such as "các van tim bình thường" belongs (D72).

## Section V–VI
| Key | Vietnamese label |
|---|---|
| `conclusions[]` | Kết luận 1, 2, 3 (more allowed, D39) |
| `recommendations` | Đề nghị / khuyến nghị (nếu có) |
| — | Bác sĩ thực hiện / Bác sĩ đọc kết quả (blank in MVP, D52) |

## Field status (UI labels)
| Status | Meaning | UI label |
|---|---|---|
| `unrecorded` | Nothing dictated or entered | Chưa ghi nhận |
| `recorded` | Explicitly dictated or entered | Đã ghi nhận |
| `uncertain` | Extracted but ambiguous (e.g. unit missing) | Cần xác nhận |
| `not_assessed` | The doctor chose "Không đánh giá" in the editor (never set by dictation) | Không đánh giá |

## Abbreviations
| Abbreviation | Meaning |
|---|---|
| ĐMC / ĐMP | Động mạch chủ (aorta) / động mạch phổi (pulmonary artery) |
| ASR | Automatic speech recognition (speech-to-text) |
| VAD | Voice activity detection (automatic start/stop of speech) |
| WER | Word error rate |
| PHI | Protected health information |
