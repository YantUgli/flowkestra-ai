import { useRef, useState } from "react";
import { useQuery } from "convex/react";
import { useNavigate } from "react-router-dom";
import { Check, ChevronDown, Plus } from "lucide-react";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { useOptionalGiaPopup } from "@/components/gia-guided-popup/use-gia-popup.ts";
import CreateWorkspaceForm from "@/components/create-workspace-form.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";

export default function WorkspaceSwitcher({
  workspaceId,
  brandName,
  logoUrl,
  accentColor = "#2563eb",
  onNavigate,
}: {
  workspaceId: Id<"workspaces">;
  brandName?: string;
  logoUrl?: string;
  accentColor?: string;
  onNavigate?: () => void;
}) {
  const workspaces = useQuery(api.workspaces.listMine, {});
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const pendingCreateRef = useRef(false);
  const giaPopup = useOptionalGiaPopup();

  if (workspaces === undefined) return <Skeleton className="h-12 w-full rounded-lg" />;
  const current = workspaces.find((w) => w._id === workspaceId);
  const label = brandName?.trim() || current?.name || "Company";

  return (
    <div className="w-full">
      <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
        <DropdownMenuTrigger
          aria-label={`Switch company (${label})`}
          className="flex w-full min-w-0 cursor-pointer items-center gap-2.5 rounded-lg px-2 py-2 text-left transition-colors hover:bg-foreground/5"
        >
          {logoUrl ? (
            <img
              src={logoUrl}
              alt={label}
              className="size-8 shrink-0 rounded-lg border border-border/60 bg-background/80 object-contain p-0.5"
            />
          ) : (
            <span
              className="relative flex size-8 shrink-0 items-center justify-center rounded-lg text-white shadow-xs ring-1 ring-white/15"
              style={{
                background: `linear-gradient(135deg, ${accentColor}, ${accentColor}bb)`,
              }}
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
                className="size-4 opacity-95"
              >
                <path
                  d="M12 3.5L19.5 7.75V16.25L12 20.5L4.5 16.25V7.75L12 3.5Z"
                  stroke="currentColor"
                  strokeWidth="1.8"
                />
                <circle cx="12" cy="12" r="2.75" fill="currentColor" />
              </svg>
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm leading-tight font-semibold tracking-tight text-foreground">
              {label}
            </p>
            <p className="truncate text-[11px] text-muted-foreground">
              Switch company
            </p>
          </div>
          <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          className="w-60"
          onCloseAutoFocus={(e) => {
            if (pendingCreateRef.current) {
              e.preventDefault();
              pendingCreateRef.current = false;
              if (giaPopup) {
                giaPopup.openPopup({
                  mode: "workspace_setup",
                  title: "Create New Workspace with GIA",
                  subtitle: "Chat, paste your website, or attach brochures.",
                  allowCloneWorkspace: true,
                });
              } else {
                setCreateOpen(true);
              }
            }
          }}
        >
          {workspaces.map((w) => {
            const isCurrent = w._id === workspaceId;
            return (
              <DropdownMenuItem
                key={w._id}
                onSelect={() => {
                  if (!isCurrent) {
                    onNavigate?.();
                    navigate(`/w/${w._id}`);
                  }
                }}
                className={`flex cursor-pointer items-center justify-between gap-2 ${
                  isCurrent ? "bg-foreground/8 font-semibold text-foreground" : "font-medium"
                }`}
              >
                <span className="truncate">{w.name}</span>
                <span className="flex shrink-0 items-center gap-1.5">
                  {w.suspendedAt && (
                    <Badge
                      variant="outline"
                      className="shrink-0 border-amber-500/40 bg-amber-500/10 px-1.5 py-0 text-[10px] font-normal text-amber-700 dark:text-amber-300"
                    >
                      Paused
                    </Badge>
                  )}
                  {isCurrent && <Check className="size-3.5 text-primary" />}
                </span>
              </DropdownMenuItem>
            );
          })}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={() => {
              pendingCreateRef.current = true;
              setMenuOpen(false);
            }}
            className="cursor-pointer gap-1.5 font-medium"
          >
            <Plus className="size-3.5" />
            <span>Create new workspace</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto bg-background p-5 sm:max-w-2xl">
          <DialogHeader className="sr-only">
            <DialogTitle>Create New Workspace with GIA</DialogTitle>
            <DialogDescription>
              Set up a separate company, brand, or client workspace guided step by step by GIA.
            </DialogDescription>
          </DialogHeader>
          <CreateWorkspaceForm onCreated={() => setCreateOpen(false)} />
        </DialogContent>
      </Dialog>
    </div>
  );
}
