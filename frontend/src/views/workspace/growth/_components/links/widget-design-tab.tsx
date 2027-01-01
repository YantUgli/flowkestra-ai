import { useRef } from "react";
import { ChevronDown, ChevronRight, Code2, ImagePlus } from "lucide-react";
import { toast } from "sonner";
import {
  ROTATOR_ACCENT_SWATCHES,
  ROTATOR_AVATAR_PRESETS,
  ROTATOR_BUBBLE_ANIMATIONS,
  ROTATOR_SURFACE_TONES,
  RotatorPresetIcon,
} from "@/components/rotator-widget-card.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { Switch } from "@/components/ui/switch.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { cn } from "@/lib/utils.ts";
import {
  WaWidgetInstallCard,
  WIDGET_VISUAL_PRESETS,
  WidgetPresetThumbIcon,
} from "../wa-widget-stage.tsx";
import type { EditableWidgetDesign, RotatorFormState } from "./links-types.ts";

export function WidgetDesignTab({
  formState,
  showMissingPhoneNotice,
  onJumpToLinkSetup,
  onJumpToTeamSharing,
  onUpdateFormState,
  onWidgetDesignChange,
  uploadingBrandAvatar,
  onBrandAvatarUpload,
  widgetEmbedSnippet,
  isSaved,
  isDirty,
  copiedWidgetCode,
  onCopyWidgetCode,
  showCustomCodeDrawer,
  onToggleCustomCodeDrawer,
}: {
  formState: RotatorFormState;
  showMissingPhoneNotice: boolean;
  onJumpToLinkSetup: () => void;
  onJumpToTeamSharing: () => void;
  onUpdateFormState: (
    updater: (prev: RotatorFormState) => RotatorFormState,
  ) => void;
  onWidgetDesignChange: (patch: Partial<EditableWidgetDesign>) => void;
  uploadingBrandAvatar: boolean;
  onBrandAvatarUpload: (e: React.ChangeEvent<HTMLInputElement>) => Promise<void>;
  widgetEmbedSnippet: string;
  isSaved: boolean;
  isDirty: boolean;
  copiedWidgetCode: boolean;
  onCopyWidgetCode: () => void;
  showCustomCodeDrawer: boolean;
  onToggleCustomCodeDrawer: () => void;
}) {
  const brandAvatarInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <div className="mx-auto max-w-2xl min-w-0 space-y-5">
      {/* Visual Style Presets (1-click instant themes) */}
        <div className="@container min-w-0 space-y-2.5 rounded-xl border border-border/60 bg-card/50 p-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold">Quick Style Presets</h3>
              <p className="text-xs text-muted-foreground">
                Pick a ready-made look, then tweak text or colors below.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 @[340px]:grid-cols-2 @[540px]:grid-cols-4">
            {WIDGET_VISUAL_PRESETS.map((preset) => {
              const selected =
                formState.widgetDesign.embedStyle === preset.embedStyle &&
                formState.widgetDesign.surfaceTone === preset.surfaceTone &&
                formState.widgetDesign.accentColor.toLowerCase() ===
                  preset.accentColor.toLowerCase();

              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    onWidgetDesignChange({
                      embedStyle: preset.embedStyle,
                      accentColor: preset.accentColor,
                      surfaceTone: preset.surfaceTone,
                      avatarType: "preset",
                      avatarPreset: preset.avatarPreset,
                      greetingTitle: preset.greetingTitle,
                      greetingMessage: preset.greetingMessage,
                      ctaLabel: preset.ctaLabel,
                      useCustomCode: false,
                    });
                    toast.success(`Applied ${preset.label}`);
                  }}
                  className={cn(
                    "flex min-w-0 cursor-pointer flex-col items-start gap-2 rounded-xl border p-2.5 text-left transition-colors",
                    selected
                      ? "border-primary/50 bg-primary/10 shadow-[inset_2.5px_0_0_var(--primary)] ring-1 ring-primary/15"
                      : "border-border/40 bg-background/60 hover:bg-accent/50",
                  )}
                >
                  <div
                    className="flex size-7 items-center justify-center rounded-full shadow-2xs"
                    style={{ backgroundColor: preset.accentColor }}
                  >
                    <WidgetPresetThumbIcon preset={preset.avatarPreset} />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold">
                      {preset.label}
                    </p>
                    <p className="truncate text-[10px] text-muted-foreground">
                      {preset.subtitle}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Whisper-quiet pointer to Link & Message when phone number is missing (no duplicate inputs!) */}
        {showMissingPhoneNotice && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/80 bg-card px-4 py-3 text-xs shadow-[inset_2.5px_0_0_#f59e0b]">
            <p className="text-muted-foreground">
              Add your WhatsApp number in{" "}
              <strong className="font-medium text-foreground">
                Link &amp; Message
              </strong>{" "}
              so your live button connects properly.
            </p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onJumpToLinkSetup}
              className="h-7 shrink-0 cursor-pointer rounded-lg px-2.5 text-xs"
            >
              Go to Link &amp; Message
            </Button>
          </div>
        )}

        {/* Placement & Appearance Controls */}
        <div className="@container min-w-0 space-y-4 rounded-xl border border-border/60 bg-card/50 p-4">
          <h3 className="text-sm font-semibold">Placement, Colors &amp; Copy</h3>

          {/* Floating vs Inline Mode */}
          <div className="grid grid-cols-1 gap-2 @[340px]:grid-cols-2">
            {(
              [
                {
                  key: "floating_bubble" as const,
                  title: "Floating Bubble",
                  desc: "Fixed corner chat button",
                },
                {
                  key: "inline_card" as const,
                  title: "Inline Card",
                  desc: "Embedded inside a section",
                },
              ] as const
            ).map((opt) => {
              const active = formState.widgetDesign.embedStyle === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => onWidgetDesignChange({ embedStyle: opt.key })}
                  className={cn(
                    "cursor-pointer rounded-lg border p-2.5 text-left transition-colors",
                    active
                      ? "border-primary/50 bg-primary/10 shadow-[inset_2.5px_0_0_var(--primary)] ring-1 ring-primary/15"
                      : "border-border/40 bg-background/60 hover:bg-accent/50",
                  )}
                >
                  <p className="text-xs font-semibold">{opt.title}</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {opt.desc}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="grid gap-4 @[420px]:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="widget-brand-name">Brand Name</Label>
              <Input
                id="widget-brand-name"
                value={formState.widgetDesign.brandName}
                onChange={(e) =>
                  onWidgetDesignChange({ brandName: e.target.value })
                }
                placeholder="Acme Sales Desk"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="widget-cta-label">Button Label</Label>
              <Input
                id="widget-cta-label"
                value={formState.widgetDesign.ctaLabel}
                onChange={(e) =>
                  onWidgetDesignChange({ ctaLabel: e.target.value })
                }
                placeholder="Chat on WhatsApp"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="widget-greeting-title">Greeting Title</Label>
            <Input
              id="widget-greeting-title"
              value={formState.widgetDesign.greetingTitle}
              onChange={(e) =>
                onWidgetDesignChange({ greetingTitle: e.target.value })
              }
              placeholder="Chat with our team"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="widget-greeting-message">Greeting Message</Label>
            <Textarea
              id="widget-greeting-message"
              rows={2}
              value={formState.widgetDesign.greetingMessage}
              onChange={(e) =>
                onWidgetDesignChange({ greetingMessage: e.target.value })
              }
              placeholder="Have a question? Tap below to start a WhatsApp chat."
            />
          </div>

          <div className="grid gap-4 @[420px]:grid-cols-2">
            <div className="space-y-2">
              <Label>Accent Color</Label>
              <div className="flex flex-wrap items-center gap-1.5">
                {ROTATOR_ACCENT_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Select color ${hex}`}
                    onClick={() => onWidgetDesignChange({ accentColor: hex })}
                    className={cn(
                      "size-6 cursor-pointer rounded-full border transition-transform hover:scale-110",
                      formState.widgetDesign.accentColor.toLowerCase() ===
                        hex.toLowerCase()
                        ? "ring-2 ring-primary ring-offset-2"
                        : "",
                    )}
                    style={{ backgroundColor: hex }}
                  />
                ))}
                <input
                  type="color"
                  value={
                    /^#[0-9a-fA-F]{6}$/.test(formState.widgetDesign.accentColor)
                      ? formState.widgetDesign.accentColor
                      : "#16a34a"
                  }
                  onChange={(e) =>
                    onWidgetDesignChange({ accentColor: e.target.value })
                  }
                  className="h-7 w-9 cursor-pointer rounded border bg-transparent p-0.5"
                  aria-label="Custom accent color"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Surface Tone</Label>
              <div className="grid grid-cols-3 gap-1.5">
                {ROTATOR_SURFACE_TONES.map((tone) => (
                  <button
                    key={tone.id}
                    type="button"
                    onClick={() =>
                      onWidgetDesignChange({ surfaceTone: tone.id })
                    }
                    className={cn(
                      "cursor-pointer rounded-md border px-2 py-1.5 text-xs font-medium transition-colors",
                      formState.widgetDesign.surfaceTone === tone.id
                        ? "border-primary/50 bg-primary/10 text-foreground shadow-[inset_2px_0_0_var(--primary)]"
                        : "border-border/40 bg-background/60 text-muted-foreground hover:bg-accent/50 hover:text-foreground",
                    )}
                  >
                    {tone.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {formState.widgetDesign.embedStyle === "floating_bubble" ? (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label>Corner Position</Label>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: "bottom_right" as const, label: "Bottom Right" },
                      { id: "bottom_left" as const, label: "Bottom Left" },
                    ] as const
                  ).map((pos) => (
                    <button
                      key={pos.id}
                      type="button"
                      onClick={() => onWidgetDesignChange({ position: pos.id })}
                      className={cn(
                        "cursor-pointer rounded-md border px-3 py-1.5 text-xs font-medium transition-colors",
                        formState.widgetDesign.position === pos.id
                          ? "border-primary/50 bg-primary/10 text-foreground shadow-[inset_2px_0_0_var(--primary)]"
                          : "border-border/40 bg-background/60 text-muted-foreground hover:bg-accent/50 hover:text-foreground",
                      )}
                    >
                      {pos.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Bubble Style</Label>
                <div className="grid grid-cols-1 gap-2 @[340px]:grid-cols-2">
                  {(
                    [
                      {
                        id: "single" as const,
                        title: "Single Bubble",
                        desc: "One corner WhatsApp button",
                      },
                      {
                        id: "team_stack" as const,
                        title: "Team Stack",
                        desc: "Up to 4 rep photos stacked vertically",
                      },
                    ] as const
                  ).map((opt) => {
                    const active = formState.widgetDesign.bubbleLayout === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          onWidgetDesignChange({ bubbleLayout: opt.id })
                        }
                        className={cn(
                          "cursor-pointer rounded-lg border p-2.5 text-left transition-colors",
                          active
                            ? "border-primary/50 bg-primary/10 text-foreground shadow-[inset_2.5px_0_0_var(--primary)] ring-1 ring-primary/15"
                            : "border-border/40 bg-background/60 hover:bg-accent/50",
                        )}
                      >
                        <p className="text-xs font-semibold">{opt.title}</p>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          {opt.desc}
                        </p>
                      </button>
                    );
                  })}
                </div>

                {formState.widgetDesign.bubbleLayout === "team_stack" && (
                  <div className="space-y-2 pt-1">
                    <div className="flex items-center justify-between rounded-lg border border-border/60 bg-background/60 px-3 py-2">
                      <span className="text-xs font-medium">
                        Show Name Tags
                      </span>
                      <Switch
                        checked={formState.widgetDesign.showRepLabels}
                        onCheckedChange={(checked) =>
                          onWidgetDesignChange({ showRepLabels: checked })
                        }
                      />
                    </div>
                    {formState.operators.filter((op) => op.active !== false)
                      .length === 0 && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/60 bg-muted/20 px-3 py-2 text-[11px] text-muted-foreground">
                        <span>
                          Add sales reps in{" "}
                          <strong className="font-medium text-foreground">
                            Team Sharing
                          </strong>{" "}
                          to show their photos here.
                        </span>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={onJumpToTeamSharing}
                          className="h-6 shrink-0 cursor-pointer rounded-md px-2 text-[11px]"
                        >
                          Open Team Sharing
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <Label>Bubble Animation</Label>
                <div className="grid grid-cols-2 gap-1.5 @[420px]:grid-cols-4">
                  {ROTATOR_BUBBLE_ANIMATIONS.map((anim) => {
                    const active =
                      formState.widgetDesign.bubbleAnimation === anim.id;
                    return (
                      <button
                        key={anim.id}
                        type="button"
                        onClick={() =>
                          onWidgetDesignChange({ bubbleAnimation: anim.id })
                        }
                        className={cn(
                          "cursor-pointer rounded-md border px-2 py-1.5 text-xs font-medium transition-colors",
                          active
                            ? "border-primary/50 bg-primary/10 text-foreground shadow-[inset_2px_0_0_var(--primary)]"
                            : "border-border/40 bg-background/60 text-muted-foreground hover:bg-accent/50 hover:text-foreground",
                        )}
                      >
                        {anim.label}
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Pauses on hover and respects visitors&apos; reduced-motion
                  settings.
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3 rounded-lg border bg-muted/20 px-3 py-2">
              <Label
                htmlFor="widget-auto-resize"
                className="cursor-pointer text-xs font-medium"
              >
                Auto-adjust iframe height &amp; forward UTMs
              </Label>
              <Switch
                id="widget-auto-resize"
                checked={formState.embedAutoResize}
                onCheckedChange={(checked) =>
                  onUpdateFormState((prev) => ({
                    ...prev,
                    embedAutoResize: checked,
                  }))
                }
              />
            </div>
          )}

          {/* Brand Icon / Avatar */}
          <div className="@container space-y-2.5 rounded-lg border border-border/60 bg-muted/20 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label className="text-xs font-medium">Brand Icon / Logo</Label>
              <div className="inline-flex rounded-lg border border-border/60 bg-background p-0.5">
                <button
                  type="button"
                  onClick={() => onWidgetDesignChange({ avatarType: "preset" })}
                  className={cn(
                    "cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                    formState.widgetDesign.avatarType === "preset"
                      ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground shadow-[inset_2px_0_0_var(--primary)]"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  Preset
                </button>
                <button
                  type="button"
                  onClick={() => onWidgetDesignChange({ avatarType: "upload" })}
                  className={cn(
                    "cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                    formState.widgetDesign.avatarType === "upload"
                      ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground shadow-[inset_2px_0_0_var(--primary)]"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  Upload
                </button>
              </div>
            </div>

            {formState.widgetDesign.avatarType === "preset" ? (
              <div className="grid grid-cols-2 gap-2 @[340px]:grid-cols-4">
                {ROTATOR_AVATAR_PRESETS.map((preset) => {
                  const selected =
                    formState.widgetDesign.avatarPreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() =>
                        onWidgetDesignChange({
                          avatarType: "preset",
                          avatarPreset: preset.id,
                        })
                      }
                      className={cn(
                        "flex cursor-pointer flex-col items-center gap-1 rounded-lg border p-2 text-[11px] font-medium transition-colors",
                        selected
                          ? "border-primary/50 bg-primary/10 text-foreground shadow-[inset_2px_0_0_var(--primary)]"
                          : "border-border/40 bg-background/60 text-muted-foreground hover:bg-accent/50 hover:text-foreground",
                      )}
                    >
                      <RotatorPresetIcon preset={preset.id} className="size-4" />
                      <span>{preset.label}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full border bg-background">
                  {formState.widgetDesign.avatarPreviewUrl ? (
                    <img
                      src={formState.widgetDesign.avatarPreviewUrl}
                      alt="Brand avatar"
                      className="size-full object-cover"
                    />
                  ) : (
                    <ImagePlus className="size-4 text-muted-foreground" />
                  )}
                </div>
                <input
                  ref={brandAvatarInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void onBrandAvatarUpload(e)}
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={uploadingBrandAvatar}
                  onClick={() => brandAvatarInputRef.current?.click()}
                  className="cursor-pointer gap-1.5 text-xs"
                >
                  {uploadingBrandAvatar ? (
                    <Spinner className="size-3.5" />
                  ) : (
                    <ImagePlus className="size-3.5" />
                  )}
                  <span>
                    {formState.widgetDesign.avatarPreviewUrl
                      ? "Replace"
                      : "Upload Logo"}
                  </span>
                </Button>
              </div>
            )}
          </div>

          <div className="grid gap-3 @[420px]:grid-cols-2">
            <div className="flex items-center justify-between rounded-lg border border-border/60 bg-background/60 px-3 py-2">
              <span className="text-xs font-medium">Show Online Dot</span>
              <Switch
                checked={formState.widgetDesign.showOnlineDot}
                onCheckedChange={(checked) =>
                  onWidgetDesignChange({ showOnlineDot: checked })
                }
              />
            </div>
            <div className="flex items-center justify-between rounded-lg border border-border/60 bg-background/60 px-3 py-2">
              <span className="text-xs font-medium">Show Rep Avatars</span>
              <Switch
                checked={formState.widgetDesign.showOperatorAvatars}
                onCheckedChange={(checked) =>
                  onWidgetDesignChange({ showOperatorAvatars: checked })
                }
              />
            </div>
          </div>
        </div>

        {/* Platform-Tabbed Install Code Card */}
        <WaWidgetInstallCard
          sectionId="wa-widget-install-card"
          embedSnippet={widgetEmbedSnippet}
          isSaved={isSaved}
          isDirty={isDirty}
          copied={copiedWidgetCode}
          onCopyCode={onCopyWidgetCode}
        />

        {/* Collapsible Custom HTML/CSS (for advanced styling & AI Co-Pilot) */}
        <div className="rounded-xl border border-border/60 bg-card/50">
          <button
            type="button"
            onClick={onToggleCustomCodeDrawer}
            className="flex w-full cursor-pointer items-center justify-between gap-2 px-4 py-3 text-left text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <span className="inline-flex items-center gap-2">
              <Code2 className="size-3.5 text-primary" />
              Custom HTML / CSS (optional — or ask GIA)
            </span>
            {showCustomCodeDrawer ? (
              <ChevronDown className="size-4" />
            ) : (
              <ChevronRight className="size-4" />
            )}
          </button>

          {showCustomCodeDrawer && (
            <div className="space-y-2.5 border-t border-border/60 p-4 text-xs">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-medium">
                  Custom Bubble HTML
                </Label>
                <div className="flex items-center gap-1.5">
                  {formState.widgetDesign.useCustomCode && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-6 cursor-pointer px-2 text-[10px]"
                      onClick={() => {
                        onWidgetDesignChange({ useCustomCode: false });
                        toast.info("Switched back to visual controls");
                      }}
                    >
                      Reset
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className={cn(
                      "h-6 cursor-pointer px-2 text-[10px]",
                      formState.widgetDesign.useCustomCode &&
                        "border-primary/50 bg-primary/10 text-foreground",
                    )}
                    onClick={() =>
                      onWidgetDesignChange({
                        useCustomCode: !formState.widgetDesign.useCustomCode,
                      })
                    }
                  >
                    {formState.widgetDesign.useCustomCode
                      ? "Custom Active"
                      : "Enable Custom"}
                  </Button>
                </div>
              </div>
              <Textarea
                rows={2}
                value={formState.widgetDesign.customBubbleHtml}
                onChange={(e) =>
                  onWidgetDesignChange({
                    useCustomCode: true,
                    customBubbleHtml: e.target.value,
                  })
                }
                placeholder='<button data-wa-action="open">...</button>'
                className="font-mono text-[11px]"
              />
              <Label className="text-xs font-medium">Custom Card HTML</Label>
              <Textarea
                rows={3}
                value={formState.widgetDesign.customHtml}
                onChange={(e) =>
                  onWidgetDesignChange({
                    useCustomCode: true,
                    customHtml: e.target.value,
                  })
                }
                placeholder='<div class="wa-card">...<button data-wa-action="chat">Chat Now</button></div>'
                className="font-mono text-[11px]"
              />
              <Label className="text-xs font-medium">Custom CSS</Label>
              <Textarea
                rows={2}
                value={formState.widgetDesign.customCss}
                onChange={(e) =>
                  onWidgetDesignChange({
                    useCustomCode: true,
                    customCss: e.target.value,
                  })
                }
                placeholder=".wa-card { ... }"
                className="font-mono text-[11px]"
              />
            </div>
          )}
        </div>
    </div>
  );
}
