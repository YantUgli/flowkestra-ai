"""Tes murni (tanpa database) untuk prompt dan validasi jawaban penjelasan evaluasi."""
import json

import pytest
from pydantic import ValidationError

from app.agen.jelaskan_evaluasi import StageInput, build_answer_schema, build_messages

SAMPLE_STAGES = [
    StageInput(label="reach", target=20000, result=14200, status="tidak_tercapai"),
    StageInput(label="klik WhatsApp", target=400, result=400, status="tercapai"),
    StageInput(label="order", target=40, result=None, status="belum_bisa_dinilai"),
]
SAMPLE_REVENUE = 7430400


def _all_json_strings(value):
    if isinstance(value, str):
        yield value
    elif isinstance(value, dict):
        for key, item in value.items():
            yield key
            yield from _all_json_strings(item)
    elif isinstance(value, list):
        for item in value:
            yield from _all_json_strings(item)


def test_schema_name():
    schema = build_answer_schema(SAMPLE_STAGES, SAMPLE_REVENUE)
    assert schema.__name__ == "EvaluationAnswer"


def test_build_messages_format_and_no_underscore():
    messages = build_messages(SAMPLE_STAGES, finished=True, revenue=SAMPLE_REVENUE)
    assert [m["role"] for m in messages] == ["system", "user"]

    system_text = messages[0]["content"]
    assert "kemungkinan" in system_text
    assert "dua kali lipat" in system_text
    assert "setengah" in system_text
    assert "ribu" in system_text
    assert "juta" in system_text
    assert "tanggal" in system_text
    assert "daftar bernomor" in system_text

    payload = json.loads(messages[1]["content"])
    assert payload["selesai"] is True
    assert payload["omzet"] == 7430400
    assert payload["penulisan"]["omzet"] == "7.430.400"

    reach, wa, order = payload["tahap"]
    assert reach == {
        "tahap": "reach",
        "status": "tidak tercapai",
        "target": 20000,
        "hasil": 14200,
        "selisih": 5800,
        "persen": 71,
        "penulisan": {
            "target": "20.000",
            "hasil": "14.200",
            "selisih": "5.800",
            "persen": "71%",
        },
    }
    assert wa["tahap"] == "klik WhatsApp"
    assert wa["status"] == "tercapai"
    assert wa["selisih"] == 0
    assert wa["persen"] == 100
    assert order == {
        "tahap": "order",
        "status": "belum bisa dinilai",
        "target": 40,
        "hasil": None,
        "selisih": None,
        "persen": None,
        "penulisan": {
            "target": "40",
            "hasil": None,
            "selisih": None,
            "persen": None,
        },
    }

    for text_value in _all_json_strings(payload):
        assert "_" not in text_value


def test_percent_rounds_down_and_handles_zero_target():
    stages = [
        StageInput(label="reach", target=1000, result=996, status="tidak_tercapai"),
        StageInput(label="klik WhatsApp", target=100, result=29, status="tidak_tercapai"),
        StageInput(label="order", target=0, result=5, status="tercapai"),
    ]
    payload = json.loads(build_messages(stages, finished=True, revenue=50000)[1]["content"])
    assert payload["tahap"][0]["persen"] == 99
    assert payload["tahap"][1]["persen"] == 29
    assert payload["tahap"][2]["persen"] is None
    assert payload["tahap"][2]["selisih"] == 5

    schema = build_answer_schema(stages, 50000)
    assert schema(penjelasan="Reach baru 99%.", saran="Evaluasi materi.")
    with pytest.raises(ValidationError):
        schema(penjelasan="Reach sudah 100%.", saran="Pertahankan.")
    with pytest.raises(ValidationError):
        schema(penjelasan="Order 0%.", saran="Pertahankan.")


def test_missing_results_are_not_allowed_numbers():
    stages = [StageInput(label="reach", target=100, result=None, status="belum_bisa_dinilai")]
    schema = build_answer_schema(stages, 5000)
    assert schema(penjelasan="Data reach belum tersedia dari target 100.", saran="Impor data.")
    with pytest.raises(ValidationError):
        schema(penjelasan="Hasil reach masih 0.", saran="Impor data.")
    with pytest.raises(ValidationError):
        schema(penjelasan="Pencapaian reach 0%.", saran="Impor data.")


