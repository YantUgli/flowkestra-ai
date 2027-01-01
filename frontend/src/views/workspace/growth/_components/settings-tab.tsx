import { useCallback, useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { useSearchParams } from "react-router-dom";
import { Check, Save } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { Button } from "@/components/ui/button.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";
import { CALM_INK_BTN_CLASS } from "./crm-shared-ui.tsx";
import { CalmToolbarHeader } from "./crm-toolbar-controls.tsx";
import GeneralModulesSection from "./settings/general-modules-section.tsx";
import HandoffRulesSection from "./settings/handoff-rules-section.tsx";
import PipelineTagsSection from "./settings/pipeline-tags-section.tsx";
import {
  type EditableStage,
  SETTINGS_SECTIONS,
  type SettingsSectionKey,
  slugifyStageId,
  STAGE_COLORS,
} from "./settings/settings-helpers.ts";

export default function SettingsTab({
  workspaceId,
}: {
  workspaceId: Id<"workspaces">;
}) {
  const pipelines = useQuery(api.crm.listPipelines, { workspaceId });
  const workspace = useQuery(api.workspaces.get, { workspaceId });
  const updateWorkspaceProfile = useMutation(api.workspaces.updateProfile);
  const settings = useQuery(api.crm.getSettings, { workspaceId });
  const workspaceTagsData = useQuery(api.crm.listWorkspaceTags, { workspaceId });
  const channelsData = useQuery(api.channels.listWorkspaceChannels, { workspaceId });

  const upsertPipeline = useMutation(api.crm.upsertPipeline);
  const updateSettings = useMutation(api.crm.updateSettings);
  const upsertWorkspaceTag = useMutation(api.crm.upsertWorkspaceTag);
  const deleteWorkspaceTag = useMutation(api.crm.deleteWorkspaceTag);
  const saveContactFieldDefinitions = useMutation(
    api.crm.saveContactFieldDefinitions,
  );
  const runSlaReassignment = useMutation(api.crm.runSlaReassignment);

  const [searchParams] = useSearchParams();
  const urlSectionParam = searchParams.get("section");
  const urlSlotId = searchParams.get("slotId");
  const requestedSectionKey: SettingsSectionKey | null =
    urlSectionParam === "rules" || urlSlotId === "quiet_capture"
      ? "rules"
      : urlSectionParam === "pipeline"
        ? "pipeline"
        : urlSectionParam === "general"
          ? "general"
          : null;
  const urlNavKey = `${urlSectionParam ?? ""}:${urlSlotId ?? ""}`;

  const [activeSection, setActiveSection] = useState<SettingsSectionKey>(
    () => requestedSectionKey ?? "general",
  );
  const [syncedUrlNavKey, setSyncedUrlNavKey] = useState(urlNavKey);

  if (urlNavKey !== syncedUrlNavKey) {
    setSyncedUrlNavKey(urlNavKey);
    if (requestedSectionKey) {
      setActiveSection(requestedSectionKey);
    }
  }

  const defaultPipeline = useMemo(
    () => pipelines?.find((p) => p.isDefault) ?? pipelines?.[0] ?? null,
    [pipelines],
  );

  const primaryChannel = useMemo(() => {
    const channels = channelsData?.channels ?? [];
    return (
      channels.find((c) => c.scope === "workspace") ?? channels[0] ?? null
    );
  }, [channelsData]);

  const agentNameById = useMemo(
    () => new Map((channelsData?.agents ?? []).map((a) => [a._id, a.name])),
    [channelsData?.agents],
  );

  // Real Sales & Operations rules draft state
  const [keywords, setKeywords] = useState<string[]>([]);
  const [newKeyword, setNewKeyword] = useState("");
  const [campaignCaptureEnabled, setCampaignCaptureEnabled] = useState(true);
  const [campaignKeywords, setCampaignKeywords] = useState<string[]>([]);
  const [newCampaignKeyword, setNewCampaignKeyword] = useState("");
  const [restrictSalesToAssigned, setRestrictSalesToAssigned] = useState(false);
  const [slaReassignMinutes, setSlaReassignMinutes] = useState("0");
  const [runningSla, setRunningSla] = useState(false);
  const [settingsSyncedKey, setSettingsSyncedKey] = useState("");
  const [savingSettings, setSavingSettings] = useState(false);

  // Pipeline Stages draft state
  const [editingPipelineId, setEditingPipelineId] =
    useState<Id<"crmPipelines"> | null>(null);
  const [stages, setStages] = useState<EditableStage[]>([]);
  const [stagesSyncedKey, setStagesSyncedKey] = useState("");
  const [newStageName, setNewStageName] = useState("");
  const [newStageColor, setNewStageColor] = useState<string>(STAGE_COLORS[0]);
  const [savingStages, setSavingStages] = useState(false);

  const hydrateFromSettings = useCallback(
    (s: NonNullable<typeof settings>) => {
      setKeywords(s.escalationKeywords);
      setNewKeyword("");
      setCampaignCaptureEnabled(s.campaignCaptureEnabled ?? true);
      setCampaignKeywords(s.campaignTriggerKeywords ?? []);
      setNewCampaignKeyword("");
      setRestrictSalesToAssigned(Boolean(s.restrictSalesToAssigned));
      setSlaReassignMinutes(String(s.slaReassignMinutes ?? 0));
    },
    [],
  );

  if (settings) {
    const key = [
      settings.updatedAt,
      settings.escalationKeywords.join(","),
      settings.campaignCaptureEnabled ?? true,
      (settings.campaignTriggerKeywords ?? []).join(","),
      settings.restrictSalesToAssigned,
      settings.slaReassignMinutes,
    ].join(":");
    if (key !== settingsSyncedKey) {
      setSettingsSyncedKey(key);
      hydrateFromSettings(settings);
    }
  }

  const editedPipeline = useMemo(() => {
    if (!pipelines || pipelines.length === 0) return null;
    if (editingPipelineId) {
      return (
        pipelines.find((p) => p._id === editingPipelineId) ?? defaultPipeline
      );
    }
    return defaultPipeline;
  }, [pipelines, editingPipelineId, defaultPipeline]);

  const sortedServerStages = useMemo(
    () =>
      editedPipeline
        ? editedPipeline.stages
            .slice()
            .sort((a, b) => a.order - b.order)
            .map((s, idx) => ({ ...s, order: idx }))
        : [],
    [editedPipeline],
  );

  if (editedPipeline) {
    const key = `${editedPipeline._id}:${editedPipeline.updatedAt}`;
    if (key !== stagesSyncedKey) {
      setStagesSyncedKey(key);
      setStages(sortedServerStages);
    }
  }

  const stagesDirty = useMemo(() => {
    if (stages.length !== sortedServerStages.length) return true;
    return stages.some((s, i) => {
      const orig = sortedServerStages[i];
      return (
        !orig ||
        s.id !== orig.id ||
        s.name !== orig.name ||
        s.color !== orig.color
      );
    });
  }, [stages, sortedServerStages]);

  const rulesDirty = useMemo(() => {
    if (!settings) return false;
    const keywordsChanged =
      keywords.length !== settings.escalationKeywords.length ||
      keywords.some((kw, i) => kw !== settings.escalationKeywords[i]);
    const serverCampaignKw = settings.campaignTriggerKeywords ?? [];
    const campaignKwChanged =
      campaignKeywords.length !== serverCampaignKw.length ||
      campaignKeywords.some((kw, i) => kw !== serverCampaignKw[i]);
    return (
      keywordsChanged ||
      campaignCaptureEnabled !== (settings.campaignCaptureEnabled ?? true) ||
      campaignKwChanged ||
      restrictSalesToAssigned !== Boolean(settings.restrictSalesToAssigned) ||
      slaReassignMinutes !== String(settings.slaReassignMinutes ?? 0)
    );
  }, [
    settings,
    keywords,
    campaignCaptureEnabled,
    campaignKeywords,
    restrictSalesToAssigned,
    slaReassignMinutes,
  ]);

  const dirtySections = useMemo(() => {
    const dirty = new Set<SettingsSectionKey>();
    if (stagesDirty) dirty.add("pipeline");
    if (rulesDirty) dirty.add("rules");
    return dirty;
  }, [stagesDirty, rulesDirty]);

  const handleDefaultPipelineChange = async (pipelineId: string) => {
    const target = pipelines?.find((p) => p._id === pipelineId);
    if (!target) return;
    try {
      await upsertPipeline({
        workspaceId,
        pipelineId: target._id,
        name: target.name,
        stages: target.stages,
        isDefault: true,
      });
      toast.success(`"${target.name}" is now the default pipeline`);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not update default pipeline"));
    }
  };

  const handleAddKeyword = () => {
    const cleaned = newKeyword.trim().toLowerCase();
    if (!cleaned) return;
    if (!keywords.includes(cleaned)) {
      setKeywords((prev) => [...prev, cleaned]);
    }
    setNewKeyword("");
  };

  const handleAddCampaignKeyword = () => {
    const cleaned = newCampaignKeyword.trim().toLowerCase();
    if (!cleaned) return;
    if (!campaignKeywords.includes(cleaned)) {
      setCampaignKeywords((prev) => [...prev, cleaned]);
    }
    setNewCampaignKeyword("");
  };

  const handleSaveSettings = async () => {
    setSavingSettings(true);
    try {
      await updateSettings({
        workspaceId,
        escalationKeywords: keywords,
        campaignCaptureEnabled,
        campaignTriggerKeywords: campaignKeywords,
        restrictSalesToAssigned,
        slaReassignMinutes: Math.min(
          1440,
          Math.max(0, Math.round(Number(slaReassignMinutes) || 0)),
        ),
      });
      toast.success("Sales & Operations settings saved");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not save settings"));
    } finally {
      setSavingSettings(false);
    }
  };

  const handleAddStage = () => {
    const name = newStageName.trim();
    if (!name) return;
    const existingIds = new Set(stages.map((s) => s.id));
    const id = slugifyStageId(name, existingIds);
    setStages((prev) => [
      ...prev,
      { id, name, color: newStageColor, order: prev.length },
    ]);
    setNewStageName("");
  };

  const handleMoveStageOrder = (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= stages.length) return;
    setStages((prev) => {
      const copy = prev.slice();
      const [item] = copy.splice(index, 1);
      copy.splice(nextIdx, 0, item);
      return copy.map((s, idx) => ({ ...s, order: idx }));
    });
  };

  const handleRemoveStage = (id: string) => {
    if (stages.length <= 1) {
      toast.error("A pipeline must have at least one stage");
      return;
    }
    setStages((prev) =>
      prev
        .filter((s) => s.id !== id)
        .map((s, idx) => ({ ...s, order: idx })),
    );
  };

  const handleSaveStages = async () => {
    if (!editedPipeline) return;
    setSavingStages(true);
    try {
      await upsertPipeline({
        workspaceId,
        pipelineId: editedPipeline._id,
        name: editedPipeline.name,
        stages: stages.map((s, idx) => ({
          id: s.id,
          name: s.name.trim() || "Stage",
          color: s.color,
          order: idx,
        })),
        isDefault: editedPipeline.isDefault,
      });
      toast.success("Pipeline stages saved");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not save pipeline stages"));
    } finally {
      setSavingStages(false);
    }
  };

  if (pipelines === undefined || settings === undefined) {
    return (
      <div className="flex h-full items-center justify-center">
        <Spinner className="size-6" />
      </div>
    );
  }

  return (
    <div className="flex min-h-full flex-col">
      <CalmToolbarHeader
        className="sticky top-0 z-10 flex-wrap"
        left={
          <nav
            aria-label="Sales and Operations Settings sections"
            className="flex flex-wrap items-center gap-1"
          >
            {SETTINGS_SECTIONS.map((sec) => {
              const active = activeSection === sec.key;
              const hasChanges = dirtySections.has(sec.key);
              return (
                <button
                  key={sec.key}
                  type="button"
                  onClick={() => setActiveSection(sec.key)}
                  className={cn(
                    "inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors",
                    active
                      ? "bg-muted text-foreground shadow-xs ring-1 ring-inset ring-border/80"
                      : "text-muted-foreground hover:bg-muted/50 hover:text-foreground",
                  )}
                >
                  <span>{sec.label}</span>
                  {hasChanges && (
                    <span
                      className="size-1.5 rounded-full bg-amber-500"
                      title="Unsaved changes"
                    />
                  )}
                </button>
              );
            })}
          </nav>
        }
        right={
          rulesDirty ? (
            <div className="flex items-center gap-1.5">
              <span className="hidden items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400 xl:inline-flex">
                <span className="size-1.5 rounded-full bg-amber-500" />
                <span>Unsaved changes</span>
              </span>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={savingSettings}
                onClick={() => hydrateFromSettings(settings)}
                className="h-8 cursor-pointer text-xs text-muted-foreground"
              >
                Discard
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={savingSettings}
                onClick={() => void handleSaveSettings()}
                className={`h-8 text-xs ${CALM_INK_BTN_CLASS}`}
              >
                <Save className="size-3.5" />
                <span>{savingSettings ? "Saving..." : "Save Changes"}</span>
              </Button>
            </div>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <Check className="size-3.5 text-emerald-500" />
              <span>All changes saved</span>
            </span>
          )
        }
      />

      <div className="mx-auto w-full max-w-4xl px-6 py-6">
        {activeSection === "general" && (
          <GeneralModulesSection
            workspaceId={workspaceId}
            workspace={workspace}
            defaultCurrency={settings.defaultCurrency}
            primaryChannel={primaryChannel}
            agentNameById={agentNameById}
            onUpdateEnabledModules={(enabledModules) =>
              updateWorkspaceProfile({ workspaceId, enabledModules })
            }
            onUpdateTabLabels={(tabLabels) =>
              updateWorkspaceProfile({ workspaceId, tabLabels })
            }
            onApplyTabPreset={({ enabledModules, tabLabels }) =>
              updateWorkspaceProfile({ workspaceId, enabledModules, tabLabels })
            }
          />
        )}

        {activeSection === "pipeline" && (
          <PipelineTagsSection
            pipelines={pipelines}
            defaultPipelineId={defaultPipeline?._id ?? ""}
            editedPipeline={editedPipeline}
            stages={stages}
            stagesDirty={stagesDirty}
            savingStages={savingStages}
            newStageName={newStageName}
            newStageColor={newStageColor}
            onSelectDefaultPipeline={handleDefaultPipelineChange}
            onSelectEditingPipeline={setEditingPipelineId}
            onChangeStageName={(id, name) =>
              setStages((prev) =>
                prev.map((s) => (s.id === id ? { ...s, name } : s)),
              )
            }
            onChangeStageColor={(id, color) =>
              setStages((prev) =>
                prev.map((s) => (s.id === id ? { ...s, color } : s)),
              )
            }
            onMoveStageOrder={handleMoveStageOrder}
            onRemoveStage={handleRemoveStage}
            onChangeNewStageName={setNewStageName}
            onChangeNewStageColor={setNewStageColor}
            onAddStage={handleAddStage}
            onResetStages={() => setStages(sortedServerStages)}
            onSaveStages={handleSaveStages}
            onApplyStagePreset={(presetStages) =>
              setStages(presetStages.map((s, idx) => ({ ...s, order: idx })))
            }
            tags={workspaceTagsData?.tags ?? []}
            onUpsertTag={(args) =>
              upsertWorkspaceTag({ workspaceId, ...args })
            }
            onDeleteTag={(name) =>
              deleteWorkspaceTag({
                workspaceId,
                name,
                removeFromContacts: true,
              })
            }
            customFields={settings.contactFieldDefinitions ?? []}
            onSaveCustomFields={(definitions) =>
              saveContactFieldDefinitions({ workspaceId, definitions })
            }
          />
        )}

        {activeSection === "rules" && (
          <HandoffRulesSection
            keywords={keywords}
            newKeyword={newKeyword}
            onChangeNewKeyword={setNewKeyword}
            onAddKeyword={handleAddKeyword}
            onRemoveKeyword={(kw) =>
              setKeywords((prev) => prev.filter((item) => item !== kw))
            }
            campaignCaptureEnabled={campaignCaptureEnabled}
            campaignKeywords={campaignKeywords}
            newCampaignKeyword={newCampaignKeyword}
            onChangeCampaignCaptureEnabled={setCampaignCaptureEnabled}
            onChangeNewCampaignKeyword={setNewCampaignKeyword}
            onAddCampaignKeyword={handleAddCampaignKeyword}
            onRemoveCampaignKeyword={(kw) =>
              setCampaignKeywords((prev) => prev.filter((item) => item !== kw))
            }
            restrictSalesToAssigned={restrictSalesToAssigned}
            slaReassignMinutes={slaReassignMinutes}
            runningSla={runningSla}
            onChangeRestrictSales={setRestrictSalesToAssigned}
            onChangeSlaMinutes={setSlaReassignMinutes}
            onRunSlaCheck={async () => {
              setRunningSla(true);
              try {
                const res = await runSlaReassignment({ workspaceId });
                toast.success(
                  res.reassigned > 0
                    ? `Reassigned ${res.reassigned} overdue lead(s) to the next rep.`
                    : "All New Leads are within SLA.",
                );
              } catch (error) {
                toast.error(getErrorMessage(error, "Could not run SLA check"));
              } finally {
                setRunningSla(false);
              }
            }}
          />
        )}
      </div>
    </div>
  );
}
