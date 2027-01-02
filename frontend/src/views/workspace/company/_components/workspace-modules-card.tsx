import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import {
  Briefcase,
  ChevronRight,
  Coffee,
  IdCard,
  Layers,
  Lock,
  Megaphone,
  Palette,
  Receipt,
  Scale,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import {
  countEnabledTabs,
  DEFAULT_ENABLED_MODULES,
  isConfigurableModuleKey,
  isPresetActive,
  isTabEnabled,
  normalizeEnabledTabs,
  SHOW_LOUNGE_MODULE,
  WORKSPACE_MODULE_CATALOG,
  WORKSPACE_MODULE_PRESET_KEYS,
  WORKSPACE_MODULE_PRESETS,
  type ConfigurableModuleKey,
  type WorkspaceEnabledModules,
  type WorkspaceEnabledTabs,
  type WorkspaceModulePresetKey,
} from "@/convex/lib/workspace_settings.ts";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible.tsx";
import { Label } from "@/components/ui/label.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { Switch } from "@/components/ui/switch.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";

type ModuleKey = keyof WorkspaceEnabledModules;

type LiveModuleSpec = {
  key: ModuleKey;
  title: string;
  description: string;
  icon: LucideIcon;
  iconBoxClass: string;
};

type ComingSoonModuleSpec = {
  key: string;
  title: string;
  description: string;
  icon: LucideIcon;
  iconBoxClass: string;
};

const LIVE_MODULES: LiveModuleSpec[] = [
  {
    key: "marketing",
    title: "Marketing",
    description:
      "Strategy Room, briefs, campaigns, lead forms, WhatsApp links, chatbot, and broadcasts.",
    icon: Megaphone,
    iconBoxClass:
      "bg-rose-500/10 text-rose-600 ring-rose-500/20 dark:bg-rose-500/15 dark:text-rose-400",
  },
  {
    key: "creativeSocial",
    title: "Creative & Social Media",
    description:
      "Landing page drafts, social post studio, and posting calendar.",
    icon: Palette,
    iconBoxClass:
      "bg-fuchsia-500/10 text-fuchsia-600 ring-fuchsia-500/20 dark:bg-fuchsia-500/15 dark:text-fuchsia-400",
  },
  {
    key: "salesOps",
    title: "Sales & Operations",
    description:
      "Unified inbox, pipeline, contacts, bookings, automations, approvals, and catalog.",
    icon: Briefcase,
    iconBoxClass:
      "bg-emerald-500/10 text-emerald-600 ring-emerald-500/20 dark:bg-emerald-500/15 dark:text-emerald-400",
  },
  {
    key: "backOffice",
    title: "Back Office",
    description:
      "Orders & invoices bridge, documents ledger, and 1-click accounting connectors.",
    icon: Receipt,
    iconBoxClass:
      "bg-sky-500/10 text-sky-600 ring-sky-500/20 dark:bg-sky-500/15 dark:text-sky-400",
  },
  {
    key: "lounge",
    title: "The Lounge",
    description:
      "Casual team hangout with Jaxx the Barista, icebreakers, and YouTube Lo-fi music.",
    icon: Coffee,
    iconBoxClass:
      "bg-orange-500/10 text-orange-600 ring-orange-500/20 dark:bg-orange-500/15 dark:text-orange-400",
  },
];

const COMING_SOON_MODULES: ComingSoonModuleSpec[] = [
  {
    key: "hris",
    title: "HRIS",
    description:
      "Employee directory, leave & attendance, onboarding checklists, and payroll prep.",
    icon: IdCard,
    iconBoxClass:
      "bg-violet-500/10 text-violet-600 ring-violet-500/20 dark:bg-violet-500/15 dark:text-violet-400",
  },
  {
    key: "legal",
    title: "Legal",
    description:
      "Contract vault, NDA templates, compliance deadlines, and legal review workflows.",
    icon: Scale,
    iconBoxClass:
      "bg-amber-500/10 text-amber-600 ring-amber-500/20 dark:bg-amber-500/15 dark:text-amber-400",
  },
];

export default function WorkspaceModulesCard({
  workspaceId,
}: {
  workspaceId: Id<"workspaces">;
}) {
  const defaults = useQuery(api.workspaces.getDefaults, { workspaceId });
  const membership = useQuery(api.members.getMyMembership, { workspaceId });
  const setModuleEnabled = useMutation(api.workspaces.setModuleEnabled);
  const setTabEnabled = useMutation(api.workspaces.setTabEnabled);
  const applyModulePreset = useMutation(api.workspaces.applyModulePreset);

  const [optimisticModules, setOptimisticModules] =
    useState<WorkspaceEnabledModules | null>(null);
  const [optimisticTabs, setOptimisticTabs] =
    useState<WorkspaceEnabledTabs | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [expandedModules, setExpandedModules] = useState<Record<string, boolean>>({});

  const isAdmin =
    membership?.role === "owner" || membership?.role === "admin";
  const showReadOnlyNotice = membership !== undefined && !isAdmin;

  const modules: WorkspaceEnabledModules =
    optimisticModules ??
    defaults?.enabledModules ?? {
      ...DEFAULT_ENABLED_MODULES,
    };
  const enabledTabs: WorkspaceEnabledTabs =
    optimisticTabs ?? normalizeEnabledTabs(defaults?.enabledTabs);

  const handleToggleModule = async (mod: LiveModuleSpec, checked: boolean) => {
    if (!isAdmin || busyKey !== null) return;
    const next: WorkspaceEnabledModules = {
      ...modules,
      [mod.key]: checked,
    };
    setOptimisticModules(next);
    setBusyKey(`mod:${mod.key}`);
    try {
      await setModuleEnabled({ workspaceId, enabledModules: next });
      toast.success(
        checked
          ? `${mod.title} is now shown in the sidebar`
          : `${mod.title} is now hidden from the sidebar`,
      );
    } catch (error) {
      toast.error(
        getErrorMessage(error, `Could not update ${mod.title} visibility`),
      );
    } finally {
      setOptimisticModules(null);
      setBusyKey(null);
    }
  };

  const handleToggleTab = async (
    moduleKey: ConfigurableModuleKey,
    tabKey: string,
    tabLabel: string,
    checked: boolean,
  ) => {
    if (!isAdmin || busyKey !== null) return;
    const nextTabs: WorkspaceEnabledTabs = {
      marketing: { ...enabledTabs.marketing },
      creativeSocial: { ...enabledTabs.creativeSocial },
      salesOps: { ...enabledTabs.salesOps },
    };
    (nextTabs[moduleKey] as Record<string, boolean>)[tabKey] = checked;

    const { enabled: remainingOn } = countEnabledTabs(nextTabs, moduleKey);
    const nextModules: WorkspaceEnabledModules = { ...modules };
    if (remainingOn === 0) nextModules[moduleKey] = false;
    else if (checked && !nextModules[moduleKey]) nextModules[moduleKey] = true;

    setOptimisticTabs(nextTabs);
    setOptimisticModules(nextModules);
    setBusyKey(`tab:${moduleKey}:${tabKey}`);
    try {
      await setTabEnabled({ workspaceId, moduleKey, tabKey, enabled: checked });
      toast.success(
        checked
          ? `${tabLabel} is now shown`
          : remainingOn === 0
            ? `${tabLabel} hidden — entire section switched off`
            : `${tabLabel} is now hidden`,
      );
    } catch (error) {
      toast.error(getErrorMessage(error, `Could not update ${tabLabel}`));
    } finally {
      setOptimisticTabs(null);
      setOptimisticModules(null);
      setBusyKey(null);
    }
  };

  const handleApplyPreset = async (presetKey: WorkspaceModulePresetKey) => {
    if (!isAdmin || busyKey !== null) return;
    const preset = WORKSPACE_MODULE_PRESETS[presetKey];
    setOptimisticModules({ ...preset.enabledModules });
    setOptimisticTabs(normalizeEnabledTabs(preset.enabledTabs));
    setBusyKey(`preset:${presetKey}`);
    try {
      await applyModulePreset({ workspaceId, preset: presetKey });
      toast.success(`Applied "${preset.label}" layout`);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not apply preset"));
    } finally {
      setOptimisticModules(null);
      setOptimisticTabs(null);
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-4 rounded-xl border bg-card p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Layers className="size-4 text-primary" />
              <h2 className="text-base font-semibold">Workspace Modules</h2>
            </div>
            <p className="text-xs text-muted-foreground">
              Choose which sections and individual tabs appear across the sidebar,
              tab bars, and search menu. Hiding a module or tab never deletes data
              — switch it back on anytime.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {showReadOnlyNotice ? (
              <Badge
                variant="outline"
                className="gap-1 border-muted-foreground/30 text-muted-foreground"
              >
                <Lock className="size-3" />
                Only Owners and Admins can change modules
              </Badge>
            ) : (
              defaults !== undefined && (
                <div className="flex items-center gap-1.5" role="group" aria-label="Quick layout presets">
                  {WORKSPACE_MODULE_PRESET_KEYS.map((key) => {
                    const preset = WORKSPACE_MODULE_PRESETS[key];
                    const active = isPresetActive(modules, enabledTabs, key);
                    return (
                      <Button
                        key={key}
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={busyKey !== null}
                        title={preset.description}
                        onClick={() => void handleApplyPreset(key)}
                        className={cn(
                          "h-8 cursor-pointer rounded-lg px-3 text-xs transition-colors",
                          active
                            ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground shadow-[inset_2.5px_0_0_var(--primary)]"
                            : "border border-border/70 text-muted-foreground hover:bg-foreground/5 hover:text-foreground",
                        )}
                      >
                        {preset.label}
                      </Button>
                    );
                  })}
                </div>
              )
            )}
          </div>
        </div>

        {defaults === undefined ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Skeleton className="h-44 w-full rounded-xl" />
            <Skeleton className="h-44 w-full rounded-xl" />
            <Skeleton className="h-44 w-full rounded-xl" />
            <Skeleton className="h-44 w-full rounded-xl" />
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {LIVE_MODULES.filter((mod) => mod.key !== "lounge" || SHOW_LOUNGE_MODULE).map((mod) => {
              const Icon = mod.icon;
              const enabled = modules[mod.key];
              const configurableKey: ConfigurableModuleKey | null =
                isConfigurableModuleKey(mod.key) ? mod.key : null;
              const tabCounts = configurableKey
                ? countEnabledTabs(enabledTabs, configurableKey)
                : null;
              const switchId = `module-switch-${mod.key}`;
              const isOpen = Boolean(expandedModules[mod.key]);
              const isBusy = busyKey !== null;

              return (
                <div
                  key={mod.key}
                  className={cn(
                    "flex flex-col justify-between gap-4 rounded-xl border p-4 transition-colors",
                    enabled
                      ? "border-border bg-background/60"
                      : "border-border/60 bg-muted/30",
                  )}
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div
                        className={cn(
                          "flex size-10 shrink-0 items-center justify-center rounded-lg ring-1",
                          mod.iconBoxClass,
                        )}
                      >
                        <Icon className="size-5" />
                      </div>
                      <Badge
                        variant="outline"
                        className={cn(
                          "text-[11px]",
                          enabled
                            ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                            : "border-border bg-muted text-muted-foreground",
                        )}
                      >
                        {enabled ? "Shown in sidebar" : "Hidden"}
                      </Badge>
                    </div>

                    <div className="space-y-1">
                      <h3 className="text-sm font-semibold leading-tight">
                        {mod.title}
                      </h3>
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        {mod.description}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-3 border-t pt-3">
                    <div className="flex items-center justify-between">
                      <Label
                        htmlFor={switchId}
                        className={cn(
                          "text-xs font-medium",
                          isAdmin && !isBusy
                            ? "cursor-pointer"
                            : "cursor-not-allowed text-muted-foreground",
                        )}
                      >
                        {enabled ? "On" : "Off"}
                      </Label>
                      <Switch
                        id={switchId}
                        checked={enabled}
                        disabled={!isAdmin || isBusy}
                        onCheckedChange={(checked) =>
                          void handleToggleModule(mod, checked)
                        }
                        aria-label={`Toggle ${mod.title} module`}
                        className={cn(
                          isAdmin && !isBusy
                            ? "cursor-pointer"
                            : "cursor-not-allowed",
                        )}
                      />
                    </div>

                    {configurableKey && tabCounts && (
                      <Collapsible
                        open={isOpen}
                        onOpenChange={(open) =>
                          setExpandedModules((prev) => ({
                            ...prev,
                            [mod.key]: open,
                          }))
                        }
                      >
                        <CollapsibleTrigger asChild>
                          <button
                            type="button"
                            className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground"
                          >
                            <span className="flex items-center gap-1.5 font-medium">
                              <ChevronRight
                                className={cn(
                                  "size-3.5 transition-transform",
                                  isOpen && "rotate-90",
                                )}
                              />
                              <span>Customize tabs</span>
                            </span>
                            <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                              {tabCounts.enabled} of {tabCounts.total} on
                            </span>
                          </button>
                        </CollapsibleTrigger>

                        <CollapsibleContent className="mt-2 space-y-1 border-t border-border/60 pt-2">
                          {WORKSPACE_MODULE_CATALOG[configurableKey].map((tab) => {
                            const tabOn = isTabEnabled(
                              enabledTabs,
                              configurableKey,
                              tab.key,
                            );
                            const tabSwitchId = `tab-switch-${configurableKey}-${tab.key}`;
                            return (
                              <div
                                key={tab.key}
                                className="flex items-center justify-between gap-3 rounded-lg px-2 py-1.5 hover:bg-foreground/5"
                              >
                                <div className="min-w-0 flex-1">
                                  <Label
                                    htmlFor={tabSwitchId}
                                    className={cn(
                                      "block truncate text-xs font-medium leading-tight",
                                      tabOn && enabled
                                        ? "text-foreground"
                                        : "text-muted-foreground",
                                      isAdmin && !isBusy
                                        ? "cursor-pointer"
                                        : "cursor-not-allowed",
                                    )}
                                  >
                                    {tab.label}
                                  </Label>
                                  <p className="truncate text-[11px] text-muted-foreground">
                                    {tab.hint}
                                  </p>
                                </div>
                                <Switch
                                  id={tabSwitchId}
                                  checked={tabOn}
                                  disabled={!isAdmin || isBusy}
                                  onCheckedChange={(checked) =>
                                    void handleToggleTab(
                                      configurableKey,
                                      tab.key,
                                      tab.label,
                                      checked,
                                    )
                                  }
                                  aria-label={`Toggle ${mod.title} ${tab.label} tab`}
                                  className={cn(
                                    isAdmin && !isBusy
                                      ? "cursor-pointer"
                                      : "cursor-not-allowed",
                                  )}
                                />
                              </div>
                            );
                          })}
                        </CollapsibleContent>
                      </Collapsible>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="space-y-4 rounded-xl border border-dashed bg-card/60 p-6">
        <div className="space-y-1">
          <h3 className="text-sm font-semibold">Future Modules (Coming Soon)</h3>
          <p className="text-xs text-muted-foreground">
            Upcoming Flowkestra workspace suites on the roadmap. These will unlock
            automatically as they roll out.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {COMING_SOON_MODULES.map((mod) => {
            const Icon = mod.icon;
            return (
              <div
                key={mod.key}
                className="flex flex-col justify-between gap-4 rounded-xl border border-border/70 bg-muted/20 p-4 opacity-85"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div
                      className={cn(
                        "flex size-10 shrink-0 items-center justify-center rounded-lg ring-1",
                        mod.iconBoxClass,
                      )}
                    >
                      <Icon className="size-5" />
                    </div>
                    <Badge
                      variant="secondary"
                      className="text-[11px] text-muted-foreground"
                    >
                      Coming Soon
                    </Badge>
                  </div>

                  <div className="space-y-1">
                    <h4 className="text-sm font-semibold leading-tight">
                      {mod.title}
                    </h4>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {mod.description}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-border/60 pt-3">
                  <span className="text-xs font-medium text-muted-foreground">
                    Off
                  </span>
                  <Switch
                    checked={false}
                    disabled
                    aria-label={`${mod.title} coming soon`}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
