"""1:1 port of convex/lib/knowledge.ts plus deterministic hybrid ranking."""
import math
import re

KNOWLEDGE_LIMITS = {
    "max_docs": 100,
    "title": 120,
    "body": 300_000,
    "chunk_size": 1000,
    "max_search_output_chars": 4500,
    "top_k_min": 1,
    "top_k_max": 8,
    "memory_text": 300,
    "max_memories_options": (20, 50, 100),
    "memory_hard_cap": 100,
}

DEFAULT_KNOWLEDGE_SETTINGS = {
    "rag_enabled": True,
    "top_k": 4,
    "memory_enabled": True,
    "max_memories": 50,
    "review_days_decision": 180,
    "review_days_fact": 90,
    "review_days_preference": 60,
    "auto_activate_confidence": 0.85,
}


def chunk_text(body: str, size: int = KNOWLEDGE_LIMITS["chunk_size"]) -> list[str]:
    chunks: list[str] = []
    current = ""

    def flush() -> None:
        nonlocal current
        if current.strip():
            chunks.append(current.strip())
        current = ""

    for raw in re.split(r"\n\s*\n", body or ""):
        para = raw.strip()
        if not para:
            continue
        if len(para) > size:
            flush()
            for i in range(0, len(para), size):
                chunks.append(para[i : i + size])
            continue
        if current and len(current) + len(para) + 2 > size:
            flush()
        current = f"{current}\n\n{para}" if current else para
    flush()
    return chunks


def summarize_text(body: str, max_chars: int = 280) -> str:
    cleaned = (body or "").replace("\r\n", "\n")
    cleaned = re.sub(r"^#+\s+", "", cleaned, flags=re.MULTILINE)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    if len(cleaned) <= max_chars:
        return cleaned
    return f"{cleaned[: max_chars - 1].rstrip()}..."


def format_passages(passages: list[dict[str, str]]) -> str:
    if not passages:
        return "No matching documents found."
    seen: set[str] = set()
    out: list[str] = []
    total_chars = 0
    for p in passages:
        fp = f"{p['title']}::{p['text'][:80].lower()}"
        if fp in seen:
            continue
        seen.add(fp)
        block = f"{len(out) + 1}. From \"{p['title']}\":\n{p['text']}"
        if out and total_chars + len(block) > KNOWLEDGE_LIMITS["max_search_output_chars"]:
            out.append("[Additional matching passages omitted to preserve token budget]")
            break
        out.append(block)
        total_chars += len(block)
    return "\n\n".join(out)


def cosine_similarity(a: list[float], b: list[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    dot = sum(x * y for x, y in zip(a, b, strict=False))
    norm_a = math.sqrt(sum(x * x for x in a))
    norm_b = math.sqrt(sum(y * y for y in b))
    if norm_a == 0.0 or norm_b == 0.0:
        return 0.0
    return dot / (norm_a * norm_b)


def keyword_score(query: str, title: str, text: str) -> float:
    q = (query or "").strip().lower()
    if not q:
        return 0.0
    tokens = [t for t in re.split(r"[^a-z0-9]+", q) if len(t) >= 2]
    if not tokens:
        tokens = [q]
    t_low = (title or "").lower()
    b_low = (text or "").lower()
    score = 0.0
    if q in t_low:
        score += 4.0
    if q in b_low:
        score += 2.5
    for tok in tokens:
        if tok in t_low:
            score += 2.0
        if tok in b_low:
            score += 1.0
    return score
