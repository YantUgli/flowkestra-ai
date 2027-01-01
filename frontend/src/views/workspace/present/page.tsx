import { useEffect, useState } from "react";
import { useConvexAuth, useQuery } from "convex/react";
import { useParams, useSearchParams } from "react-router-dom";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import NotionBlockEditor from "@/components/lazy-notion-block-editor.tsx";
import { PresentationOverlayShell } from "@/components/presentation-chrome.tsx";
import { SignInButton } from "@/components/ui/signin.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import {
  createPresentationChannel,
  type PresentationLayoutMode,
} from "@/lib/presentation-sync.ts";
import InteractiveBoard from "../meeting/_components/interactive-board.tsx";

export default function BoardPresentPage() {
  const { workspaceId, roomId } = useParams();
  const [searchParams] = useSearchParams();

  const { isAuthenticated, isLoading } = useConvexAuth();
  const wsId = workspaceId as Id<"workspaces">;
  const rId = roomId as Id<"rooms">;
  const initialCanvasParam = searchParams.get("canvas");

  const room = useQuery(
    api.rooms.get,
    isAuthenticated && rId ? { roomId: rId } : "skip",
  );
  const canvasItems = useQuery(
    api.projects.listCanvasItems,
    isAuthenticated && rId ? { roomId: rId } : "skip",
  );

  const [syncedCanvasId, setSyncedCanvasId] = useState<string | undefined>(
    initialCanvasParam ?? undefined,
  );
  const [slideIndex, setSlideIndex] = useState(0);
  const [layoutMode, setLayoutMode] = useState<PresentationLayoutMode>("slides");
  const [pdfPage, setPdfPage] = useState(1);

  useEffect(() => {
    if (!rId) return;
    const ch = createPresentationChannel(String(rId));
    const unsub = ch.subscribe((msg) => {
      if (msg.type === "sync_state") {
        if (msg.canvasItemId) setSyncedCanvasId(msg.canvasItemId);
        setSlideIndex(msg.slideIndex);
        setLayoutMode(msg.layoutMode);
        if (typeof msg.pdfPage === "number") setPdfPage(msg.pdfPage);
      }
    });
    ch.post({ type: "request_state" });
    return () => {
      unsub();
      ch.close();
    };
  }, [rId]);

  const activeItem =
    canvasItems?.find((i) => String(i._id) === syncedCanvasId) ??
    canvasItems?.find((i) => i.kind === "board") ??
    canvasItems?.[0] ??
    null;

  const boardBlocks = useQuery(
    api.project_board.listBlocks,
    isAuthenticated && activeItem?.kind === "board" ? { canvasItemId: activeItem._id } : "skip",
  );

  if (!isLoading && !isAuthenticated) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-3 bg-background p-6 text-center">
        <p className="text-sm font-medium text-foreground">
          Sign in to open the 2nd-monitor presentation screen
        </p>
        <SignInButton />
      </div>
    );
  }

  if (isLoading || room === undefined || canvasItems === undefined) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-4 bg-background p-8">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-96 w-full max-w-5xl" />
      </div>
    );
  }

  if (!activeItem) {
    return (
      <PresentationOverlayShell
        open
        isAudienceWindow
        onExit={() => window.close()}
      >
        <div className="m-auto max-w-md px-6 text-center">
          <h1 className="text-lg font-semibold text-foreground">
            {room?.name ?? "Presentation Window"}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Waiting for content on the active room board or canvas...
          </p>
        </div>
      </PresentationOverlayShell>
    );
  }

  if (activeItem.kind === "board") {
    return (
      <InteractiveBoard
        roomId={rId}
        workspaceId={wsId}
        projectBoardCanvasId={activeItem._id}
        blocks={boardBlocks ?? []}
        stageId="audience-board-stage"
        disabled
        isAudienceWindow
        externalSlideIndex={slideIndex}
        externalLayoutMode={layoutMode}
        externalPdfPage={pdfPage}
        onPresentationStateChange={({ slideIndex: nextIdx, layoutMode: nextMode, pdfPage: nextPdf }) => {
          setSlideIndex(nextIdx);
          setLayoutMode(nextMode);
          if (typeof nextPdf === "number") setPdfPage(nextPdf);
        }}
      />
    );
  }

  return (
    <PresentationOverlayShell
      open
      isAudienceWindow
      onExit={() => window.close()}
    >
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-6 py-10 sm:px-14">
        <div className="mx-auto w-full max-w-6xl flex-1">
          {activeItem.kind === "code" ? (
            <iframe
              title={activeItem.title}
              srcDoc={activeItem.content}
              sandbox="allow-scripts allow-forms"
              className="h-[85vh] w-full rounded-xl border border-border bg-white shadow-xl"
            />
          ) : activeItem.kind === "web" && activeItem.url ? (
            <iframe
              title={activeItem.title}
              src={activeItem.url}
              className="h-[85vh] w-full rounded-xl border border-border bg-white shadow-xl"
            />
          ) : (
            <div className="rounded-2xl border border-border bg-card p-8 shadow-xl sm:p-12">
              <h1 className="mb-6 border-b pb-3 text-2xl font-bold text-foreground">
                {activeItem.title}
              </h1>
              <NotionBlockEditor
                disabled
                frameless
                fullWidth
                value={activeItem.content}
                onChange={() => {}}
              />
            </div>
          )}
        </div>
      </div>
    </PresentationOverlayShell>
  );
}
