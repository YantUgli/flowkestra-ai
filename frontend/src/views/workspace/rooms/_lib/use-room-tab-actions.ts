import { useCallback, useState } from "react";
import { useConvex, useMutation } from "convex/react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Doc, Id } from "@/convex/_generated/dataModel.d.ts";
import {
  buildCanvasItemSaveSource,
  saveCabinetSourceToLibrary,
  type SaveCabinetSource,
} from "@/lib/save-cabinet-source.ts";
import { getErrorMessage } from "@/lib/errors.ts";

export type CanvasTabItem = Doc<"projectCanvasItems"> & { hasBlocks?: boolean };

/**
 * Shared handlers for inline-renaming, direct cloud-linked closing, and
 * 2-step save-before-closing canvas tabs across Project Suites, Meeting Room,
 * and Marketing project rooms.
 */
export function useRoomTabActions({
  roomId,
  canvasItems,
  flushActiveCanvas,
}: {
  roomId: Id<"rooms"> | null | undefined;
  canvasItems: CanvasTabItem[] | undefined;
  flushActiveCanvas?: () => Promise<unknown>;
}) {
  const convex = useConvex();
  const updateCanvasItem = useMutation(api.projects.updateCanvasItem);
  const removeCanvasItem = useMutation(api.projects.removeCanvasItem);
  const addDoc = useMutation(api.projects.addDoc);
  const generateUploadUrl = useMutation(api.knowledge.generateUploadUrl);

  const [pendingSaveClose, setPendingSaveClose] = useState<{
    targetId: Id<"projectCanvasItems">;
    source: SaveCabinetSource;
  } | null>(null);

  const renameCanvasView = useCallback(
    async (targetId: string, nextTitle: string) => {
      const trimmed = nextTitle.trim();
      if (!trimmed) return;
      const existing = canvasItems?.find((item) => String(item._id) === targetId);
      if (existing && existing.title === trimmed) return;
      try {
        await updateCanvasItem({
          itemId: targetId as Id<"projectCanvasItems">,
          title: trimmed,
        });
      } catch (error) {
        toast.error(getErrorMessage(error, "Could not rename tab"));
      }
    },
    [canvasItems, updateCanvasItem],
  );

  const closeCanvasView = useCallback(
    async (targetId: string) => {
      try {
        await flushActiveCanvas?.();
      } catch {
        // Proceed closing if flush fails; existing item state remains intact in DB.
      }
      await removeCanvasItem({ itemId: targetId as Id<"projectCanvasItems"> });
    },
    [flushActiveCanvas, removeCanvasItem],
  );

  const buildFreshSourceForTarget = useCallback(
    async (targetItem: CanvasTabItem): Promise<SaveCabinetSource> => {
      const blocks =
        targetItem.kind === "board"
          ? await convex.query(api.project_board.listBlocks, {
              canvasItemId: targetItem._id,
            })
          : [];
      const freshItems = roomId
        ? await convex.query(api.projects.listCanvasItems, { roomId }).catch(() => null)
        : null;
      const latestItem =
        freshItems?.find((i) => i._id === targetItem._id) ?? targetItem;
      return buildCanvasItemSaveSource(latestItem, blocks);
    },
    [convex, roomId],
  );

  const requestSaveAndCloseView = useCallback(
    async (targetId: string) => {
      try {
        await flushActiveCanvas?.();
      } catch {
        // Continue with latest server snapshot.
      }
      const targetItem = canvasItems?.find((item) => String(item._id) === targetId);
      if (!roomId || !targetItem) {
        await removeCanvasItem({ itemId: targetId as Id<"projectCanvasItems"> });
        return;
      }
      try {
        const source = await buildFreshSourceForTarget(targetItem);
        setPendingSaveClose({ targetId: targetItem._id, source });
      } catch (error) {
        toast.error(getErrorMessage(error, "Could not prepare file for saving"));
      }
    },
    [
      flushActiveCanvas,
      canvasItems,
      roomId,
      removeCanvasItem,
      buildFreshSourceForTarget,
    ],
  );

  const saveAndCloseCanvasView = useCallback(
    async (targetId: string) => {
      const targetItem = canvasItems?.find((item) => String(item._id) === targetId);
      if (!roomId || !targetItem) {
        await removeCanvasItem({ itemId: targetId as Id<"projectCanvasItems"> });
        return;
      }

      try {
        await flushActiveCanvas?.();
        const source = await buildFreshSourceForTarget(targetItem);
        const saved = await saveCabinetSourceToLibrary({
          roomId,
          source,
          title: targetItem.title,
          addDoc,
          generateUploadUrl,
        });
        toast.success(`Saved "${saved.title}" to Project Library`);
        await removeCanvasItem({ itemId: targetItem._id });
      } catch (error) {
        toast.error(getErrorMessage(error, "Could not save before closing"));
        throw error;
      }
    },
    [
      canvasItems,
      roomId,
      flushActiveCanvas,
      buildFreshSourceForTarget,
      addDoc,
      generateUploadUrl,
      removeCanvasItem,
    ],
  );

  const closeSaveDialogProps = {
    open: pendingSaveClose !== null,
    onOpenChange: (open: boolean) => {
      if (!open) setPendingSaveClose(null);
    },
    source: pendingSaveClose?.source ?? null,
    submitLabel: "Save & Close",
    onSaved: async () => {
      if (!pendingSaveClose) return;
      const targetId = pendingSaveClose.targetId;
      setPendingSaveClose(null);
      await removeCanvasItem({ itemId: targetId });
    },
  };

  return {
    renameCanvasView,
    closeCanvasView,
    requestSaveAndCloseView,
    saveAndCloseCanvasView,
    closeSaveDialogProps,
  };
}
