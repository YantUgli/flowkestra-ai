import type { ChatMessage, GatewayTool, StreamChunk } from "./gateway";
import {
  OpenAIHttpError,
  logModelRoute,
  type OpenAIImageGenerationResult,
} from "./openai_router";

export const GEMINI_API_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";

export const GEMINI_CAPABILITY_MODELS = {
  fast: "gemini-3.5-flash",
  lite: "gemini-3.5-flash-lite",
  reasoning: "gemini-3.5-flash",
  image: "gemini-3.1-flash-image",
  imageFallback: "gemini-2.5-flash-image",
} as const;

type GeminiInlineData = {
  mimeType: string;
  data: string;
};

type GeminiPart =
  | { text: string; thought?: boolean; thoughtSignature?: string }
  | { inlineData: GeminiInlineData }
  | {
      functionCall: { id?: string; name: string; args: Record<string, unknown> };
      thoughtSignature?: string;
    }
  | {
      functionResponse: {
        id?: string;
        name: string;
        response: Record<string, unknown>;
      };
    };

type GeminiContent = {
  role: "user" | "model";
  parts: GeminiPart[];
};

type GeminiCandidate = {
  content?: {
    parts?: GeminiPart[];
    role?: string;
  };
  finishReason?: string;
};

type GeminiUsageMetadata = {
  promptTokenCount?: number;
  candidatesTokenCount?: number;
  cachedContentTokenCount?: number;
};

type GeminiResponse = {
  candidates?: GeminiCandidate[];
  usageMetadata?: GeminiUsageMetadata;
  error?: { message?: string; code?: number; status?: string };
};

export function isGeminiKey(apiKey?: string | null): boolean {
  const trimmed = apiKey?.trim() ?? "";
  if (!trimmed) return false;
  if (trimmed.startsWith("AIza") || trimmed.startsWith("AQ.")) return true;
  if (
    process.env.AI_PROVIDER?.trim().toLowerCase() === "gemini" &&
    !trimmed.startsWith("sk-") &&
    !trimmed.startsWith("rk-")
  ) {
    return true;
  }
  return false;
}

function parseDataUrl(url: string): GeminiInlineData | null {
  const match = /^data:([^;,]+);base64,(.+)$/s.exec(url);
  if (!match) return null;
  const mimeType = match[1]?.trim();
  const data = match[2]?.trim();
  if (!mimeType || !data) return null;
  return { mimeType, data };
}

function safeJsonParseObject(raw: string): Record<string, unknown> {
  if (!raw || !raw.trim()) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return {};
  } catch {
    return {};
  }
}

function safeJsonParseToolOutput(raw: string): unknown {
  if (!raw || !raw.trim()) return "";
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

export function sanitizeGeminiSchema(schema: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(schema)) {
    if (key === "$schema" || key === "additionalProperties" || key === "strict") {
      continue;
    }
    if (key === "type" && Array.isArray(value)) {
      const nonNull = value.filter((t) => t !== "null");
      if (nonNull.length > 0 && typeof nonNull[0] === "string") {
        out.type = nonNull[0];
      }
      if (value.includes("null")) {
        out.nullable = true;
      }
      continue;
    }
    if (key === "properties" && value && typeof value === "object" && !Array.isArray(value)) {
      const props: Record<string, unknown> = {};
      for (const [propKey, propVal] of Object.entries(value as Record<string, unknown>)) {
        if (propVal && typeof propVal === "object" && !Array.isArray(propVal)) {
          props[propKey] = sanitizeGeminiSchema(propVal as Record<string, unknown>);
        } else {
          props[propKey] = propVal;
        }
      }
      out.properties = props;
      continue;
    }
    if (key === "items" && value && typeof value === "object" && !Array.isArray(value)) {
      out.items = sanitizeGeminiSchema(value as Record<string, unknown>);
      continue;
    }
    if (
      (key === "anyOf" || key === "oneOf" || key === "allOf") &&
      Array.isArray(value)
    ) {
      out[key] = value.map((entry) =>
        entry && typeof entry === "object" && !Array.isArray(entry)
          ? sanitizeGeminiSchema(entry as Record<string, unknown>)
          : entry,
      );
      continue;
    }
    out[key] = value;
  }

  if (out.type === "object" && out.properties === undefined) {
    out.properties = {};
  }

  return out;
}

