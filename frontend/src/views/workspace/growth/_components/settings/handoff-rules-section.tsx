import { Filter, Plus, RefreshCw, ShieldAlert, ShieldCheck, X } from "lucide-react";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Switch } from "@/components/ui/switch.tsx";
import { SettingsRow, SettingsSectionCard } from "./settings-primitives.tsx";

export default function HandoffRulesSection({
  keywords,
  newKeyword,
  onChangeNewKeyword,
  onAddKeyword,
  onRemoveKeyword,
  campaignCaptureEnabled,
  campaignKeywords,
  newCampaignKeyword,
  onChangeCampaignCaptureEnabled,
  onChangeNewCampaignKeyword,
  onAddCampaignKeyword,
  onRemoveCampaignKeyword,
  restrictSalesToAssigned,
  slaReassignMinutes,
  runningSla,
  onChangeRestrictSales,
  onChangeSlaMinutes,
  onRunSlaCheck,
}: {
  keywords: string[];
  newKeyword: string;
  onChangeNewKeyword: (value: string) => void;
  onAddKeyword: () => void;
  onRemoveKeyword: (keyword: string) => void;
  campaignCaptureEnabled: boolean;
  campaignKeywords: string[];
  newCampaignKeyword: string;
  onChangeCampaignCaptureEnabled: (v: boolean) => void;
  onChangeNewCampaignKeyword: (value: string) => void;
  onAddCampaignKeyword: () => void;
  onRemoveCampaignKeyword: (keyword: string) => void;
  restrictSalesToAssigned: boolean;
  slaReassignMinutes: string;
  runningSla: boolean;
  onChangeRestrictSales: (v: boolean) => void;
  onChangeSlaMinutes: (v: string) => void;
  onRunSlaCheck: () => Promise<void>;
}) {
  return (
    <div className="space-y-5">
      <SettingsSectionCard
        title="Human Handoff & Escalation Keywords"
        description={
          <>
            When an inbound message contains any of these keywords, AI pauses
            auto-reply and flags the thread as <strong>Needs Human</strong>.
          </>
        }
        icon={<ShieldAlert className="size-4 text-amber-500" />}
        bodyClassName="space-y-4 px-5 py-4"
      >
        <div className="flex flex-wrap gap-1.5">
          {keywords.length === 0 ? (
            <span className="text-xs text-muted-foreground">
              No escalation keywords configured yet.
            </span>
          ) : (
            keywords.map((kw) => (
              <Badge
                key={kw}
                variant="secondary"
                className="gap-1.5 border border-border/60 bg-muted/50 px-2.5 py-1 text-xs font-normal text-foreground"
              >
                <span>{kw}</span>
                <button
                  type="button"
                  onClick={() => onRemoveKeyword(kw)}
                  aria-label={`Remove keyword ${kw}`}
                  className="cursor-pointer rounded-full p-0.5 text-muted-foreground hover:bg-foreground/10 hover:text-foreground"
                >
                  <X className="size-3" />
                </button>
              </Badge>
            ))
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-3.5">
          <Input
            value={newKeyword}
            onChange={(e) => onChangeNewKeyword(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                onAddKeyword();
              }
            }}
            placeholder="Add keyword (e.g. refund, manager, urgent)..."
            className="h-8 max-w-sm text-xs"
          />
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onAddKeyword}
            disabled={!newKeyword.trim()}
            className="h-8 cursor-pointer gap-1 text-xs"
          >
            <Plus className="size-3.5" />
            <span>Add</span>
          </Button>
        </div>
      </SettingsSectionCard>

      <SettingsSectionCard
        title="Quiet Campaign Capture (Anti-Clutter Gate)"
        description="Keep short promo replies like YES, INFO, PRICE, or Interested out of your main Inbox. Contacts 360° and Broadcast stats still capture every reply while GIA answers silently — and threads jump into Inbox as soon as a real conversation starts."
        icon={<Filter className="size-4 text-primary" />}
        bodyClassName="divide-y divide-border/60"
      >
        <SettingsRow
          title="Keep 1-word promo replies out of Inbox"
          description="Also automatically excludes promo-only replies from WhatsApp Chat Insights reports so summaries stay accurate."
        >
          <Switch
            checked={campaignCaptureEnabled}
            onCheckedChange={onChangeCampaignCaptureEnabled}
            className="cursor-pointer"
          />
        </SettingsRow>

        {campaignCaptureEnabled && (
          <div className="space-y-4 px-5 py-4">
            <div className="flex flex-wrap gap-1.5">
              {campaignKeywords.length === 0 ? (
                <span className="text-xs text-muted-foreground">
                  No promo trigger words configured yet.
                </span>
              ) : (
                campaignKeywords.map((kw) => (
                  <Badge
                    key={kw}
                    variant="secondary"
                    className="gap-1.5 border border-border/60 bg-muted/50 px-2.5 py-1 text-xs font-normal text-foreground"
                  >
                    <span>{kw}</span>
                    <button
                      type="button"
                      onClick={() => onRemoveCampaignKeyword(kw)}
                      aria-label={`Remove promo trigger ${kw}`}
                      className="cursor-pointer rounded-full p-0.5 text-muted-foreground hover:bg-foreground/10 hover:text-foreground"
                    >
                      <X className="size-3" />
                    </button>
                  </Badge>
                ))
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-3.5">
              <Input
                value={newCampaignKeyword}
                onChange={(e) => onChangeNewCampaignKeyword(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    onAddCampaignKeyword();
                  }
                }}
                placeholder="Add trigger word (e.g. demo, harga, katalog)..."
                className="h-8 max-w-sm text-xs"
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={onAddCampaignKeyword}
                disabled={!newCampaignKeyword.trim()}
                className="h-8 cursor-pointer gap-1 text-xs"
              >
                <Plus className="size-3.5" />
                <span>Add</span>
              </Button>
            </div>
          </div>
        )}
      </SettingsSectionCard>

      <SettingsSectionCard
        title="Sales Team Protection & Speed-to-Lead SLA"
        description="Prevent lead poaching between reps and automatically rotate unclaimed new leads."
        icon={<ShieldCheck className="size-4" />}
        bodyClassName="divide-y divide-border/60"
      >
        <SettingsRow
          title="Restrict sales reps to their own assigned leads"
          description="Members & viewers only see Contacts and Inbox threads assigned to them. Admins & Owners always see all leads."
        >
          <Switch
            checked={restrictSalesToAssigned}
            onCheckedChange={onChangeRestrictSales}
            className="cursor-pointer"
          />
        </SettingsRow>

        <SettingsRow
          title="Auto-reassign unclaimed New Leads (minutes)"
          description="Set to 0 to turn off automatic SLA rotation across reps."
        >
          <div className="flex flex-wrap items-center gap-2">
            <Input
              id="sla-reassign-mins"
              type="number"
              min={0}
              max={1440}
              value={slaReassignMinutes}
              onChange={(e) => onChangeSlaMinutes(e.target.value)}
              className="h-8 w-28 text-sm tabular-nums"
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={runningSla || Number(slaReassignMinutes) <= 0}
              onClick={() => void onRunSlaCheck()}
              className="h-8 cursor-pointer gap-1.5 text-xs"
            >
              <RefreshCw
                className={`size-3.5 ${runningSla ? "animate-spin" : ""}`}
              />
              <span>{runningSla ? "Checking..." : "Run SLA Check"}</span>
            </Button>
          </div>
        </SettingsRow>
      </SettingsSectionCard>
    </div>
  );
}