@pytest.mark.parametrize("text", [
    "Tanpa angka sama sekali.",
    "Reach 14200 dari target 20000.",
    "Reach 14.200 dari target 20.000, kurang 5.800.",
    "Reach mencapai 14.200.",
    "Reach mencapai 14.200, masih di bawah target.",
    "Reach baru 71% dari target.",
    "Reach baru 71 persen dari target.",
    "Reach baru 71 % dari target.",
    "Reach baru 71 Persen.",
    "Klik WhatsApp 400 klik dan 100 persen.",
    "Klik WhatsApp tercapai 400 kali dengan selisih 0.",
    "Omzet tercatat Rp 7.430.400.",
    "Omzet tercatat Rp7.430.400.",
    "Target order adalah 40 namun data belum tersedia.",
])
def test_allowed_texts(text):
    schema = build_answer_schema(SAMPLE_STAGES, SAMPLE_REVENUE)
    parsed = schema(penjelasan=f"  {text}  ", saran=text)
    assert parsed.penjelasan == text
    assert parsed.saran == text


@pytest.mark.parametrize("text", [
    "Reach 14.2 dari target.",
    "Reach 1.4200 dari target.",
    "Reach 71,5 persen.",
    "Reach 14,200.",
    "Reach 14.200,00.",
    "Reach 0.200.",
    "Reach 00.",
    "Reach 071.",
    "Reach 14.200%.",
    "Reach 14.200 persen.",
    "Reach baru 71 dari target.",
    "Omzet sekitar 7,4 juta.",
    "Omzet 7 juta.",
    "Omzet 7jt.",
    "Omzet 7 JT.",
    "Reach 14 ribu.",
    "Reach 14ribu.",
    "Reach 14 rb.",
    "Reach 14rb,",
    "Reach 14 k.",
    "Reach 14k.",
    "Reach 14K.",
    "Target 1 miliar.",
    "Target 1 triliun.",
    "Reach 999.",
    "Reach 72%.",
    "Reach 72 persen.",
    "Status tidak_tercapai.",
    "Tahap klik_wa tercapai.",
    "Teks rusak\x00di tengah.",
    "",
    "   ",
])
def test_rejected_texts_in_penjelasan_and_saran(text):
    schema = build_answer_schema(SAMPLE_STAGES, SAMPLE_REVENUE)
    with pytest.raises(ValidationError) as exc_info:
        schema(penjelasan=text, saran="Perbaiki materi iklan.")
    if text.strip():
        assert all(text not in err["msg"] for err in exc_info.value.errors())

    with pytest.raises(ValidationError) as exc_info:
        schema(penjelasan="Data order belum tersedia.", saran=text)
    if text.strip():
        assert all(text not in err["msg"] for err in exc_info.value.errors())


def test_length_limits_and_trimming():
    schema = build_answer_schema(SAMPLE_STAGES, SAMPLE_REVENUE)
    ok = schema(penjelasan="  " + "a" * 1500 + "  ", saran="  " + "b" * 1000 + "  ")
    assert len(ok.penjelasan) == 1500
    assert len(ok.saran) == 1000

    with pytest.raises(ValidationError):
        schema(penjelasan="a" * 1501, saran="Saran.")
    with pytest.raises(ValidationError):
        schema(penjelasan="Penjelasan.", saran="b" * 1001)


def test_error_message_does_not_repeat_long_answer():
    schema = build_answer_schema(SAMPLE_STAGES, SAMPLE_REVENUE)
    long_bad = "Reach sangat baik dengan angka rahasia 999999 " + "x" * 200
    with pytest.raises(ValidationError) as exc_info:
        schema(penjelasan=long_bad, saran="Lanjutkan.")
    assert all(long_bad not in err["msg"] for err in exc_info.value.errors())
