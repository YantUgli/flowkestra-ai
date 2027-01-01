import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { chunkText, summarizeText } from "./knowledge";
import { CANVAS_LIMITS, PROJECT_LIMITS } from "./project_context";

/** Inserts text chunks for a project document into `projectDocChunks`. */
export async function insertProjectDocChunks(
  ctx: MutationCtx,
  {
    roomId,
    docId,
    title,
    chunks,
  }: {
    roomId: Id<"rooms">;
    docId: Id<"projectDocs">;
    title: string;
    chunks: string[];
  },
): Promise<void> {
  for (const text of chunks) {
    await ctx.db.insert("projectDocChunks", {
      roomId,
      docId,
      title,
      text,
    });
  }
}

/** Replaces all search chunks for a project document in place. */
export async function replaceProjectDocChunks(
  ctx: MutationCtx,
  {
    roomId,
    docId,
    title,
    chunks,
  }: {
    roomId: Id<"rooms">;
    docId: Id<"projectDocs">;
    title: string;
    chunks: string[];
  },
): Promise<void> {
  const oldChunks = await ctx.db
    .query("projectDocChunks")
    .withIndex("by_doc", (q) => q.eq("docId", docId))
    .take(500);
  await Promise.all(oldChunks.map((c) => ctx.db.delete("projectDocChunks", c._id)));
  await insertProjectDocChunks(ctx, { roomId, docId, title, chunks });
}

/** Builds the serialized `board_state` JSON snapshot and searchable markdown summary for a board tab. */
export function buildBoardSnapshotPayload(
  title: string,
  blocks: Doc<"projectBoardBlocks">[],
): { snapshotJson: string; body: string } {
  const cleanTitle = title.trim().slice(0, PROJECT_LIMITS.docTitle) || "Interactive Screen";
  const snapshotJson = JSON.stringify({
    version: 1,
    title: cleanTitle,
    blocks: blocks.slice(0, 100).map((b) => ({
      title: b.title,
      kind: b.kind,
      content: b.content,
      ...(b.fileStorageId ? { fileStorageId: b.fileStorageId } : {}),
      ...(b.fileMimeType ? { fileMimeType: b.fileMimeType } : {}),
      ...(!b.fileStorageId && b.imageDataUrl ? { imageDataUrl: b.imageDataUrl } : {}),
      ...(b.annotationsJson ? { annotationsJson: b.annotationsJson } : {}),
      presenter: b.presenter,
    })),
  }).slice(0, 500_000);

  const rawBody =
    blocks.length === 0
      ? `# ${cleanTitle}\n\n_Empty Interactive Screen._`
      : blocks
          .map((b, idx) => {
            const heading = b.title?.trim() || `Slide ${idx + 1}`;
            if (b.kind === "image") {
              const caption = b.content.trim()
                ? b.content.trim()
                : `[Visual asset: ${b.fileMimeType || "image"}]`;
              return `# ${heading}\n\n${caption}`;
            }
            return `# ${heading}\n\n${b.content.trim() || "_(No text content)_"}`;
          })
          .join("\n\n---\n\n");

  return {
    snapshotJson,
    body: rawBody.slice(0, PROJECT_LIMITS.docBody),
  };
}

/** Builds serialized `browser_state` JSON snapshot and searchable text body for a Browser/Code tab. */
export function buildBrowserSnapshotPayload({
  title,
  kind,
  url,
  content,
  language,
}: {
  title: string;
  kind: "web" | "code";
  url?: string;
  content: string;
  language?: string;
}): { snapshotJson: string; body: string } {
  const cleanTitle = title.trim().slice(0, PROJECT_LIMITS.docTitle) || "Browser";
  const trimmedUrl = url?.trim().slice(0, PROJECT_LIMITS.sourceUrl) || "";
  const trimmedContent = content.slice(0, CANVAS_LIMITS.content);
  const snapshotJson = JSON.stringify({
    version: 1,
    title: cleanTitle,
    kind,
    url: trimmedUrl,
    content: trimmedContent,
    ...(language?.trim() ? { language: language.trim().slice(0, CANVAS_LIMITS.language) } : {}),
  }).slice(0, 500_000);
  const body =
    trimmedContent.trim() ||
    (trimmedUrl ? `Saved web reference: ${trimmedUrl}` : cleanTitle);
  return {
    snapshotJson,
    body: body.slice(0, PROJECT_LIMITS.docBody),
  };
}

