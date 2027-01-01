import { ConvexError } from "convex/values";

export const OPENAI_API_BASE_URL = "https://api.openai.com/v1";

export const OPENAI_CAPABILITY_MODELS = {
  fast: "gpt-6-luna",
  reasoning: "gpt-6.2-sol",
  image: "gpt-image-2.6-flare",
  realtime: "gpt-realtime-2.1",
  transcribe: "gpt-transcribe",
} as const;

export type OpenAICapability = keyof typeof OPENAI_CAPABILITY_MODELS;
export type CapabilityModelId = (typeof OPENAI_CAPABILITY_MODELS)[OpenAICapability];
export type CapabilityMode = "auto" | "reasoning" | "image" | "voice";
export type ReasoningEffort = "none" | "low" | "medium" | "high";

export type RouteChatOptions = {
  modelSpec: string;
  reasoningMode?: boolean;
  reasoningEffort?: "medium" | "high";
  toolCount?: number;
  taskHint?: "fast" | "reasoning";
  messageText?: string;
  forceLowestCost?: boolean;
};

export type RoutedModelConfig = {
  model: CapabilityModelId;
  reasoningEffort: ReasoningEffort;
  capability: "fast" | "reasoning";
};

export class OpenAIHttpError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "OpenAIHttpError";
    this.status = status;
  }
}

export function requireApiKey(overrideKey?: string | null): string {
  const apiKey = overrideKey?.trim() || process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    throw new ConvexError({
      code: "EXTERNAL_SERVICE_ERROR",
      message:
        "AI is not configured for this app (missing OPENAI_API_KEY — set it in /admin -> Platform Config or server env)",
    });
  }
  return apiKey;
}

export async function extractOpenAIErrorMessage(res: Response): Promise<string> {
  const raw = await res.text().catch(() => "");
  if (!raw) return res.statusText || "request failed";
  try {
    const parsed = JSON.parse(raw) as { error?: { message?: string }; message?: string };
    const message = parsed.error?.message ?? parsed.message;
    if (typeof message === "string" && message.trim()) return message.trim();
  } catch {
    // Fall back to plain text body.
  }
  return raw.trim();
}

export async function postOpenAIJson<T>(
  path: string,
  body: Record<string, unknown>,
  apiKey?: string,
  timeoutMs = 90_000,
): Promise<T> {
  const key = requireApiKey(apiKey);
  const res = await globalThis.fetch(`${OPENAI_API_BASE_URL}${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    throw new OpenAIHttpError(res.status, await extractOpenAIErrorMessage(res));
  }
  return (await res.json()) as T;
}

export type OpenAIImageGenerationResult = {
  data?: Array<{ b64_json?: string; url?: string }>;
};

/** Generates an image via OpenAI's `/v1/images/generations` REST endpoint using native fetch. */
export async function generateOpenAIImage(params: {
  model: string;
  prompt: string;
  size: "1024x1024" | "1024x1536" | "1536x1024";
  apiKey?: string;
}): Promise<OpenAIImageGenerationResult> {
  return await postOpenAIJson<OpenAIImageGenerationResult>(
    "/images/generations",
    {
      model: params.model,
      prompt: params.prompt,
      size: params.size,
    },
    params.apiKey,
  );
}

const EXPLICIT_SOL_TRIGGER_RE = /(?:^|\s)\/(?:sol|deep)\b|\buse deep reasoning\b/i;

/**
 * Routes a chat/workflow request to gpt-6-luna (fast/pro on Luna) or hidden gpt-6.2-sol
 * ONLY when explicitly requested in chat (`/sol`, `/deep`, "use deep reasoning") or forced via reasoningMode.
 *
 * Intentionally locked to OPENAI_CAPABILITY_MODELS for safety and gateway consistency;
 * `saasPlatformSettings.defaultFastModel` / `defaultReasoningModel` are not dynamically read here.
 */
export function routeChatModel(opts: RouteChatOptions): RoutedModelConfig {
  if (opts.forceLowestCost) {
    return {
      model: OPENAI_CAPABILITY_MODELS.fast,
      reasoningEffort: "none",
      capability: "fast",
    };
  }
  const spec = opts.modelSpec.toLowerCase();
  const explicitSolTrigger = Boolean(
    opts.messageText && EXPLICIT_SOL_TRIGGER_RE.test(opts.messageText),
  );
  const forceReasoning =
    Boolean(opts.reasoningMode) ||
    opts.taskHint === "reasoning" ||
    spec === OPENAI_CAPABILITY_MODELS.reasoning ||
    explicitSolTrigger;

  if (forceReasoning) {
    return {
      model: OPENAI_CAPABILITY_MODELS.reasoning,
      reasoningEffort: opts.reasoningEffort ?? "medium",
      capability: "reasoning",
    };
  }

  const isProTier = spec === "pro" || spec.includes("pro");
  return {
    model: OPENAI_CAPABILITY_MODELS.fast,
    reasoningEffort: isProTier ? (opts.reasoningEffort ?? "medium") : "low",
    capability: "fast",
  };
}

export function resolveModelConfig(
  spec: string,
  reasoningMode?: boolean,
  reasoningEffort?: "medium" | "high",
): { model: CapabilityModelId; reasoningEffort: ReasoningEffort } {
  const routed = routeChatModel({ modelSpec: spec, reasoningMode, reasoningEffort });
  return { model: routed.model, reasoningEffort: routed.reasoningEffort };
}

export function isAuthFailure(err: unknown): boolean {
  const status = (err as { status?: number })?.status;
  if (status === 401 || status === 403) return true;
  const msg = err instanceof Error ? err.message : String(err ?? "");
  return /401|unauthorized|invalid api key/i.test(msg);
}

export function logModelRoute(info: {
  capability: OpenAICapability;
  requestedModel: string;
  handledBy: string;
  fallbackUsed: boolean;
  durationMs: number;
}): void {
  console.info("[openai-router]", JSON.stringify(info));
}