export function convertMessagesToGemini(
  messages: ChatMessage[],
  extraInstructions?: string,
): {
  systemInstruction?: { parts: Array<{ text: string }> };
  contents: GeminiContent[];
} {
  const systemParts: string[] = [];
  if (extraInstructions?.trim()) {
    systemParts.push(extraInstructions.trim());
  }

  const callIdToName = new Map<string, string>();
  const contents: GeminiContent[] = [];

  const pushTurn = (role: "user" | "model", parts: GeminiPart[]) => {
    if (parts.length === 0) return;
    const prev = contents[contents.length - 1];
    if (prev && prev.role === role) {
      prev.parts.push(...parts);
    } else {
      contents.push({ role, parts: [...parts] });
    }
  };

  for (const msg of messages) {
    if (msg.role === "system") {
      if (msg.content.trim()) systemParts.push(msg.content.trim());
      continue;
    }
    if (msg.role === "user") {
      const parts: GeminiPart[] = [{ text: msg.content || " " }];
      if (msg.imageDataUrl) {
        const inline = parseDataUrl(msg.imageDataUrl);
        if (inline) parts.push({ inlineData: inline });
      }
      pushTurn("user", parts);
      continue;
    }
    if (msg.role === "assistant") {
      const parts: GeminiPart[] = [];
      if (msg.content) {
        parts.push({ text: msg.content });
      }
      if (msg.tool_calls) {
        for (const call of msg.tool_calls) {
          callIdToName.set(call.id, call.function.name);
          const part: GeminiPart = {
            functionCall: {
              ...(call.id ? { id: call.id } : {}),
              name: call.function.name,
              args: safeJsonParseObject(call.function.arguments),
            },
            ...(call.thoughtSignature ? { thoughtSignature: call.thoughtSignature } : {}),
          };
          parts.push(part);
        }
      }
      pushTurn("model", parts);
      continue;
    }
    if (msg.role === "tool") {
      const parts: GeminiPart[] = [
        {
          functionResponse: {
            ...(msg.tool_call_id ? { id: msg.tool_call_id } : {}),
            name: callIdToName.get(msg.tool_call_id) ?? "tool",
            response: { result: safeJsonParseToolOutput(msg.content) },
          },
        },
      ];
      if (msg.images?.length) {
        for (const img of msg.images.slice(0, 4)) {
          if (typeof img !== "string" || img.length > 700_000) continue;
          const inline = parseDataUrl(img);
          if (inline) parts.push({ inlineData: inline });
        }
      }
      pushTurn("user", parts);
    }
  }

  if (contents.length === 0) {
    contents.push({
      role: "user",
      parts: [{ text: "Proceed based on the instructions above." }],
    });
  }

  return {
    ...(systemParts.length > 0
      ? { systemInstruction: { parts: [{ text: systemParts.join("\n\n") }] } }
      : {}),
    contents,
  };
}

async function extractGeminiErrorMessage(res: Response): Promise<string> {
  const raw = await res.text().catch(() => "");
  if (!raw) return res.statusText || "request failed";
  try {
    const parsed = JSON.parse(raw) as { error?: { message?: string }; message?: string };
    const message = parsed.error?.message ?? parsed.message;
    if (typeof message === "string" && message.trim()) return message.trim();
  } catch {
    // Fall back to plain text body.
  }
  return raw.trim().slice(0, 300);
}

function isGeminiAuthError(err: unknown): boolean {
  return err instanceof OpenAIHttpError && (err.status === 401 || err.status === 403);
}

function extractGeminiText(data: GeminiResponse): string {
  const parts = data.candidates?.[0]?.content?.parts ?? [];
  const texts: string[] = [];
  for (const part of parts) {
    if ("text" in part && typeof part.text === "string" && part.thought !== true) {
      texts.push(part.text);
    }
  }
  return texts.join("");
}

function parseGeminiSseEvents(buffer: string): { events: GeminiResponse[]; rest: string } {
  const lines = buffer.split("\n");
  const rest = lines.pop() ?? "";
  const events: GeminiResponse[] = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line.startsWith("data:")) continue;
    const data = line.slice(5).trim();
    if (!data || data === "[DONE]") continue;
    try {
      events.push(JSON.parse(data) as GeminiResponse);
    } catch {
      // Skip malformed keep-alive or partial frames.
    }
  }
  return { events, rest };
}

async function* iterateGeminiSse(res: Response): AsyncGenerator<GeminiResponse> {
  if (!res.body) {
    const text = await res.text();
    const { events } = parseGeminiSseEvents(`${text}\n`);
    for (const ev of events) yield ev;
    return;
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const { events, rest } = parseGeminiSseEvents(buffer);
      buffer = rest;
      for (const ev of events) yield ev;
    }
    buffer += decoder.decode();
    if (buffer.trim()) {
      const { events } = parseGeminiSseEvents(`${buffer}\n`);
      for (const ev of events) yield ev;
    }
  } finally {
    reader.releaseLock();
  }
}

