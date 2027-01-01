import { postOpenAIJson } from "./openai_router";

export const EMBEDDING_MODEL = "text-embedding-3-small";
export const EMBEDDING_DIMENSIONS = 1536;
const MAX_BATCH_SIZE = 64;
const MAX_INPUT_CHARS = 6000;

type OpenAIEmbeddingResponse = {
  data?: Array<{ embedding?: number[]; index?: number }>;
};

/**
 * Generates normalized semantic embeddings via OpenAI `/v1/embeddings`.
 * Returns `null` gracefully when no API key is configured or the request fails,
 * so callers fall back seamlessly to keyword search without breaking workflows.
 */
export async function generateEmbeddings(
  texts: string[],
  apiKey?: string | null,
): Promise<number[][] | null> {
  const key = apiKey?.trim() || process.env.OPENAI_API_KEY?.trim();
  if (!key || texts.length === 0) return null;

  const cleaned = texts.map((t) => t.replace(/\s+/g, " ").trim().slice(0, MAX_INPUT_CHARS) || " ");
  const out: number[][] = [];

  try {
    for (let i = 0; i < cleaned.length; i += MAX_BATCH_SIZE) {
      const slice = cleaned.slice(i, i + MAX_BATCH_SIZE);
      const res = await postOpenAIJson<OpenAIEmbeddingResponse>(
        "/embeddings",
        {
          model: EMBEDDING_MODEL,
          input: slice,
          dimensions: EMBEDDING_DIMENSIONS,
        },
        key,
      );
      const items = res.data ?? [];
      if (items.length !== slice.length) return null;
      const ordered = [...items].sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
      for (const item of ordered) {
        if (!Array.isArray(item.embedding) || item.embedding.length !== EMBEDDING_DIMENSIONS) {
          return null;
        }
        out.push(item.embedding);
      }
    }
    return out;
  } catch (err) {
    console.warn("[embeddings] skipped due to error:", err instanceof Error ? err.message : "unknown");
    return null;
  }
}

/**
 * Combines ranked hit lists (e.g. exact keyword + semantic meaning vector search)
 * using Reciprocal Rank Fusion so exact codes/numbers AND fuzzy synonyms both rise to the top.
 */
export function reciprocalRankFusion<T>(
  lists: T[][],
  getKey: (item: T) => string,
  k = 60,
): T[] {
  const scores = new Map<string, number>();
  const items = new Map<string, T>();

  for (const list of lists) {
    for (let i = 0; i < list.length; i += 1) {
      const item = list[i]!;
      const key = getKey(item);
      if (!items.has(key)) items.set(key, item);
      scores.set(key, (scores.get(key) ?? 0) + 1 / (k + i + 1));
    }
  }

  return Array.from(scores.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([key]) => items.get(key)!);
}
