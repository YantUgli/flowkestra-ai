import {
  ImagePlus,
  Plus,
  Route,
  Shuffle,
  SlidersHorizontal,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import { WhatsAppLogoSvg } from "@/components/rotator-widget-card.tsx";
import { StudioShareUrlBox } from "@/components/studio-ui.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { Switch } from "@/components/ui/switch.tsx";
import { cn } from "@/lib/utils.ts";
import type {
  ActiveOpDistributionItem,
  EditableOperator,
  RotatorFormState,
  WorkspaceMemberItem,
} from "./links-types.ts";

export function RotatorRoutingTab({
  formState,
  destinationPhonePreview,
  activeOpsDistribution,
  availableTeammates,
  uploadingOpIndex,
  directPublicUrl,
  isSaved,
  isDirty,
  onUpdateFormState,
  onAddOperator,
  onOperatorChange,
  onRemoveOperator,
  onOperatorAvatarUpload,
  onCopyRotatorLink,
}: {
  formState: RotatorFormState;
  destinationPhonePreview: string;
  activeOpsDistribution: ActiveOpDistributionItem[];
  availableTeammates: WorkspaceMemberItem[];
  uploadingOpIndex: number | null;
  directPublicUrl: string;
  isSaved: boolean;
  isDirty: boolean;
  onUpdateFormState: (
    updater: (prev: RotatorFormState) => RotatorFormState,
  ) => void;
  onAddOperator: (prefill?: Partial<EditableOperator>) => void;
  onOperatorChange: (index: number, patch: Partial<EditableOperator>) => void;
  onRemoveOperator: (index: number) => void;
  onOperatorAvatarUpload: (
    index: number,
    e: React.ChangeEvent<HTMLInputElement>,
  ) => Promise<void>;
  onCopyRotatorLink: () => void;
}) {
  return (
    <div className="mx-auto max-w-3xl min-w-0 space-y-5">
      {/* 2-Card Routing Mode Chooser */}
      <div className="@container space-y-3 rounded-xl border border-border/60 bg-card/50 p-5">
        <div>
          <h3 className="text-sm font-semibold">Who Receives Incoming Chats</h3>
          <p className="text-xs text-muted-foreground">
            Choose whether clicks go to one WhatsApp number or share chats fairly across your team.
          </p>
        </div>

        <div className="grid gap-3 @[440px]:grid-cols-2">
          <button
            type="button"
            onClick={() =>
              onUpdateFormState((prev) => ({
                ...prev,
                operators: [],
              }))
            }
            className={cn(
              "flex min-w-0 cursor-pointer items-start gap-3 rounded-xl border p-3.5 text-left transition-colors",
              formState.operators.length === 0
                ? "border-primary/50 bg-primary/10 shadow-[inset_2.5px_0_0_var(--primary)] ring-1 ring-primary/15"
                : "border-border/40 bg-background/60 hover:bg-accent/50",
            )}
          >
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-500">
              <WhatsAppLogoSvg className="size-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold">Single WhatsApp Number</p>
              <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                All clicks route straight to{" "}
                {destinationPhonePreview
                  ? `+${destinationPhonePreview}`
                  : "your company number"}
                .
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              if (formState.operators.length === 0) {
                onAddOperator();
              }
            }}
            className={cn(
              "flex min-w-0 cursor-pointer items-start gap-3 rounded-xl border p-3.5 text-left transition-colors",
              formState.operators.length > 0
                ? "border-primary/50 bg-primary/10 shadow-[inset_2.5px_0_0_var(--primary)] ring-1 ring-primary/15"
                : "border-border/40 bg-background/60 hover:bg-accent/50",
            )}
          >
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Users className="size-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold">Share Across Team</p>
              <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                Share incoming WhatsApp inquiries fairly across your reps &amp; track ownership.
              </p>
            </div>
          </button>
        </div>
      </div>

      {formState.operators.length > 0 && (
        <>
          {/* Visual Rotation Strategy + Live Split Bar */}
          <div className="@container space-y-4 rounded-xl border border-border/60 bg-card/50 p-5">
            <div className="space-y-1">
              <h3 className="text-sm font-semibold">Sharing Rule</h3>
              <p className="text-xs text-muted-foreground">
                Choose how incoming chats are shared across active team reps.
              </p>
            </div>

            <div className="grid gap-2.5 @[480px]:grid-cols-3">
              {(
                [
                  {
                    id: "round_robin" as const,
                    title: "Take turns equally",
                    desc: "Equal turns in strict order",
                    icon: Route,
                  },
                  {
                    id: "sequential" as const,
                    title: "Send more to top reps",
                    desc: "Give higher weight to busy or senior reps",
                    icon: SlidersHorizontal,
                  },
                  {
                    id: "random" as const,
                    title: "Random mix",
                    desc: "Balanced random distribution",
                    icon: Shuffle,
                  },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const selected = formState.mode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      onUpdateFormState((prev) => ({
                        ...prev,
                        mode: opt.id,
                      }))
                    }
                    className={cn(
                      "flex min-w-0 cursor-pointer flex-col gap-1.5 rounded-xl border p-3 text-left transition-colors",
                      selected
                        ? "border-primary/50 bg-primary/10 shadow-[inset_2.5px_0_0_var(--primary)] ring-1 ring-primary/15"
                        : "border-border/40 bg-background/60 hover:bg-accent/50",
                    )}
                  >
                    <div className="flex items-center gap-1.5">
                      <Icon
                        className={cn(
                          "size-3.5",
                          selected ? "text-primary" : "text-muted-foreground",
                        )}
                      />
                      <span className="text-xs font-semibold">{opt.title}</span>
                    </div>
                    <p className="text-[11px] leading-snug text-muted-foreground">
                      {opt.desc}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Live Lead Share Distribution Bar */}
            {activeOpsDistribution.length > 0 && (
              <div className="space-y-2 rounded-lg border bg-muted/20 p-3">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-medium text-muted-foreground">
                    Live Lead Share
                  </span>
                  <span className="text-muted-foreground">
                    {activeOpsDistribution.length} active{" "}
                    {activeOpsDistribution.length === 1 ? "rep" : "reps"}
                  </span>
                </div>
                <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted">
                  {activeOpsDistribution.map((item) => (
                    <div
                      key={item.id}
                      style={{
                        width: `${item.pct}%`,
                        backgroundColor: item.color,
                      }}
                      title={`${item.name}: ${item.pct}%`}
                    />
                  ))}
                </div>
                <div className="flex flex-wrap gap-3 pt-0.5">
                  {activeOpsDistribution.map((item) => (
                    <div
                      key={item.id}
                      className="inline-flex items-center gap-1.5 text-[11px]"
                    >
                      <span
                        className="size-2 rounded-full"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="font-medium">{item.name}</span>
                      <span className="text-muted-foreground">{item.pct}%</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Team Reps List */}
          <div className="@container space-y-4 rounded-xl border border-border/60 bg-card/50 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold">
                  Sales Representatives ({formState.operators.length})
                </h3>
                <p className="text-xs text-muted-foreground">
                  Reps receive lead ownership alerts when customers click your link or widget.
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => onAddOperator()}
                className="cursor-pointer gap-1 text-xs"
              >
                <Plus className="size-3.5" />
                <span>Add Rep</span>
              </Button>
            </div>

            {/* Quick-add Workspace Teammates */}
            {availableTeammates.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 rounded-lg border bg-muted/20 px-3 py-2">
                <span className="mr-1 text-[11px] font-medium text-muted-foreground">
                  Quick add teammate:
                </span>
                {availableTeammates.slice(0, 6).map((m) => (
                  <Button
                    key={m.userId}
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-6 cursor-pointer gap-1 px-2 text-[11px]"
                    onClick={() =>
                      onAddOperator({
                        userId: m.userId,
                        name: m.name || m.email || "Team Rep",
                        phone: m.phoneNumber ?? "",
                      })
                    }
                  >
                    <UserPlus className="size-3 text-primary" />
                    <span>{m.name || m.email}</span>
                  </Button>
                ))}
              </div>
            )}

            <div className="space-y-2.5">
              {formState.operators.map((op, index) => (
                <div
                  key={op.id}
                  className="space-y-2.5 rounded-lg border border-border/60 bg-background/60 p-3"
                >
                  <div className="grid grid-cols-1 gap-2 @[520px]:grid-cols-[minmax(0,1.2fr)_minmax(0,1.2fr)_76px_auto]">
                    <Input
                      value={op.name}
                      onChange={(e) =>
                        onOperatorChange(index, { name: e.target.value })
                      }
                      placeholder="Sales rep name"
                      className="min-w-0 bg-background"
                    />
                    <Input
                      value={op.phone}
                      onChange={(e) =>
                        onOperatorChange(index, { phone: e.target.value })
                      }
                      placeholder="WhatsApp # (62812...)"
                      className="min-w-0 bg-background font-mono text-xs"
                    />
                    <Input
                      type="number"
                      min={1}
                      value={op.weight}
                      onChange={(e) =>
                        onOperatorChange(index, { weight: e.target.value })
                      }
                      placeholder="Weight"
                      title="Rotation weight"
                      className="min-w-0 bg-background"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <Switch
                        checked={op.active}
                        onCheckedChange={(checked) =>
                          onOperatorChange(index, { active: checked })
                        }
                        aria-label={`Toggle ${op.name || "operator"} active`}
                      />
                      <ConfirmDeleteButton
                        itemName={op.name || "this rep"}
                        itemType="rep"
                        ariaLabel="Remove rep"
                        onConfirm={() => onRemoveOperator(index)}
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 border-t pt-2">
                    <Input
                      value={op.roleLabel}
                      onChange={(e) =>
                        onOperatorChange(index, { roleLabel: e.target.value })
                      }
                      placeholder="Role label (e.g. Sales Lead)"
                      className="h-8 flex-1 text-xs"
                    />
                    <div className="flex items-center gap-1.5">
                      {op.avatarPreviewUrl && (
                        <img
                          src={op.avatarPreviewUrl}
                          alt={op.name || "Operator"}
                          className="size-7 rounded-full border object-cover"
                        />
                      )}
                      <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border bg-background px-2.5 text-xs font-medium hover:bg-muted">
                        {uploadingOpIndex === index ? (
                          <Spinner className="size-3.5" />
                        ) : (
                          <ImagePlus className="size-3.5 text-muted-foreground" />
                        )}
                        <span>{op.avatarPreviewUrl ? "Change" : "Avatar"}</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          disabled={uploadingOpIndex === index}
                          onChange={(e) => void onOperatorAvatarUpload(index, e)}
                        />
                      </label>
                      {op.avatarPreviewUrl && (
                        <ConfirmDeleteButton
                          itemName="rep avatar"
                          itemType="avatar"
                          className="size-7 cursor-pointer text-muted-foreground hover:text-destructive"
                          ariaLabel="Remove rep avatar"
                          onConfirm={() =>
                            onOperatorChange(index, {
                              avatarStorageId: undefined,
                              avatarPreviewUrl: null,
                            })
                          }
                        >
                          <X className="size-3.5" />
                        </ConfirmDeleteButton>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {/* Shared Link */}
      <StudioShareUrlBox
        label="Shared Link (for Ads, Campaigns & Website Button)"
        helper="Automatically shares incoming chats across active reps and logs ownership in your Inbox."
        url={directPublicUrl}
        isSaved={isSaved}
        isDirty={isDirty}
        onCopy={onCopyRotatorLink}
      />
    </div>
  );
}