export async function createGeminiResponse({
  modelSpec,
  instructions,
  input,
  maxOutputTokens = 2000,
  jsonSchema,
  apiKey,
  reasoningMode,
  forceLowestCost,
}: {
  modelSpec: string;
  instructions: string;
  input: string | ChatMessage[];
  maxOutputTokens?: number;
  jsonSchema?: { name: string; schema: Record<string, unknown> };
  apiKey: string;
  reasoningMode?: boolean;
  forceLowestCost?: boolean;
}): Promise<string> {
  const startedAt = Date.now();
  const primaryModel = forceLowestCost
    ? GEMINI_CAPABILITY_MODELS.lite
    : GEMINI_CAPABILITY_MODELS.fast;
  const capability = reasoningMode ? "reasoning" : "fast";
  const messages: ChatMessage[] = Array.isArray(input)
    ? input
    : [{ role: "user", content: input }];
  const { systemInstruction, contents } = convertMessagesToGemini(messages, instructions);

  const generationConfig: Record<string, unknown> = {
    maxOutputTokens,
    ...(jsonSchema
      ? {
          responseMimeType: "application/json",
          responseJsonSchema: sanitizeGeminiSchema(jsonSchema.schema),
        }
      : {}),
  };

  const body: Record<string, unknown> = {
    ...(systemInstruction ? { systemInstruction } : {}),
    contents,
    generationConfig,
  };

  const callModel = async (model: string): Promise<string> => {
    const res = await globalThis.fetch(
      `${GEMINI_API_BASE_URL}/models/${model}:generateContent`,
      {
        method: "POST",
        headers: {
          "x-goog-api-key": apiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(90_000),
      },
    );
    if (!res.ok) {
      throw new OpenAIHttpError(res.status, await extractGeminiErrorMessage(res));
    }
    const data = (await res.json()) as GeminiResponse;
    return extractGeminiText(data);
  };

  try {
    const text = await callModel(primaryModel);
    logModelRoute({
      capability,
      requestedModel: modelSpec || primaryModel,
      handledBy: primaryModel,
      fallbackUsed: false,
      durationMs: Date.now() - startedAt,
    });
    return text;
  } catch (err) {
    if (!isGeminiAuthError(err) && primaryModel !== GEMINI_CAPABILITY_MODELS.lite) {
      const text = await callModel(GEMINI_CAPABILITY_MODELS.lite);
      logModelRoute({
        capability: "fast",
        requestedModel: primaryModel,
        handledBy: GEMINI_CAPABILITY_MODELS.lite,
        fallbackUsed: true,
        durationMs: Date.now() - startedAt,
      });
      return text;
    }
    throw err;
  }
}

export async function* streamGeminiChat(
  modelSpec: string,
  messages: ChatMessage[],
  tools: GatewayTool[] | undefined,
  apiKey: string,
  opts?: {
    reasoningMode?: boolean;
    reasoningEffort?: "medium" | "high";
    forceLowestCost?: boolean;
    maxOutputTokens?: number;
  },
): AsyncGenerator<StreamChunk> {
  const startedAt = Date.now();
  const primaryModel = opts?.forceLowestCost
    ? GEMINI_CAPABILITY_MODELS.lite
    : GEMINI_CAPABILITY_MODELS.fast;
  const effectiveMaxOutputTokens =
    opts?.maxOutputTokens ?? (opts?.forceLowestCost ? 700 : 24000);
  const { systemInstruction, contents } = convertMessagesToGemini(messages);

  const functionDeclarations =
    tools
      ?.filter((t): t is Extract<GatewayTool, { type: "function" }> => t.type === "function")
      .map((t) => ({
        name: t.function.name,
        description: t.function.description,
        parameters: sanitizeGeminiSchema(t.function.parameters),
      })) ?? [];
  const hasWebSearch = Boolean(tools?.some((t) => t.type === "web_search"));

  const geminiTools: Array<Record<string, unknown>> = [];
  if (functionDeclarations.length > 0) {
    geminiTools.push({ functionDeclarations });
  } else if (hasWebSearch) {
    geminiTools.push({ googleSearch: {} });
  }

  const body: Record<string, unknown> = {
    ...(systemInstruction ? { systemInstruction } : {}),
    contents,
    ...(geminiTools.length > 0 ? { tools: geminiTools } : {}),
    generationConfig: {
      maxOutputTokens: effectiveMaxOutputTokens,
    },
  };

  const openStream = async (model: string): Promise<AsyncIterable<GeminiResponse>> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 90_000);
    let res: Response;
    try {
      res = await globalThis.fetch(
        `${GEMINI_API_BASE_URL}/models/${model}:streamGenerateContent?alt=sse`,
        {
          method: "POST",
          headers: {
            "x-goog-api-key": apiKey,
            "Content-Type": "application/json",
            Accept: "text/event-stream",
          },
          body: JSON.stringify(body),
          signal: controller.signal,
        },
      );
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok) {
      throw new OpenAIHttpError(res.status, await extractGeminiErrorMessage(res));
    }
    return iterateGeminiSse(res);
  };

  let stream: AsyncIterable<GeminiResponse>;
  let handledBy: string = primaryModel;
  let fallbackUsed = false;

  try {
    stream = await openStream(primaryModel);
  } catch (err) {
    if (!isGeminiAuthError(err) && primaryModel !== GEMINI_CAPABILITY_MODELS.lite) {
      stream = await openStream(GEMINI_CAPABILITY_MODELS.lite);
      handledBy = GEMINI_CAPABILITY_MODELS.lite;
      fallbackUsed = true;
    } else {
      throw err;
    }
  }

  logModelRoute({
    capability: fallbackUsed ? "fast" : opts?.reasoningMode ? "reasoning" : "fast",
    requestedModel: modelSpec || primaryModel,
    handledBy,
    fallbackUsed,
    durationMs: Date.now() - startedAt,
  });

  let nextToolIndex = 0;
  let lastUsage: GeminiUsageMetadata | undefined;

  for await (const event of stream) {
    if (event.error?.message) {
      throw new Error(`Gemini API stream failed: ${event.error.message}`);
    }
    if (event.usageMetadata) {
      lastUsage = event.usageMetadata;
    }
    const candidate = event.candidates?.[0];
    const parts = candidate?.content?.parts ?? [];
    for (const part of parts) {
      if ("thought" in part && part.thought === true) continue;
      if ("text" in part && typeof part.text === "string" && part.text.length > 0) {
        yield { choices: [{ delta: { content: part.text } }] };
      } else if ("functionCall" in part && part.functionCall) {
        const idx = nextToolIndex++;
        yield {
          choices: [
            {
              delta: {
                tool_calls: [
                  {
                    index: idx,
                    id: part.functionCall.id || `call_${idx + 1}`,
                    ...(part.thoughtSignature ? { thoughtSignature: part.thoughtSignature } : {}),
                    function: {
                      name: part.functionCall.name,
                      arguments: JSON.stringify(part.functionCall.args ?? {}),
                    },
                  },
                ],
              },
            },
          ],
        };
      }
    }
    if (candidate?.finishReason === "MAX_TOKENS") {
      yield { incompleteReason: "max_output_tokens" };
    }
  }

  if (lastUsage) {
    yield {
      usage: {
        prompt_tokens: lastUsage.promptTokenCount ?? 0,
        completion_tokens: lastUsage.candidatesTokenCount ?? 0,
        cached_tokens: lastUsage.cachedContentTokenCount ?? 0,
      },
    };
  }
}

