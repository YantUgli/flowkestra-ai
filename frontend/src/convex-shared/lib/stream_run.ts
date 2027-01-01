import { streamChat, type ChatMessage, type GatewayTool, type ToolCall, type ToolCallDelta, type ToolDefinition } from "./gateway";
import { loadSkillToolDefinition, LOAD_SKILL_TOOL, runLoadSkill, type SkillBody } from "./skills";
import {
  WEB_CRAWL_TOOL,
  WEB_READ_TOOL,
  WEB_TOOL_DEFINITIONS,
  WEB_TOOL_NAMES,
  runWebTool,
} from "./web_tools";

// Flush streamed text to the database at most this often to bound write volume.
export const FLUSH_INTERVAL_MS = 250;
// Caps tool round trips (inspect -> build -> logo swap -> visual audit -> polish) so multi-step flows complete without looping.
export const MAX_SKILL_ROUNDS = 10;

export type ToolRunOutput = string | { text: string; images?: string[] };

export type StreamState = {
  content: string;
  startedAt: number;
  firstTokenMs?: number;
  promptTokens?: number;
  completionTokens?: number;
  cachedTokens?: number;
  rounds?: number;
};

export function newStreamState(): StreamState {
  return { content: "", startedAt: Date.now() };
}

/** Merges streamed tool-call fragments (split across chunks by index) into complete calls. */
function collectToolCalls(acc: ToolCall[], fragments: ToolCallDelta[]) {
  for (const f of fragments) {
    const call = (acc[f.index] ??= {
      id: "",
      type: "function",
      function: { name: "", arguments: "" },
    });
    if (f.id) call.id = f.id;
    if (f.thoughtSignature) call.thoughtSignature = f.thoughtSignature;
    if (f.function?.name) call.function.name += f.function.name;
    if (f.function?.arguments) call.function.arguments += f.function.arguments;
  }
}

/**
 * Streams a reply into `state`, calling `onFlush` at most every FLUSH_INTERVAL_MS.
 * Returns false when `onFlush` asked to stop (the user pressed stop), true when the model finished.
 * `holdBack` can delay flushes while the text so far should not be shown yet.
 * When `skills` are given, the model may call load_skill; results are fed back and streaming continues.
 */
