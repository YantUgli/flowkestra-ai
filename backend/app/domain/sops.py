"""1:1 port of convex/sops.ts lookup logic."""
SOP_LIMITS = {"max_sops": 200, "title": 120, "department": 100, "body": 20_000, "body_preview_max": 3500}


def lookup_active_sops(
    sops: list[dict],
    query: str,
    *,
    audience: str = "internal",
    assigned_sop_ids: set[str] | None = None,
) -> list[dict]:
    raw_query = (query or "").strip()[:300].lower()
    if not raw_query:
        return []
    active = [
        s
        for s in sops
        if s.get("status") == "active"
        and (audience != "external" or s.get("visibility") == "external")
        and (assigned_sop_ids is None or s.get("id") in assigned_sop_ids)
    ]
    if not active:
        return []
    tokens = [t for t in raw_query.split() if len(t) >= 2]
    terms = tokens if tokens else [raw_query]

    scored: list[tuple[int, dict]] = []
    for sop in active:
        title = (sop.get("title") or "").lower()
        dept = (sop.get("department") or "").lower()
        body = (sop.get("body") or "").lower()
        score = 0
        for term in terms:
            if term in title:
                score += 3
            if term in dept:
                score += 2
            if term in body:
                score += 1
        if score > 0:
            scored.append((score, sop))

    scored.sort(key=lambda item: item[0], reverse=True)
    return [
        {
            "id": item["id"],
            "title": item["title"],
            "department": item.get("department"),
            "visibility": item.get("visibility") or "internal",
            "score": score,
            "body": (item.get("body") or "").strip()[: SOP_LIMITS["body_preview_max"]]
            or "(No procedure steps recorded yet.)",
        }
        for score, item in scored[:2]
    ]
