import { useRef, useState } from "react";
import { Building2, Check, Columns3, MessageSquare, Pencil, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Switch } from "@/components/ui/switch.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";
import {
  ALL_SALES_OPS_MODULES,
  MAX_TAB_LABEL_LENGTH,
  resolveIndustryEdition,
  type SalesOpsTabKey,
} from "@/lib/workspace-editions.ts";
import { ScopeBadge, SettingsSectionCard } from "./settings-primitives.tsx";

export type WorkspaceSummary = {
  name: string;
  industry?: string;
  customerType?: "b2b" | "b2c" | "both";
  enabledModules?: string[];
  tabLabels?: Record<string, string>;
};

export type ChannelSummary = {
  _id: Id<"whatsappChannels">;
  label: string;
  status: string;
  defaultAgentId?: Id<"agents">;
  autoReplyEnabled: boolean;
};

function formatCustomerFocus(ct?: "b2b" | "b2c" | "both"): string {
  if (ct === "b2c") return "B2C";
  if (ct === "b2b") return "B2B";
  return "B2B & B2C";
}

export default function GeneralModulesSection({
  workspaceId,
  workspace,
  defaultCurrency,
  primaryChannel,
  agentNameById,
  onUpdateEnabledModules,
  onUpdateTabLabels,
}: {
  workspaceId: Id<"workspaces">;
  workspace: WorkspaceSummary | null | undefined;
  defaultCurrency: string;
  primaryChannel: ChannelSummary | null;
  agentNameById: Map<string, string>;
  onUpdateEnabledModules: (enabledModules: SalesOpsTabKey[]) => Promise<unknown>;
  onUpdateTabLabels: (tabLabels: Record<string, string>) => Promise<unknown>;
  onApplyTabPreset?: (args: {
    enabledModules: SalesOpsTabKey[];
    tabLabels: Record<string, string>;
  }) => Promise<unknown>;
}) {
  const [editingKey, setEditingKey] = useState<SalesOpsTabKey | null>(null);
  const [draftLabel, setDraftLabel] = useState("");
  const [savingLabelKey, setSavingLabelKey] = useState<SalesOpsTabKey | null>(null);
  const [resettingNames, setResettingNames] = useState(false);
  const cancelEditRef = useRef(false);

  const editionData = workspace
    ? resolveIndustryEdition(
        workspace.industry,
        workspace.enabledModules,
        workspace.tabLabels,
      )
    : null;

  const hasCustomLabels =
    Object.keys(workspace?.tabLabels ?? {}).length > 0 &&
    Object.values(workspace?.tabLabels ?? {}).some((v) => Boolean(v?.trim()));

  const responderName = primaryChannel?.defaultAgentId
    ? agentNameById.get(primaryChannel.defaultAgentId) ?? "Assigned Agent"
    : "Unassigned";

  const startEditingLabel = (key: SalesOpsTabKey, currentLabel: string) => {
    cancelEditRef.current = false;
    setEditingKey(key);
    setDraftLabel(currentLabel);
  };

  const cancelEditingLabel = () => {
    cancelEditRef.current = true;
    setEditingKey(null);
    setDraftLabel("");
  };

  const commitLabelEdit = async (key: SalesOpsTabKey) => {
    if (cancelEditRef.current) {
      cancelEditRef.current = false;
      return;
    }
    if (!workspace || !editionData || editingKey !== key) return;

    const trimmed = draftLabel.trim().slice(0, MAX_TAB_LABEL_LENGTH);
    const currentLabel = editionData.getLabel(key);
    const fallbackLabel = editionData.getDefaultLabel(key);
    const prevLabels = { ...(workspace.tabLabels ?? {}) };
    const hadCustom = Boolean(prevLabels[key]?.trim());

    setEditingKey(null);
    setDraftLabel("");

    if (!trimmed) {
      if (!hadCustom) return;
      delete prevLabels[key];
      setSavingLabelKey(key);
      try {
        await onUpdateTabLabels(prevLabels);
        toast.success("Tab name reset to default");
      } catch (err) {
        toast.error(getErrorMessage(err, "Could not update tab name"));
      } finally {
        setSavingLabelKey(null);
      }
      return;
    }

    if (trimmed === currentLabel) return;

    if (trimmed === fallbackLabel) {
      if (!hadCustom) return;
      delete prevLabels[key];
    } else {
      prevLabels[key] = trimmed;
    }

    setSavingLabelKey(key);
    try {
      await onUpdateTabLabels(prevLabels);
      toast.success("Tab name updated");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not update tab name"));
    } finally {
      setSavingLabelKey(null);
    }
  };

  return (
    <div className="space-y-5">
      {workspace && editionData && (
        <div className="divide-y divide-border/60 rounded-xl border border-border/75 bg-muted/20 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <Building2 className="size-3.5 text-muted-foreground" />
              <span className="font-medium text-foreground">{workspace.name}</span>
              <span className="text-muted-foreground">·</span>
              <span className="text-muted-foreground">
                {formatCustomerFocus(workspace.customerType)}
              </span>
              <span className="text-muted-foreground">·</span>
              <span className="font-medium text-foreground">{defaultCurrency}</span>
            </div>
            <ScopeBadge
              tone="company_default"
              label="Edit in Company Defaults"
              to={`/w/${workspaceId}/settings?tab=defaults`}
              title="Manage Company Profile, Customer Focus & Currency"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <MessageSquare className="size-3.5 text-muted-foreground" />
              {primaryChannel ? (
                <>
                  <span className="font-medium text-foreground">
                    {primaryChannel.label}
                  </span>
                  <span className="text-muted-foreground">·</span>
                  <span className="text-muted-foreground">
                    AI Responder: {responderName}
                  </span>
                  <span className="text-muted-foreground">·</span>
                  <span className="text-muted-foreground">
                    Auto-Reply {primaryChannel.autoReplyEnabled ? "On" : "Off"}
                  </span>
                </>
              ) : (
                <span className="text-muted-foreground">
                  No WhatsApp channel connected yet
                </span>
              )}
            </div>
            <ScopeBadge
              tone="channel"
              label="Manage in Channels"
              to={`/w/${workspaceId}/settings?tab=channels`}
              title="Configure WhatsApp connection, default AI responder, and Auto-Reply rules"
            />
          </div>
        </div>
      )}

      {workspace && editionData && (
        <SettingsSectionCard
          title="Workspace Tabs & Names"
          description="Show, hide, or rename any tab below — or simply ask GIA in the right pane."
          icon={<Columns3 className="size-4" />}
          headerRight={
            hasCustomLabels ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={resettingNames}
                onClick={() => {
                  setResettingNames(true);
                  setEditingKey(null);
                  void onUpdateTabLabels({})
                    .then(() => toast.success("Tab names reset to defaults"))
                    .catch((err) =>
                      toast.error(getErrorMessage(err, "Could not reset tab names")),
                    )
                    .finally(() => setResettingNames(false));
                }}
                className="h-8 cursor-pointer gap-1.5 text-xs text-muted-foreground hover:text-foreground"
              >
                <RotateCcw className="size-3.5" />
                <span>Reset Names</span>
              </Button>
            ) : undefined
          }
        >
          <div className="grid divide-y divide-border/60 sm:grid-cols-2 sm:divide-y-0">
            {ALL_SALES_OPS_MODULES.filter((m) => m.key !== "settings").map(
              (mod, idx) => {
                const enabled = editionData.visibleTabs.includes(mod.key);
                const label = editionData.getLabel(mod.key);
                const isCustom = editionData.isCustomLabel(mod.key);
                const isEditing = editingKey === mod.key;
                const isSaving = savingLabelKey === mod.key;
                return (
                  <div
                    key={mod.key}
                    className={cn(
                      "flex items-center justify-between gap-3 px-5 py-3.5",
                      idx % 2 === 1 && "sm:border-l sm:border-border/60",
                      idx >= 2 && "sm:border-t sm:border-border/60",
                    )}
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      {isEditing ? (
                        <div className="flex items-center gap-1">
                          <Input
                            value={draftLabel}
                            maxLength={MAX_TAB_LABEL_LENGTH}
                            autoFocus
                            placeholder={editionData.getDefaultLabel(mod.key)}
                            aria-label={`Custom name for ${mod.defaultLabel}`}
                            onChange={(e) => setDraftLabel(e.target.value)}
                            onBlur={() => void commitLabelEdit(mod.key)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                void commitLabelEdit(mod.key);
                              } else if (e.key === "Escape") {
                                e.preventDefault();
                                cancelEditingLabel();
                              }
                            }}
                            className="h-7 px-2 text-xs"
                          />
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            aria-label={`Save name for ${mod.defaultLabel}`}
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => void commitLabelEdit(mod.key)}
                            className="size-7 shrink-0 cursor-pointer text-muted-foreground hover:text-foreground"
                          >
                            <Check className="size-3.5" />
                          </Button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-sm font-medium text-foreground">
                            {label}
                          </span>
                          {isCustom && (
                            <span className="shrink-0 rounded border border-amber-500/35 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium leading-none text-amber-700 dark:text-amber-300">
                              Custom
                            </span>
                          )}
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            disabled={isSaving}
                            aria-label={`Rename ${label}`}
                            onClick={() => startEditingLabel(mod.key, label)}
                            className="size-6 shrink-0 cursor-pointer text-muted-foreground/70 hover:text-foreground"
                          >
                            <Pencil className="size-3" />
                          </Button>
                        </div>
                      )}
                      <p className="truncate text-xs text-muted-foreground">
                        {mod.description}
                      </p>
                    </div>
                    <Switch
                      checked={enabled}
                      aria-label={`Toggle ${label}`}
                      onCheckedChange={(checked) => {
                        const next = checked
                          ? Array.from(
                              new Set<SalesOpsTabKey>([
                                ...editionData.visibleTabs,
                                mod.key,
                              ]),
                            )
                          : editionData.visibleTabs.filter((k) => k !== mod.key);
                        void onUpdateEnabledModules(next)
                          .then(() => toast.success("Visible tabs updated"))
                          .catch((err) =>
                            toast.error(
                              getErrorMessage(err, "Could not update visible tabs"),
                            ),
                          );
                      }}
                      className="shrink-0 cursor-pointer"
                    />
                  </div>
                );
              },
            )}
          </div>
        </SettingsSectionCard>
      )}
    </div>
  );
}
