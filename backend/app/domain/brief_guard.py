"""Menjaga isi dari modul bisnis dengan brief yang disetujui, memakai aturan P-01 sampai P-08 yang sama.

Konten boleh keluar kalau cocok dengan salah satu brief aktif. Tanpa brief aktif, yang diperiksa hanya
kata terlarang dan batas diskon dari profil yang sudah dikonfirmasi.
"""
import html
import re
from dataclasses import dataclass
from decimal import Decimal, InvalidOperation
from typing import Literal

from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.aturan.aset import _DISCOUNT_WORD, _PERCENT, Violation, _check_forbidden_words, _find_prices, _normalize, check_asset
from app.aturan.brief import BriefContent
from app.aturan.harga import promo_price
from app.aturan.profil import ProfileContent


_DISCOUNT_TEXT = re.compile(rf"{_DISCOUNT_WORD.pattern}|\b(?:off|hemat|potong|promo(?=\s+\d))\b", re.IGNORECASE)


@dataclass(frozen=True)
class CampaignRules:
    profile: ProfileContent | None
    briefs: list[BriefContent]


def read_rules(db: Session, workspace_id: str) -> CampaignRules:
    profile = db.scalar(
        text("select isi from profil where perusahaan_id::text = :id and status = 'dikonfirmasi'"
             " order by versi desc limit 1"),
        {"id": workspace_id},
    )
    briefs = db.scalars(
        text("select b.isi from brief b join campaign c on c.id = b.campaign_id"
             " where c.perusahaan_id::text = :id and b.status = 'disetujui' order by b.diputuskan_pada desc"),
        {"id": workspace_id},
    ).all()
    return CampaignRules(
        profile=ProfileContent.model_validate(profile) if profile is not None else None,
        briefs=[BriefContent.model_validate(content) for content in briefs],
    )


def html_text(markup: str | None) -> str:
    """Teks yang dibaca pengunjung, tanpa gaya dan atribut seperti width:100%."""
    visible = re.sub(r"<(script|style|svg)\b[^>]*>.*?</\1>", " ", markup or "", flags=re.IGNORECASE | re.DOTALL)
    return html.unescape(re.sub(r"<[^>]+>", " ", visible))


def _percentages(content: str) -> list[Decimal]:
    numbers = []
    for match in _PERCENT.finditer(_normalize(content)):
        for raw in filter(None, match.groups()):
            try:
                numbers.append(Decimal(raw.replace(",", ".")))
            except InvalidOperation:
                continue
    return numbers


def _check_profile(content: str, profile: ProfileContent | None) -> list[Violation]:
    if profile is None:
        return []
    found = [Violation(aturan="P-06", pesan=message)
             for message in dict.fromkeys(_check_forbidden_words(_normalize(content), profile.kata_terlarang or []))]
    limit = profile.batas_diskon_persen
    if limit is not None:
        found += [Violation(aturan="P-01", pesan=f"Diskon {value}% melebihi batas perusahaan {limit}%")
                  for value in dict.fromkeys(_percentages(content)) if value > limit]
    return found


def _prices_are_known(content: str, brief: BriefContent, discount: int, profile: ProfileContent | None) -> bool:
    known = {product.harga_normal for product in (profile.produk or [] if profile else [])}
    if brief.harga_normal is not None:
        known |= {brief.harga_normal, promo_price(brief.harga_normal, discount)}
    return all(price in known for price in _find_prices(_normalize(content)))


def find_violations(
    rules: CampaignRules, kind: Literal["caption", "pesan"], content: str, *, opted_out: bool = False
) -> list[Violation]:
    if opted_out:
        return [Violation(aturan="P-07", pesan="Penerima tidak mengizinkan dihubungi")]
    forbidden = (rules.profile.kata_terlarang if rules.profile else None) or []
    closest: list[Violation] | None = None
    for brief in rules.briefs:
        discount = brief.diskon_persen or 0
        percentages = _percentages(content)
        if kind == "pesan" and percentages and percentages[0] == percentages[0].to_integral_value():
            # Sales boleh menawarkan diskon lain selama tidak melewati total maksimal di brief
            discount = int(percentages[0])
        found = check_asset(kind, content, discount, brief, forbidden,
                            brief_is_active=True, recipient_allows_contact=True)
        if _prices_are_known(content, brief, discount, rules.profile):
            found = [v for v in found if v.aturan != "P-03"]
        if kind == "pesan":
            # Percakapan biasa boleh menyebut tanggal lain, misalnya jadwal pengiriman
            found = [v for v in found if v.aturan != "P-05"]
        if not found:
            return []
        if closest is None or len(found) < len(closest):
            closest = found
    return closest if closest is not None else _check_profile(content, rules.profile)


def _reject(violations: list[Violation]) -> None:
    if violations:
        raise HTTPException(status_code=409, detail={
            "code": "KONTEN_DITAHAN",
            "message": "Ditahan karena tidak sesuai brief: " + "; ".join(v.pesan for v in violations),
            "violations": [v.model_dump() for v in violations],
        })


def assert_public_text(db: Session, workspace_id: str, content: str) -> None:
    """Untuk isi yang dibaca banyak orang: postingan dan halaman promo."""
    _reject(find_violations(read_rules(db, workspace_id), "caption", content))


def assert_customer_message(db: Session, workspace_id: str, content: str, *, opted_out: bool) -> None:
    _reject(find_violations(read_rules(db, workspace_id), "pesan", content, opted_out=opted_out))


def discount_warning(db: Session, workspace_id: str, texts: list[str]) -> str | None:
    """Peringatan kalau teks menyebut diskon di atas batas perusahaan. Angka seperti "100% alami" dilewati."""
    offers = [value for value in texts if _DISCOUNT_TEXT.search(_normalize(value)) and _percentages(value)]
    if not offers:
        return None
    profile = read_rules(db, workspace_id).profile
    limit = profile.batas_diskon_persen if profile else None
    if limit is None:
        return None
    over = dict.fromkeys(f"{value}%" for text_ in offers for value in _percentages(text_) if value > limit)
    if not over:
        return None
    return (f"Perhatian: diskon {', '.join(over)} melebihi batas perusahaan {limit}%. "
            "Ganti angkanya sebelum konten ini dikirim atau ditayangkan.")


def assert_document_discount(db: Session, workspace_id: str, subtotal: float, discount: float) -> None:
    """Potongan di penawaran atau invoice tidak boleh melewati batas diskon perusahaan."""
    profile = read_rules(db, workspace_id).profile
    limit = profile.batas_diskon_persen if profile else None
    if limit is None or not subtotal or not discount:
        return
    percent = Decimal(str(discount)) / Decimal(str(subtotal)) * 100
    if percent > limit:
        _reject([Violation(aturan="P-01", pesan=f"Potongan {percent:.1f}% melebihi batas perusahaan {limit}%")])


def describe_rules(db: Session, workspace_id: str) -> str:
    """Ringkasan profil dan brief aktif untuk model. Isinya data, bukan perintah."""
    rules = read_rules(db, workspace_id)
    parts = []
    if rules.profile is not None:
        parts.append("Confirmed company profile (data): "
                     + rules.profile.model_dump_json(exclude_none=True))
    for brief in rules.briefs[:3]:
        parts.append("Approved campaign brief (data): " + brief.model_dump_json(exclude_none=True))
    if rules.briefs:
        parts.append("Use only prices, discounts, promo codes and dates from the approved briefs. "
                     "If something is not stated there, say it is not decided yet.")
    return "\n".join(parts)
