import {
  Bot,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Globe,
  Presentation,
  type LucideIcon,
} from "lucide-react";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import type { FileCabinetSection } from "../_components/room-file-cabinet.tsx";

export type DocVisualMeta = {
  label: string;
  badgeClass: string;
  Icon: LucideIcon;
};

export function slugifyName(raw: string): string {
  return (
    raw
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "room"
  );
}

export function downloadTextBlob(
  content: string,
  filename: string,
  mimeType = "text/markdown",
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

/** Resolves a consistent badge label, color class, and icon for Project Library documents. */
export function getDocVisualMeta(doc: {
  itemKind?: string;
  mimeType?: string;
  fileName?: string;
  sourceUrl?: string;
}): DocVisualMeta {
  const kind = doc.itemKind ?? "source_doc";
  const mime = (doc.mimeType ?? "").toLowerCase();
  const fileName = (doc.fileName ?? "").toLowerCase();

  if (kind === "agent_blueprint") {
    return {
      label: "AGENT",
      badgeClass: "border-violet-500/30 bg-violet-500/10 text-violet-600 dark:text-violet-300",
      Icon: Bot,
    };
  }
  if (
    kind === "board_pdf" ||
    kind === "canvas_pdf" ||
    kind === "web_pdf" ||
    mime.includes("pdf") ||
    fileName.endsWith(".pdf")
  ) {
    return {
      label: "PDF",
      badgeClass: "border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-300",
      Icon: Presentation,
    };
  }
  if (kind === "browser_state") {
    return {
      label: "BROWSER",
      badgeClass: "border-sky-500/30 bg-sky-500/10 text-sky-600 dark:text-sky-300",
      Icon: Globe,
    };
  }
  if (kind === "web_snapshot" || doc.sourceUrl) {
    return {
      label: "WEB",
      badgeClass: "border-sky-500/30 bg-sky-500/10 text-sky-600 dark:text-sky-300",
      Icon: Globe,
    };
  }
  if (kind === "code_snapshot") {
    return {
      label: "CODE",
      badgeClass: "border-indigo-500/30 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300",
      Icon: FileCode2,
    };
  }
  if (kind === "board_state") {
    return {
      label: "INTERACTIVE",
      badgeClass: "border-primary/30 bg-primary/10 text-primary",
      Icon: Presentation,
    };
  }
  if (kind === "board_doc") {
    return {
      label: "BOARD",
      badgeClass: "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300",
      Icon: Presentation,
    };
  }
  if (fileName.endsWith(".csv") || fileName.endsWith(".xlsx")) {
    return {
      label: "SHEET",
      badgeClass: "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300",
      Icon: FileSpreadsheet,
    };
  }
  return {
    label: "DOC",
    badgeClass: "border-border bg-muted/60 text-muted-foreground",
    Icon: FileText,
  };
}

/** Builds consistent breadcrumb segments for Library / File Cabinet views across all room shells. */
export function buildRoomLibraryBreadcrumb({
  activeView,
  selectedDocId,
  selectedDocTitle,
  fileCabinetSection,
  onOpenLibrary,
}: {
  activeView: "library" | "files";
  selectedDocId: Id<"projectDocs"> | null;
  selectedDocTitle: string;
  fileCabinetSection: FileCabinetSection;
  onOpenLibrary: () => void;
}) {
  if (activeView === "library") {
    return [{ label: "Library" }];
  }
  return [
    { label: "Library", onClick: onOpenLibrary },
    {
      label: selectedDocId
        ? selectedDocTitle
        : fileCabinetSection === "memory-md"
          ? "MEMORY.md"
          : fileCabinetSection === "knowledge-md"
            ? "KNOWLEDGE.md"
            : "ROOM.md",
    },
  ];
}
