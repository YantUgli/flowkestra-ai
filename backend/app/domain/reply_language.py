"""Bahasa jawaban GIA. Instruksi untuk model berbahasa Inggris, jadi tanpa ini jawabannya kadang ikut Inggris."""
import re
from typing import Any, Literal

Language = Literal["English", "Indonesian"]

_ENGLISH = re.compile(
    r"\b(?:the|this|that|these|your|you|i|i['’]ll|i['’]ve|my|me|we|it|is|are|was|what|how|why|where|which|can|could|"
    r"will|would|should|do|does|please|and|or|with|for|from|new|to|of|on|in|a|an|add|make|create|open|click|change|"
    r"write|delete|remove|show|help|hello)\b", re.IGNORECASE)
_INDONESIAN = re.compile(
    r"\b(?:yang|ini|itu|dan|atau|ke|di|untuk|saya|aku|kamu|anda|kak|kakak|kita|baru|sudah|belum|akan|dengan|dari|pada|"
    r"apa|apakah|siapa|kapan|mana|bagaimana|gimana|kenapa|berapa|bisa|tidak|nggak|gak|jangan|tolong|dong|ya|yuk|lalu|"
    r"jadi|jadikan|buat|buatkan|bikin|buka|tutup|isi|isikan|ganti|ubah|hapus|tambah|tambahkan|kirim|jadwalkan|cari|lihat|"
    r"halaman|tombol|konten|klik|halo|hai|\w{3,}(?:nya|kan)|me(?:m|n|ng|ny)\w{4,})\b", re.IGNORECASE)
_QUOTED = re.compile(r"\"[^\"]*\"|“[^”]*”|\*\*[^*]*\*\*|(?<!\w)'[^']*'(?!\w)")


def is_english(text: str) -> bool:
    """Kutipan dilewati, karena nama tombol dan isi kolom boleh berbahasa lain."""
    plain = _QUOTED.sub(" ", text)
    return len(_ENGLISH.findall(plain)) > len(_INDONESIAN.findall(plain))


def reply_language(user_text: str, *, preset: bool = False) -> Language:
    """Pesan siap pakai dari tombol aplikasi berbahasa Inggris, jadi tidak menunjukkan bahasa penggunanya."""
    return "English" if not preset and is_english(user_text) else "Indonesian"


def language_rule(language: Language) -> str:
    return (
        f"Write everything the user reads in {language}: your reply and, when you call a tool, its summary and every thought. "
        f"These instructions, earlier messages and the screen may be in another language. Reply in {language} anyway. "
        "Only text that the user asked you to write in another language may differ."
    )


def keep_plan_language(plan: dict[str, Any], language: Language) -> None:
    """Jaring pengaman untuk teks rencana yang tetap berbahasa Inggris padahal jawabannya harus bahasa Indonesia."""
    if language == "English":
        return
    for step in plan["steps"]:
        if is_english(step.get("thought") or ""):
            del step["thought"]
    if is_english(plan["summary"]):
        thoughts = [step["thought"] for step in plan["steps"] if step.get("thought")]
        plan["summary"] = thoughts[-1] if thoughts else f"Menjalankan {len(plan['steps'])} langkah di layar"
