import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { FILE_CABINET_FOLDERS, PROJECT_LIMITS } from "@/convex/lib/project_context.ts";
import type { GenericBoardBlock } from "@/views/workspace/meeting/_components/board-block.tsx";

export type SaveCabinetSource =
  | {
      kind: "board";
      title: string;
      blocks: GenericBoardBlock[];
      sourceCanvasItemId?: Id<"projectCanvasItems">;
    }
  | {
      kind: "doc";
      title: string;
      body: string;
      sourceCanvasItemId?: Id<"projectCanvasItems">;
    }
  | {
      kind: "web";
      title: string;
      url: string;
      body: string;
      sourceCanvasItemId?: Id<"projectCanvasItems">;
    }
  | {
      kind: "code";
      title: string;
      body: string;
      language?: string;
      sourceCanvasItemId?: Id<"projectCanvasItems">;
    }
  | {
      kind: "agent";
      agentId: Id<"agents">;
      agentName: string;
    };

export type SaveCabinetFormat = "doc" | "pdf" | "board_state" | "browser_state";

export type SaveCabinetResult = { docId: Id<"projectDocs">; folder: string; title: string };

export function slugifyFilePart(raw: string, fallback = "document"): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return cleaned || fallback;
}

export function normalizeHttpUrl(raw?: string): string | undefined {
  const trimmed = raw?.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export function formatBoardMarkdown(title: string, blocks: GenericBoardBlock[]): string {
  if (blocks.length === 0) return `# ${title}\n\n_Empty Interactive Screen._`;
  return blocks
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
}

export function defaultFormatForSource(source: SaveCabinetSource): SaveCabinetFormat {
  if (source.kind === "board") return "board_state";
  if (source.kind === "web" || source.kind === "code") return "browser_state";
  return "doc";
}

export function serializeBrowserStateSnapshot(
  title: string,
  source: Extract<SaveCabinetSource, { kind: "web" | "code" }>,
  normalizedUrl?: string,
): string {
  const validUrl = normalizedUrl ?? (source.kind === "web" ? normalizeHttpUrl(source.url) : undefined);
  const content =
    source.kind === "code"
      ? source.body
      : validUrl
        ? ""
        : source.body;
  return JSON.stringify({
    version: 1,
    title,
    kind: source.kind,
    url: validUrl ?? "",
    content: content.slice(0, PROJECT_LIMITS.docBody),
    ...(source.kind === "code" && source.language ? { language: source.language } : {}),
  });
}

export function serializeBoardStateSnapshot(
  title: string,
  blocks: GenericBoardBlock[],
): string {
  return JSON.stringify({
    version: 1,
    title,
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
  });
}

export function defaultFolderForSource(source: SaveCabinetSource): string {
  return source.kind === "agent"
    ? FILE_CABINET_FOLDERS.agents
    : FILE_CABINET_FOLDERS.exports;
}

export type CanvasItemSaveState = {
  kind: "board" | "doc" | "web" | "code";
  content: string;
  url?: string;
  sourceDocId?: Id<"projectDocs">;
  hasBlocks?: boolean;
};

/**
 * Returns true only when closing the tab requires a "Save changes before closing?" prompt:
 * cloud-linked Library docs auto-save like Google Docs and close immediately;
 * untouched empty draft tabs also close immediately.
 */
export function canvasItemNeedsSaveOnClose(item: CanvasItemSaveState): boolean {
  if (item.sourceDocId) return false;
  if (item.kind === "board") return item.hasBlocks !== false;
  if (item.kind === "web") return Boolean(item.url?.trim() || item.content.trim());
  return Boolean(item.content.trim());
}

export function buildCanvasItemSaveSource(
  item: {
    _id: Id<"projectCanvasItems">;
    kind: "board" | "doc" | "web" | "code";
    title: string;
    content: string;
    url?: string;
    language?: string;
  },
  blocks: GenericBoardBlock[] = [],
): SaveCabinetSource {
  if (item.kind === "board") {
    return {
      kind: "board",
      title: item.title,
      blocks,
      sourceCanvasItemId: item._id,
    };
  }
  if (item.kind === "web") {
    return {
      kind: "web",
      title: item.title,
      url: item.url ?? "",
      body: item.content,
      sourceCanvasItemId: item._id,
    };
  }
  if (item.kind === "code") {
    return {
      kind: "code",
      title: item.title,
      body: item.content,
      language: item.language,
      sourceCanvasItemId: item._id,
    };
  }
  return {
    kind: "doc",
    title: item.title,
    body: item.content,
    sourceCanvasItemId: item._id,
  };
}

function formatShortDate(): string {
  return new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function defaultTitleForSource(source: SaveCabinetSource): string {
  if (source.kind === "agent") return source.agentName;
  const dateTag = formatShortDate();
  if (source.kind === "board") {
    const base = source.title?.trim() || "Interactive Screen";
    const blockNote = source.blocks.length > 0 ? ` (${source.blocks.length} blocks)` : "";
    return `${base}${blockNote} · ${dateTag}`.slice(0, PROJECT_LIMITS.docTitle);
  }
  if (source.kind === "web") {
    const host = (() => {
      try {
        return source.url ? new URL(source.url).hostname.replace(/^www\./, "") : "";
      } catch {
        return "";
      }
    })();
    const base = source.title?.trim() || host || "Web Reference";
    return (host && !base.toLowerCase().includes(host.toLowerCase())
      ? `${base} (${host}) · ${dateTag}`
      : `${base} · ${dateTag}`
    ).slice(0, PROJECT_LIMITS.docTitle);
  }
  if (source.kind === "code") {
    const base = source.title?.trim() || "Live Preview";
    return `${base} · ${dateTag}`.slice(0, PROJECT_LIMITS.docTitle);
  }
  const base = source.title?.trim() || "Document";
  return `${base} · ${dateTag}`.slice(0, PROJECT_LIMITS.docTitle);
}

/**
 * Persist a canvas item, board, web snapshot, code preview, or agent blueprint
 * into the room's Project Library (File Cabinet).
 */
export async function saveCabinetSourceToLibrary({
  roomId,
  source,
  title,
  format,
  folder,
  agentBlueprint,
  addDoc,
  generateUploadUrl,
}: {
  roomId: Id<"rooms">;
  source: SaveCabinetSource;
  title?: string;
  format?: SaveCabinetFormat;
  folder?: string;
  agentBlueprint?: { markdownSummary: string; bundleJson: string } | null;
  addDoc: (args: {
    roomId: Id<"rooms">;
    title: string;
    body: string;
    sourceUrl?: string;
    storageId?: Id<"_storage">;
    fileName?: string;
    mimeType?: string;
    fileSize?: number;
    summary?: string;
    folder?: string;
    itemKind?:
      | "source_doc"
      | "canvas_doc"
      | "canvas_pdf"
      | "board_doc"
      | "board_pdf"
      | "board_state"
      | "web_snapshot"
      | "web_pdf"
      | "browser_state"
      | "code_snapshot"
      | "agent_blueprint";
    sourceCanvasItemId?: Id<"projectCanvasItems">;
    agentBundleJson?: string;
    boardSnapshotJson?: string;
    browserSnapshotJson?: string;
  }) => Promise<Id<"projectDocs">>;
  generateUploadUrl: () => Promise<string>;
}): Promise<SaveCabinetResult> {
  const resolvedFolder = folder ?? defaultFolderForSource(source);
  const resolvedFormat = format ?? defaultFormatForSource(source);
  const cleanTitle =
    title?.trim().slice(0, PROJECT_LIMITS.docTitle) ||
    defaultTitleForSource(source) ||
    "Untitled";
  const fileSlug = slugifyFilePart(cleanTitle);

  let docId: Id<"projectDocs">;

  if (source.kind === "agent") {
    if (!agentBlueprint) {
      throw new Error("Agent blueprint is still loading");
    }
    docId = await addDoc({
      roomId,
      title: cleanTitle,
      body: agentBlueprint.markdownSummary.slice(0, PROJECT_LIMITS.docBody),
      summary: `${source.agentName} portable agent blueprint`,
      folder: resolvedFolder,
      itemKind: "agent_blueprint",
      agentBundleJson: agentBlueprint.bundleJson,
      fileName: `${fileSlug}.agent.json`,
      mimeType: "application/json",
    });
  } else if (resolvedFormat === "board_state" && source.kind === "board") {
    const searchableBody = formatBoardMarkdown(cleanTitle, source.blocks);
    const boardSnapshotJson = serializeBoardStateSnapshot(cleanTitle, source.blocks);
    docId = await addDoc({
      roomId,
      title: cleanTitle,
      body: searchableBody.slice(0, PROJECT_LIMITS.docBody),
      summary: `Interactive Screen (${source.blocks.length} ${source.blocks.length === 1 ? "slide" : "slides"}) — restorable`,
      folder: resolvedFolder,
      itemKind: "board_state",
      sourceCanvasItemId: source.sourceCanvasItemId,
      boardSnapshotJson,
      fileName: `${fileSlug}.board.json`,
      mimeType: "application/json",
    });
  } else if (
    resolvedFormat === "browser_state" &&
    (source.kind === "web" || source.kind === "code")
  ) {
    const validSourceUrl =
      source.kind === "web" ? normalizeHttpUrl(source.url) : undefined;
    const browserSnapshotJson = serializeBrowserStateSnapshot(
      cleanTitle,
      source,
      validSourceUrl,
    );
    const searchableBody =
      source.body.trim() ||
      (validSourceUrl ? `Saved web reference: ${validSourceUrl}` : cleanTitle);
    const hostLabel = validSourceUrl
      ? (() => {
          try {
            return new URL(validSourceUrl).hostname.replace(/^www\./, "");
          } catch {
            return "";
          }
        })()
      : "";
    docId = await addDoc({
      roomId,
      title: cleanTitle,
      body: searchableBody.slice(0, PROJECT_LIMITS.docBody),
      ...(validSourceUrl ? { sourceUrl: validSourceUrl } : {}),
      summary: hostLabel
        ? `Browser (${hostLabel}) — restorable`
        : "Browser view — restorable",
      folder: resolvedFolder,
      itemKind: "browser_state",
      sourceCanvasItemId: source.sourceCanvasItemId,
      browserSnapshotJson,
      fileName: `${fileSlug}.browser.json`,
      mimeType: "application/json",
    });
  } else if (resolvedFormat === "pdf") {
    let bytes: Uint8Array;
    let filename: string;
    let searchableBody: string;
    let itemKind: "board_pdf" | "canvas_pdf" | "web_pdf";
    const validSourceUrl =
      source.kind === "web" ? normalizeHttpUrl(source.url) : undefined;

    if (source.kind === "board") {
      const { generateBoardPdfBytes } = await import(
        "@/views/workspace/meeting/_lib/export-board-pdf.ts"
      );
      const generated = await generateBoardPdfBytes({
        title: cleanTitle,
        blocks: source.blocks,
      });
      bytes = generated.bytes;
      filename = generated.filename;
      searchableBody = formatBoardMarkdown(cleanTitle, source.blocks);
      itemKind = "board_pdf";
    } else {
      const { generateTextDocumentPdf, sanitizePdfFilename } = await import(
        "@/lib/export-business-doc-pdf.ts"
      );
      const textBody =
        source.kind === "web"
          ? source.body.trim() ||
            (validSourceUrl ? `Web reference: ${validSourceUrl}` : cleanTitle)
          : source.body.trim() || cleanTitle;
      bytes = await generateTextDocumentPdf({
        title: cleanTitle,
        subtitle:
          source.kind === "web"
            ? validSourceUrl
            : source.kind === "code" && source.language
              ? `Code (${source.language})`
              : undefined,
        body: textBody,
      });
      filename = sanitizePdfFilename(cleanTitle);
      searchableBody = textBody;
      itemKind = source.kind === "web" ? "web_pdf" : "canvas_pdf";
    }

    const uploadUrl = await generateUploadUrl();
    const blob = new Blob([bytes.buffer as ArrayBuffer], {
      type: "application/pdf",
    });
    const uploadRes = await fetch(uploadUrl, {
      method: "POST",
      headers: { "Content-Type": "application/pdf" },
      body: blob,
    });
    if (!uploadRes.ok) {
      throw new Error("Could not upload generated PDF");
    }
    const { storageId } = (await uploadRes.json()) as { storageId: string };

    docId = await addDoc({
      roomId,
      title: cleanTitle,
      body: searchableBody.slice(0, PROJECT_LIMITS.docBody),
      ...(validSourceUrl ? { sourceUrl: validSourceUrl } : {}),
      storageId: storageId as Id<"_storage">,
      fileName: filename,
      mimeType: "application/pdf",
      fileSize: bytes.byteLength,
      folder: resolvedFolder,
      itemKind,
      sourceCanvasItemId: source.sourceCanvasItemId,
    });
  } else {
    let mdBody: string;
    let itemKind: "canvas_doc" | "board_doc" | "web_snapshot" | "code_snapshot";
    let validSourceUrl: string | undefined;

    if (source.kind === "board") {
      mdBody = formatBoardMarkdown(cleanTitle, source.blocks);
      itemKind = "board_doc";
    } else if (source.kind === "web") {
      validSourceUrl = normalizeHttpUrl(source.url);
      mdBody =
        source.body.trim() ||
        (validSourceUrl ? `Saved web bookmark: ${validSourceUrl}` : cleanTitle);
      itemKind = "web_snapshot";
    } else if (source.kind === "code") {
      const trimmed = source.body.trim();
      const lang = source.language?.trim() || "html";
      mdBody = trimmed.startsWith("```")
        ? trimmed
        : `\`\`\`${lang}\n${trimmed || "<!-- empty -->"}\n\`\`\``;
      itemKind = "code_snapshot";
    } else {
      mdBody = source.body.trim() || cleanTitle;
      itemKind = "canvas_doc";
    }

    docId = await addDoc({
      roomId,
      title: cleanTitle,
      body: mdBody.slice(0, PROJECT_LIMITS.docBody),
      ...(validSourceUrl ? { sourceUrl: validSourceUrl } : {}),
      fileName: `${fileSlug}.md`,
      mimeType: "text/markdown",
      folder: resolvedFolder,
      itemKind,
      sourceCanvasItemId: source.sourceCanvasItemId,
    });
  }

  return { docId, folder: resolvedFolder, title: cleanTitle };
}
