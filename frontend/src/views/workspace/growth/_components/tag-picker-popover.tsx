import { useMemo, useState } from "react";
import { useQuery } from "convex/react";
import { Check, Plus, Search, Settings2 } from "lucide-react";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { Input } from "@/components/ui/input.tsx";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover.tsx";
import { cn } from "@/lib/utils.ts";
import { TAG_COLORS } from "./crm-shared-ui.tsx";

export default function TagPickerPopover({
  workspaceId,
  selectedTags,
  onToggleTag,
  triggerLabel = "+ Add tag",
  align = "start",
  onOpenManager,
  className,
}: {
  workspaceId: Id<"workspaces">;
  selectedTags: string[];
  onToggleTag: (tagName: string) => void | Promise<void>;
  triggerLabel?: string;
  align?: "start" | "end" | "center";
  onOpenManager?: () => void;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const workspaceTagsData = useQuery(api.crm.listWorkspaceTags, { workspaceId });

  const selectedLower = useMemo(
    () => new Set(selectedTags.map((t) => t.trim().toLowerCase())),
    [selectedTags],
  );

  const allTags = useMemo(
    () => workspaceTagsData?.tags ?? [],
    [workspaceTagsData?.tags],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allTags;
    return allTags.filter((t) => t.name.toLowerCase().includes(q));
  }, [allTags, query]);

  const trimmedQuery = query.trim().slice(0, 40);
  const hasExactMatch =
    trimmedQuery.length > 0 &&
    allTags.some((t) => t.name.toLowerCase() === trimmedQuery.toLowerCase());

  const handlePick = async (tagName: string) => {
    await onToggleTag(tagName);
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery("");
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            "inline-flex h-6 cursor-pointer items-center gap-1 rounded-full border border-dashed border-border bg-background px-2.5 text-[11px] font-medium text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground",
            className,
          )}
        >
          <span>{triggerLabel}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent align={align} className="w-60 p-2">
        <div className="relative mb-2">
          <Search className="pointer-events-none absolute top-1/2 left-2 size-3 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && trimmedQuery) {
                e.preventDefault();
                if (hasExactMatch) {
                  const match = allTags.find(
                    (t) => t.name.toLowerCase() === trimmedQuery.toLowerCase(),
                  );
                  if (match) void handlePick(match.name);
                } else {
                  void handlePick(trimmedQuery);
                  setQuery("");
                }
              }
            }}
            placeholder="Search or create tag..."
            className="h-7 pl-7 text-xs"
            autoFocus
          />
        </div>

        <div className="max-h-52 space-y-0.5 overflow-y-auto">
          {filtered.length === 0 && !trimmedQuery && (
            <p className="py-3 text-center text-[11px] text-muted-foreground">
              Type a tag name to create one.
            </p>
          )}
          {filtered.map((tag) => {
            const isSelected = selectedLower.has(tag.name.toLowerCase());
            const dotClass =
              (TAG_COLORS[tag.color] ?? TAG_COLORS.slate).dotClass;
            return (
              <button
                key={tag.name}
                type="button"
                onClick={() => void handlePick(tag.name)}
                className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs hover:bg-accent"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    className={cn("size-2 shrink-0 rounded-full", dotClass)}
                  />
                  <span className="truncate font-medium">{tag.name}</span>
                </span>
                <span className="flex shrink-0 items-center gap-1.5">
                  {tag.count > 0 && (
                    <span className="font-mono text-[10px] text-muted-foreground">
                      {tag.count}
                    </span>
                  )}
                  <Check
                    className={cn(
                      "size-3.5 text-primary transition-opacity",
                      isSelected ? "opacity-100" : "opacity-0",
                    )}
                  />
                </span>
              </button>
            );
          })}

          {trimmedQuery && !hasExactMatch && (
            <button
              type="button"
              onClick={() => {
                void handlePick(trimmedQuery);
                setQuery("");
              }}
              className="mt-1 flex w-full cursor-pointer items-center gap-1.5 rounded-md border border-dashed border-primary/40 bg-primary/5 px-2 py-1.5 text-left text-xs font-medium text-primary hover:bg-primary/10"
            >
              <Plus className="size-3.5 shrink-0" />
              <span className="truncate">
                Create &amp; add &ldquo;{trimmedQuery}&rdquo;
              </span>
            </button>
          )}
        </div>

        {onOpenManager && (
          <div className="mt-2 border-t pt-1.5">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setQuery("");
                onOpenManager();
              }}
              className="flex w-full cursor-pointer items-center gap-1.5 rounded-md px-2 py-1 text-left text-[11px] font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              <Settings2 className="size-3 shrink-0" />
              <span>Manage workspace tags...</span>
            </button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
