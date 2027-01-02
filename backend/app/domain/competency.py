"""1:1 port of convex/lib/competency.ts."""

ABSTENTION_MARKERS: tuple[str, ...] = (
    "don't have",
    "do not have",
    "cannot verify",
    "can't verify",
    "not found",
    "no active sop",
    "no matching",
    "not enough information",
    "unable to confirm",
    "cannot confirm",
    "not sure",
    "tidak memiliki",
    "tidak tersedia",
)


def evaluate_competency_answer(
    *,
    answer: str,
    expected_keywords: list[str],
    should_abstain: bool,
) -> dict[str, str]:
    normalized = (answer or "").strip().lower()
    if not normalized:
        return {"status": "fail", "reason": "Agent returned an empty response."}

    if should_abstain:
        abstained = any(marker in normalized for marker in ABSTENTION_MARKERS)
        if abstained:
            return {"status": "pass", "reason": "Agent honestly abstained."}
        return {
            "status": "fail",
            "reason": "Agent answered confidently instead of abstaining.",
        }

    cleaned = [k.strip() for k in expected_keywords if k and k.strip()]
    if not cleaned:
        return {"status": "pass", "reason": "Response received (no required facts specified)."}

    missing = [k for k in cleaned if k.lower() not in normalized]
    if not missing:
        return {"status": "pass", "reason": "Matched all expected facts."}
    return {"status": "fail", "reason": f"Missing expected facts: {', '.join(missing)}"}