async function syncDocRecordContent(
  ctx: MutationCtx,
  {
    doc,
    title,
    body,
    extraPatch,
  }: {
    doc: Doc<"projectDocs">;
    title: string;
    body: string;
    extraPatch?: {
      sourceUrl?: string | undefined;
      boardSnapshotJson?: string | undefined;
      browserSnapshotJson?: string | undefined;
    };
  },
): Promise<void> {
  const cappedBody = body.slice(0, PROJECT_LIMITS.docBody);
  const hasText = cappedBody.trim().length > 0;
  const chunks = hasText ? chunkText(cappedBody) : [];
  const summary = hasText ? summarizeText(cappedBody) : "";

  await replaceProjectDocChunks(ctx, {
    roomId: doc.roomId,
    docId: doc._id,
    title,
    chunks,
  });

  await ctx.db.patch("projectDocs", doc._id, {
    title,
    summary,
    charCount: cappedBody.length,
    chunkCount: chunks.length,
    ...extraPatch,
  });
}

/** Syncs edits from a linked canvas tab (doc/code/web) back to its Google Docs-style Library `projectDocs` record. */
export async function syncCanvasDocToLinkedDoc(
  ctx: MutationCtx,
  params: {
    item: Doc<"projectCanvasItems">;
    title?: string;
    content?: string;
    url?: string;
  },
): Promise<void> {
  if (!params.item.sourceDocId) return;
  const linkedDoc = await ctx.db.get("projectDocs", params.item.sourceDocId);
  if (
    !linkedDoc ||
    linkedDoc.roomId !== params.item.roomId ||
    linkedDoc.workspaceId !== params.item.workspaceId ||
    linkedDoc.itemKind === "board_state"
  ) {
    return;
  }

  const nextTitle =
    (params.title ?? params.item.title).trim().slice(0, PROJECT_LIMITS.docTitle) || "Untitled";
  const nextBody = params.content ?? params.item.content;

  if (linkedDoc.itemKind === "browser_state") {
    const effectiveUrl =
      params.url !== undefined
        ? params.url.trim().slice(0, PROJECT_LIMITS.sourceUrl) || undefined
        : linkedDoc.sourceUrl;
    const { snapshotJson, body } = buildBrowserSnapshotPayload({
      title: nextTitle,
      kind: params.item.kind === "code" ? "code" : "web",
      url: effectiveUrl,
      content: nextBody,
      language: params.item.language,
    });
    await syncDocRecordContent(ctx, {
      doc: linkedDoc,
      title: nextTitle,
      body,
      extraPatch: {
        sourceUrl: effectiveUrl,
        browserSnapshotJson: snapshotJson,
      },
    });
    return;
  }

  await syncDocRecordContent(ctx, {
    doc: linkedDoc,
    title: nextTitle,
    body: nextBody,
    extraPatch:
      params.url !== undefined
        ? { sourceUrl: params.url.trim().slice(0, PROJECT_LIMITS.sourceUrl) || undefined }
        : undefined,
  });
}

/** Syncs blocks & title from an Interactive Screen board tab back to its linked `board_state` Library document. */
export async function syncLinkedBoardStateDoc(
  ctx: MutationCtx,
  canvasItemId: Id<"projectCanvasItems">,
): Promise<void> {
  const item = await ctx.db.get("projectCanvasItems", canvasItemId);
  if (!item || item.kind !== "board" || !item.sourceDocId) return;

  const linkedDoc = await ctx.db.get("projectDocs", item.sourceDocId);
  if (
    !linkedDoc ||
    linkedDoc.roomId !== item.roomId ||
    linkedDoc.workspaceId !== item.workspaceId ||
    linkedDoc.itemKind !== "board_state"
  ) {
    return;
  }

  const blocks = await ctx.db
    .query("projectBoardBlocks")
    .withIndex("by_canvas_item", (q) => q.eq("canvasItemId", item._id))
    .collect();
  blocks.sort((a, b) => a.createdAt - b.createdAt);

  const nextTitle = item.title.trim().slice(0, PROJECT_LIMITS.docTitle) || "Interactive Screen";
  const { snapshotJson, body } = buildBoardSnapshotPayload(nextTitle, blocks);

  await syncDocRecordContent(ctx, {
    doc: linkedDoc,
    title: nextTitle,
    body,
    extraPatch: { boardSnapshotJson: snapshotJson },
  });
}