export async function streamReply({
  state,
  model,
  messages,
  onFlush,
  holdBack,
  skills = [],
  webEnabled = false,
  knowledge,
  integrations,
  extraTools,
  apiKey,
  forceLowestCost,
  maxOutputTokens,
  maxRounds,
}: {
  state: StreamState;
  model: string;
  messages: ChatMessage[];
  onFlush: () => Promise<boolean>;
  holdBack?: (content: string) => boolean;
  skills?: SkillBody[];
  webEnabled?: boolean;
  /** Workspace knowledge tools. `run` is called with a tool name and its raw JSON arguments. */
  knowledge?: { definitions: ToolDefinition[]; run: (name: string, rawArguments: string) => Promise<ToolRunOutput> };
  /** Workspace integration tools (Google, Growth CRM, Notion, Trello, GitHub). */
  integrations?: { definitions: ToolDefinition[]; run: (name: string, rawArguments: string) => Promise<ToolRunOutput> };
  /** Extra run-scoped tools (e.g. hand_off_to_human). */
  extraTools?: { definitions: ToolDefinition[]; run: (name: string, rawArguments: string) => Promise<ToolRunOutput> };
  apiKey?: string;
  forceLowestCost?: boolean;
  maxOutputTokens?: number;
  maxRounds?: number;
}): Promise<boolean> {
  const effectiveMaxRounds =
    typeof maxRounds === "number" && maxRounds >= 1 ? Math.min(MAX_SKILL_ROUNDS, Math.floor(maxRounds)) : MAX_SKILL_ROUNDS;
  let lastFlush = 0;
  const toolList: GatewayTool[] = [
    ...(skills.length > 0 ? [loadSkillToolDefinition(skills)] : []),
    ...(webEnabled
      ? [
          { type: "web_search" as const },
          ...WEB_TOOL_DEFINITIONS.filter(
            (d) =>
              d.function.name === WEB_READ_TOOL ||
              d.function.name === WEB_CRAWL_TOOL,
          ),
        ]
      : []),
    ...(knowledge?.definitions ?? []),
    ...(integrations?.definitions ?? []),
    ...(extraTools?.definitions ?? []),
  ];
  const knowledgeNames = new Set(knowledge?.definitions.map((d) => d.function.name) ?? []);
  const integrationNames = new Set(integrations?.definitions.map((d) => d.function.name) ?? []);
  const extraToolNames = new Set(extraTools?.definitions.map((d) => d.function.name) ?? []);
  const tools = toolList.length > 0 ? toolList : undefined;
  const conversation = [...messages];

  for (let round = 0; round <= effectiveMaxRounds; round++) {
    state.rounds = round + 1;
    const toolCalls: ToolCall[] = [];
    let roundText = "";
    let incompleteReason: string | undefined;
    // Withhold tools on the last round so the model must answer.
    const roundTools = round < effectiveMaxRounds ? tools : undefined;
    for await (const chunk of streamChat(model, conversation, roundTools, apiKey, {
      forceLowestCost,
      maxOutputTokens,
    })) {
      const delta = chunk.choices?.[0]?.delta?.content ?? "";
      const fragments = chunk.choices?.[0]?.delta?.tool_calls;
      if (fragments) collectToolCalls(toolCalls, fragments);
      if (delta) {
        state.firstTokenMs ??= Date.now() - state.startedAt;
        state.content += delta;
        roundText += delta;
      }
      if (chunk.usage) {
        state.promptTokens = (state.promptTokens ?? 0) + (chunk.usage.prompt_tokens ?? 0);
        state.completionTokens = (state.completionTokens ?? 0) + (chunk.usage.completion_tokens ?? 0);
        state.cachedTokens = (state.cachedTokens ?? 0) + (chunk.usage.cached_tokens ?? 0);
      }
      if (chunk.incompleteReason) {
        incompleteReason = chunk.incompleteReason;
      }
      const due = delta && Date.now() - lastFlush >= FLUSH_INTERVAL_MS;
      if (due && !holdBack?.(state.content)) {
        lastFlush = Date.now();
        if (!(await onFlush())) return false;
      }
    }

    const calls = toolCalls.filter(
      (c) =>
        c.id &&
        (c.function.name === LOAD_SKILL_TOOL ||
          (webEnabled && WEB_TOOL_NAMES.includes(c.function.name)) ||
          knowledgeNames.has(c.function.name) ||
          integrationNames.has(c.function.name) ||
          extraToolNames.has(c.function.name)),
    );
    if (calls.length === 0 || !tools) return true;
    conversation.push({ role: "assistant", content: roundText, tool_calls: calls });
    for (const call of calls) {
      let rawResult: ToolRunOutput;
      let isTruncatedJson = false;
      if (incompleteReason === "max_output_tokens") {
        try {
          JSON.parse(call.function.arguments);
        } catch {
          isTruncatedJson = true;
        }
      }
      if (isTruncatedJson) {
        console.warn("[stream_run] truncated tool call", {
          tool: call.function.name,
          len: call.function.arguments.length,
          incompleteReason,
        });
        rawResult = `Tool call '${call.function.name}' was cut off because your output reached the token limit (${call.function.arguments.length} chars of incomplete JSON). Retry with cleaner, more compact HTML & CSS (no verbose comments or large inline SVGs), or build the core sections first with design_landing_page and add extra sections with appendSectionHtml.`;
      } else if (call.function.name === LOAD_SKILL_TOOL) rawResult = runLoadSkill(skills, call.function.arguments);
      else if (knowledge && knowledgeNames.has(call.function.name)) {
        try {
          rawResult = await knowledge.run(call.function.name, call.function.arguments);
        } catch {
          rawResult = "That tool failed. Answer without it.";
        }
      } else if (integrations && integrationNames.has(call.function.name)) {
        try {
          rawResult = await integrations.run(call.function.name, call.function.arguments);
        } catch {
          rawResult = "That integration tool failed. Answer without it.";
        }
      } else if (extraTools && extraToolNames.has(call.function.name)) {
        try {
          rawResult = await extraTools.run(call.function.name, call.function.arguments);
        } catch {
          rawResult = "That tool failed. Answer without it.";
        }
      } else rawResult = await runWebTool(call.function.name, call.function.arguments);

      const textResult = typeof rawResult === "string" ? rawResult : rawResult.text;
      const validImages =
        typeof rawResult === "object" && Array.isArray(rawResult.images)
          ? rawResult.images
              .filter((img): img is string => typeof img === "string" && img.startsWith("data:image/") && img.length <= 700_000)
              .slice(0, 4)
          : undefined;
      if (validImages && validImages.length > 0) {
        // Drop older visual tool frames from earlier rounds so multi-step loops stay fast and compact.
        for (const msg of conversation) {
          if (msg.role === "tool" && msg.images) {
            delete msg.images;
          }
        }
      }
      conversation.push({
        role: "tool",
        tool_call_id: call.id,
        content: textResult,
        ...(validImages && validImages.length > 0 ? { images: validImages } : {}),
      });
    }
  }
  return true;
}