export async function generateGeminiImage(params: {
  prompt: string;
  apiKey: string;
}): Promise<OpenAIImageGenerationResult> {
  const callModel = async (model: string): Promise<OpenAIImageGenerationResult> => {
    const res = await globalThis.fetch(
      `${GEMINI_API_BASE_URL}/models/${model}:generateContent`,
      {
        method: "POST",
        headers: {
          "x-goog-api-key": params.apiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: params.prompt }] }],
          generationConfig: { responseModalities: ["IMAGE"] },
        }),
        signal: AbortSignal.timeout(90_000),
      },
    );
    if (!res.ok) {
      throw new OpenAIHttpError(res.status, await extractGeminiErrorMessage(res));
    }
    const data = (await res.json()) as GeminiResponse;
    const parts = data.candidates?.[0]?.content?.parts ?? [];
    for (const part of parts) {
      if ("inlineData" in part && part.inlineData?.data) {
        return { data: [{ b64_json: part.inlineData.data }] };
      }
    }
    return { data: [] };
  };

  try {
    return await callModel(GEMINI_CAPABILITY_MODELS.image);
  } catch (err) {
    if (!isGeminiAuthError(err)) {
      return await callModel(GEMINI_CAPABILITY_MODELS.imageFallback);
    }
    throw err;
  }
}
