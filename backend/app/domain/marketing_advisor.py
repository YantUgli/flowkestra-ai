"""1:1 port of deterministic zero-token scanner in convex/marketing_advisor.ts."""
from datetime import datetime, timezone
from typing import Any

from app.domain.marketing_catalog import CORE_FOUNDATION_STAGE_IDS

MARKETING_DISMISS_COOLDOWN_MS = 14 * 24 * 60 * 60 * 1000


def is_dismiss_in_cooldown(resolved_at_iso: str | None, now_ms: int | None = None) -> bool:
    if not resolved_at_iso:
        return False
    try:
        dt = datetime.fromisoformat(resolved_at_iso.replace("Z", "+00:00"))
        resolved_ms = int(dt.timestamp() * 1000)
    except ValueError:
        return False
    curr_ms = now_ms if now_ms is not None else int(datetime.now(timezone.utc).timestamp() * 1000)
    return (curr_ms - resolved_ms) < MARKETING_DISMISS_COOLDOWN_MS


def compute_marketing_recommendations(
    *,
    has_strategy_report: bool,
    strategy_session_count: int,
    synced_foundation_stages: set[str],
    briefs: list[dict[str, Any]],
    campaigns: list[dict[str, Any]],
    landing_pages: list[dict[str, Any]],
    social_posts: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    candidates: list[dict[str, Any]] = []

    if not has_strategy_report and strategy_session_count == 0:
        candidates.append(
            {
                "dedup_key": "strategy_scan:initial",
                "kind": "strategy_scan",
                "severity": "high",
                "title": "Lengkapi Strategi Bisnis Pertama",
                "summary": "Belum ada laporan strategi maupun sesi Strategy Room yang berjalan.",
                "evidence": "0 laporan strategi, 0 sesi strategi",
                "target_tab": "strategy",
                "action_label": "Buka Strategy Room",
                "suggested_prompt": "Susun peta pesaing dan positioning utama bisnis ini.",
            }
        )

    missing_stages = [s for s in CORE_FOUNDATION_STAGE_IDS if s not in synced_foundation_stages]
    if missing_stages:
        candidates.append(
            {
                "dedup_key": f"core_essentials:{len(missing_stages)}",
                "kind": "core_essentials",
                "severity": "high" if len(missing_stages) >= 3 else "medium",
                "title": "Sinkronkan Kartu Fondasi Inti",
                "summary": f"{len(missing_stages)} tahap fondasi inti belum disinkronkan ke playbook.",
                "evidence": f"Tahap belum tersinkron: {', '.join(missing_stages)}",
                "target_tab": "foundations",
                "action_label": "Buka Foundations",
                "suggested_prompt": "Bantu lengkapi positioning dan profil pelanggan utama.",
            }
        )

    if not campaigns:
        candidates.append(
            {
                "dedup_key": "campaign_plan:none",
                "kind": "campaign_plan",
                "severity": "medium",
                "title": "Buat Kampanye Pertama",
                "summary": "Belum ada kampanye aktif untuk menghubungkan konten, landing page, dan penjualan.",
                "evidence": "0 kampanye tersimpan",
                "target_tab": "campaigns",
                "action_label": "Buat Kampanye",
                "suggested_prompt": "Pilih blueprint funnel IG/FB ke WhatsApp untuk kampanye perdana.",
            }
        )
    else:
        not_started_total = 0
        for camp in campaigns:
            for stage in camp.get("funnel_steps") or []:
                for card in stage.get("cards") or []:
                    if card.get("status") == "not_started":
                        not_started_total += 1
        if not_started_total > 0:
            candidates.append(
                {
                    "dedup_key": f"campaign_progress:{not_started_total}",
                    "kind": "campaign_progress",
                    "severity": "low",
                    "title": "Tindak Lanjuti Kartu Funnel Kampanye",
                    "summary": f"Terdapat {not_started_total} kartu funnel yang belum dimulai.",
                    "evidence": f"{len(campaigns)} kampanye dengan {not_started_total} kartu not_started",
                    "target_tab": "campaigns",
                    "action_label": "Tinjau Kampanye",
                }
            )

    draft_briefs = [b for b in briefs if b.get("status") == "draft"]
    if draft_briefs:
        candidates.append(
            {
                "dedup_key": f"briefs_review:{len(draft_briefs)}",
                "kind": "briefs_review",
                "severity": "medium",
                "title": "Tinjau Brief berstatus Draft",
                "summary": f"{len(draft_briefs)} brief masih draft dan siap difinalisasi untuk tim kreatif.",
                "evidence": f"{len(draft_briefs)} dari {len(briefs)} brief berstatus draft",
                "target_tab": "briefs",
                "action_label": "Buka Briefs",
            }
        )

    published_pages = [p for p in landing_pages if p.get("status") == "published"]
    if not published_pages and not social_posts:
        candidates.append(
            {
                "dedup_key": "capture_channels:empty",
                "kind": "capture_channels",
                "severity": "medium",
                "title": "Terbitkan Aset Penangkap Lead",
                "summary": "Belum ada landing page terbit maupun postingan media sosial terjadwal.",
                "evidence": "0 landing page terbit, 0 postingan sosial",
                "target_tab": "creative",
                "action_label": "Buka Creative Studio",
            }
        )

    rank = {"high": 0, "medium": 1, "low": 2}
    candidates.sort(key=lambda c: rank.get(c["severity"], 9))
    return candidates
