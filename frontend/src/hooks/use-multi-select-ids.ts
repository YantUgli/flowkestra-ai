import { useCallback, useMemo, useState } from "react";

export type ModifierClickEvent = {
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
};

type SelectionState<T extends string> = {
  ids: Set<T>;
  anchor: T | null;
};

/**
 * Computes contiguous range selection between anchorId and targetId within orderedIds.
 */
export function selectRangeIds<T extends string>(
  orderedIds: readonly T[],
  anchorId: T,
  targetId: T,
): T[] {
  const startIdx = orderedIds.indexOf(anchorId);
  const endIdx = orderedIds.indexOf(targetId);
  if (startIdx < 0 || endIdx < 0) return [targetId];
  const lo = Math.min(startIdx, endIdx);
  const hi = Math.max(startIdx, endIdx);
  return orderedIds.slice(lo, hi + 1);
}

/**
 * Reusable multi-select hook supporting Ctrl/Cmd+Click toggle and Shift+Click range select.
 */
export function useMultiSelectIds<T extends string>(orderedIds: readonly T[]) {
  const [state, setState] = useState<SelectionState<T>>({
    ids: new Set(),
    anchor: null,
  });

  // Drop IDs that disappeared from the visible list (deleted, filtered, archived).
  const validIds = useMemo(() => {
    const allowed = new Set(orderedIds);
    const filtered = new Set<T>();
    for (const id of state.ids) {
      if (allowed.has(id)) filtered.add(id);
    }
    return filtered;
  }, [orderedIds, state.ids]);

  const handleItemClick = useCallback(
    (
      id: T,
      event: ModifierClickEvent,
      fallbackAnchorId?: T | null,
    ): boolean => {
      const isCtrl = Boolean(event.ctrlKey || event.metaKey);
      const isShift = Boolean(event.shiftKey);

      if (!isCtrl && !isShift) {
        setState((prev) =>
          prev.ids.size > 0 || prev.anchor !== id
            ? { ids: new Set(), anchor: id }
            : prev,
        );
        return false;
      }

      setState((prev) => {
        if (isShift) {
          const anchor =
            (prev.anchor && orderedIds.includes(prev.anchor)
              ? prev.anchor
              : undefined) ??
            (fallbackAnchorId && orderedIds.includes(fallbackAnchorId)
              ? fallbackAnchorId
              : undefined) ??
            id;
          const range = selectRangeIds(orderedIds, anchor, id);
          const nextIds = isCtrl ? new Set(prev.ids) : new Set<T>();
          for (const item of range) {
            nextIds.add(item);
          }
          return { ids: nextIds, anchor };
        }

        const nextIds = new Set(prev.ids);
        if (nextIds.has(id)) {
          nextIds.delete(id);
        } else {
          nextIds.add(id);
        }
        return { ids: nextIds, anchor: id };
      });

      return true;
    },
    [orderedIds],
  );

  const toggleId = useCallback((id: T) => {
    setState((prev) => {
      const nextIds = new Set(prev.ids);
      if (nextIds.has(id)) {
        nextIds.delete(id);
      } else {
        nextIds.add(id);
      }
      return { ids: nextIds, anchor: id };
    });
  }, []);

  const selectAll = useCallback(() => {
    setState({
      ids: new Set(orderedIds),
      anchor: orderedIds[0] ?? null,
    });
  }, [orderedIds]);

  const clearSelection = useCallback(() => {
    setState({ ids: new Set(), anchor: null });
  }, []);

  return {
    selectedIds: validIds,
    selectedList: useMemo(() => [...validIds], [validIds]),
    selectedCount: validIds.size,
    hasSelection: validIds.size > 0,
    handleItemClick,
    toggleId,
    selectAll,
    clearSelection,
  };
}
