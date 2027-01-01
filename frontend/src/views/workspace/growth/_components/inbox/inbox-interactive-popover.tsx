import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { ListChecks, Plus, Send, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import {
  META_INTERACTIVE_LIMITS,
  type InteractiveMessagePayload,
} from "@/convex/lib/whatsapp_interactive.ts";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Checkbox } from "@/components/ui/checkbox.tsx";
import { Input } from "@/components/ui/input.tsx";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";

type PopoverTab = "presets" | "quick";

type QuickButtonDraft = {
  id: string;
  title: string;
};

function createInitialButtons(): QuickButtonDraft[] {
  return [
    { id: "btn_1", title: "" },
    { id: "btn_2", title: "" },
  ];
}

function makeButtonId(title: string, idx: number): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 64);
  return slug || `btn_${idx + 1}`;
}

export function InboxInteractivePopover({
  workspaceId,
  isMetaChannel = false,
  onSendInteractive,
  disabled = false,
}: {
  workspaceId: Id<"workspaces">;
  isMetaChannel?: boolean;
  onSendInteractive: (payload: InteractiveMessagePayload) => Promise<void>;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<PopoverTab>("presets");
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  // Quick Buttons tab state
  const [body, setBody] = useState("");
  const [buttons, setButtons] = useState<QuickButtonDraft[]>(createInitialButtons);
  const [saveAsPreset, setSaveAsPreset] = useState(false);
  const [presetName, setPresetName] = useState("");
  const [sendingQuick, setSendingQuick] = useState(false);

  const presets = useQuery(
    api.crm.listInteractivePresets,
    open ? { workspaceId } : "skip",
  );
  const seedStarters = useMutation(api.crm.seedStarterInteractivePresets);
  const deletePreset = useMutation(api.crm.deleteInteractivePreset);
  const upsertPreset = useMutation(api.crm.upsertInteractivePreset);

  const handleSeedStarters = async () => {
    if (seeding) return;
    setSeeding(true);
    try {
      const res = await seedStarters({ workspaceId });
      toast.success(
        res.seeded > 0
          ? `Added ${res.seeded} starter preset${res.seeded === 1 ? "" : "s"}`
          : "Starter presets already exist",
      );
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not add starter presets"));
    } finally {
      setSeeding(false);
    }
  };

  const handleSendPreset = async (
    preset: NonNullable<typeof presets>[number],
  ) => {
    if (sendingId || disabled) return;
    const payload: InteractiveMessagePayload = {
      kind: preset.kind,
      ...(preset.header ? { header: preset.header } : {}),
      body: preset.body,
      ...(preset.footer ? { footer: preset.footer } : {}),
      ...(preset.kind === "buttons" && preset.buttons
        ? { buttons: preset.buttons }
        : {}),
      ...(preset.kind === "list"
        ? {
            ...(preset.listButtonText
              ? { listButtonText: preset.listButtonText }
              : {}),
            ...(preset.sections ? { sections: preset.sections } : {}),
          }
        : {}),
    };
    setSendingId(preset._id);
    try {
      await onSendInteractive(payload);
      setOpen(false);
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not send preset"));
    } finally {
      setSendingId(null);
    }
  };

  const handleAddButton = () => {
    if (buttons.length >= META_INTERACTIVE_LIMITS.maxButtons) return;
    setButtons((prev) => [
      ...prev,
      { id: `btn_${Date.now()}_${prev.length + 1}`, title: "" },
    ]);
  };

  const handleRemoveButton = (id: string) => {
    setButtons((prev) => (prev.length <= 1 ? prev : prev.filter((b) => b.id !== id)));
  };

  const handleButtonTitleChange = (id: string, nextTitle: string) => {
    setButtons((prev) =>
      prev.map((b) =>
        b.id === id
          ? {
              ...b,
              title: nextTitle.slice(0, META_INTERACTIVE_LIMITS.maxButtonTitleChars),
            }
          : b,
      ),
    );
  };

  const validButtons = buttons
    .map((b, idx) => ({
      id: makeButtonId(b.title.trim(), idx),
      title: b.title.trim(),
    }))
    .filter((b) => b.title.length > 0)
    .slice(0, META_INTERACTIVE_LIMITS.maxButtons);

  const canSendQuick =
    body.trim().length > 0 &&
    validButtons.length > 0 &&
    (!saveAsPreset || presetName.trim().length > 0) &&
    !sendingQuick &&
    !disabled;

  const handleSendQuick = async () => {
    if (!canSendQuick) return;
    const payload: InteractiveMessagePayload = {
      kind: "buttons",
      body: body.trim(),
      buttons: validButtons,
    };
    setSendingQuick(true);
    try {
      if (saveAsPreset && presetName.trim()) {
        await upsertPreset({
          workspaceId,
          name: presetName.trim(),
          kind: "buttons",
          body: payload.body,
          buttons: payload.buttons,
        });
      }
      await onSendInteractive(payload);
      setBody("");
      setButtons(createInitialButtons());
      setSaveAsPreset(false);
      setPresetName("");
      setOpen(false);
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not send quick-reply buttons"));
    } finally {
      setSendingQuick(false);
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          disabled={disabled}
          title="Send quick-reply buttons or menu"
          aria-label="Send interactive buttons or menu"
          className="size-8 cursor-pointer rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <ListChecks className="size-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        onPointerDownOutside={(e) => {
          if (document.querySelector('[role="alertdialog"]')) {
            e.preventDefault();
          }
        }}
        onInteractOutside={(e) => {
          if (document.querySelector('[role="alertdialog"]')) {
            e.preventDefault();
          }
        }}
        className="w-80 space-y-2.5 bg-popover p-0 text-xs sm:w-96"
      >
        {!isMetaChannel && (
          <div className="border-b border-border/60 bg-muted/40 px-3 py-2 text-[11px] text-muted-foreground">
            QR line active — will send as clean numbered text.
          </div>
        )}

        {/* Flat Underline Tabs */}
        <div className="flex items-center gap-4 border-b border-border/70 px-3 pt-1">
          <button
            type="button"
            onClick={() => setTab("presets")}
            className={cn(
              "-mb-px cursor-pointer border-b-2 px-0.5 pb-2 pt-1.5 text-xs transition-colors",
              tab === "presets"
                ? "border-primary font-medium text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            Presets
          </button>
          <button
            type="button"
            onClick={() => setTab("quick")}
            className={cn(
              "-mb-px cursor-pointer border-b-2 px-0.5 pb-2 pt-1.5 text-xs transition-colors",
              tab === "quick"
                ? "border-primary font-medium text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            Quick Buttons
          </button>
        </div>

        <div className="px-3 pb-3">
          {tab === "presets" ? (
            presets === undefined ? (
              <div className="flex items-center justify-center py-6">
                <Spinner className="size-4" />
              </div>
            ) : presets.length === 0 ? (
              <div className="space-y-2.5 py-4 text-center">
                <p className="text-xs font-medium text-foreground">
                  No saved presets yet
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Save reusable buttons or list menus to send in one click.
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={seeding}
                  onClick={() => void handleSeedStarters()}
                  className="h-7 cursor-pointer gap-1.5 text-xs"
                >
                  {seeding ? (
                    <Spinner className="size-3" />
                  ) : (
                    <Sparkles className="size-3 text-primary" />
                  )}
                  <span>Add Starter Presets</span>
                </Button>
              </div>
            ) : (
              <div className="max-h-72 space-y-2 overflow-y-auto pr-0.5">
                {presets.map((preset) => {
                  const isBusy = sendingId === preset._id;
                  return (
                    <div
                      key={preset._id}
                      className="rounded-lg border border-border/70 bg-background p-2.5 transition-colors hover:bg-muted/30"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate text-xs font-medium text-foreground">
                              {preset.name}
                            </span>
                            <Badge
                              variant="outline"
                              className="h-4 px-1.5 text-[10px] font-normal text-muted-foreground"
                            >
                              {preset.kind === "list" ? "Menu" : "Buttons"}
                            </Badge>
                          </div>
                          <p className="line-clamp-2 text-[11px] leading-snug text-muted-foreground">
                            {preset.body}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={Boolean(sendingId) || disabled}
                            onClick={() => void handleSendPreset(preset)}
                            className="h-7 cursor-pointer gap-1 px-2 text-[11px]"
                          >
                            {isBusy ? (
                              <Spinner className="size-3" />
                            ) : (
                              <Send className="size-3" />
                            )}
                            <span>Send</span>
                          </Button>
                          <ConfirmDeleteButton
                            itemType="preset"
                            itemName={preset.name}
                            size="icon"
                            className="size-7 cursor-pointer text-muted-foreground hover:text-destructive"
                            onConfirm={async () => {
                              await deletePreset({
                                presetId: preset._id,
                                workspaceId,
                              });
                              toast.success("Preset deleted");
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : (
            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-foreground">
                  Message
                </label>
                <Textarea
                  rows={2}
                  value={body}
                  maxLength={META_INTERACTIVE_LIMITS.maxBodyChars}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="How can we help you today?"
                  className="min-h-[56px] resize-none text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-foreground">
                    Buttons (up to {META_INTERACTIVE_LIMITS.maxButtons})
                  </span>
                  {buttons.length < META_INTERACTIVE_LIMITS.maxButtons && (
                    <button
                      type="button"
                      onClick={handleAddButton}
                      className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-primary hover:underline"
                    >
                      <Plus className="size-3" />
                      <span>Add button</span>
                    </button>
                  )}
                </div>

                <div className="space-y-1.5">
                  {buttons.map((btn, idx) => (
                    <div key={btn.id} className="flex items-center gap-1.5">
                      <Input
                        value={btn.title}
                        onChange={(e) =>
                          handleButtonTitleChange(btn.id, e.target.value)
                        }
                        placeholder={`Button ${idx + 1} label`}
                        maxLength={META_INTERACTIVE_LIMITS.maxButtonTitleChars}
                        className="h-8 text-xs"
                      />
                      <span className="w-10 shrink-0 text-right text-[10px] tabular-nums text-muted-foreground">
                        {btn.title.length} /{" "}
                        {META_INTERACTIVE_LIMITS.maxButtonTitleChars}
                      </span>
                      {buttons.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveButton(btn.id)}
                          aria-label={`Remove button ${idx + 1}`}
                          className="shrink-0 cursor-pointer rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                        >
                          <X className="size-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2 border-t border-border/60 pt-2.5">
                <label className="flex cursor-pointer items-center gap-2 text-[11px] text-foreground">
                  <Checkbox
                    checked={saveAsPreset}
                    onCheckedChange={(checked) =>
                      setSaveAsPreset(checked === true)
                    }
                  />
                  <span>Save as preset</span>
                </label>
                {saveAsPreset && (
                  <Input
                    value={presetName}
                    onChange={(e) => setPresetName(e.target.value)}
                    placeholder="Preset name (e.g., Pricing Follow-up)"
                    maxLength={80}
                    className="h-8 text-xs"
                  />
                )}
              </div>

              <div className="flex justify-end pt-0.5">
                <Button
                  type="button"
                  size="sm"
                  disabled={!canSendQuick}
                  onClick={() => void handleSendQuick()}
                  className="h-8 cursor-pointer gap-1.5 px-3 text-xs"
                >
                  {sendingQuick ? (
                    <Spinner className="size-3" />
                  ) : (
                    <Send className="size-3" />
                  )}
                  <span>Send</span>
                </Button>
              </div>
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
