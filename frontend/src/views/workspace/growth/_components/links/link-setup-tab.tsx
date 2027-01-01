import { useRef } from "react";
import {
  ChevronDown,
  ChevronRight,
  Copy,
  SlidersHorizontal,
} from "lucide-react";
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
import { Textarea } from "@/components/ui/textarea.tsx";
import { cn } from "@/lib/utils.ts";
import { UnifiedTrackingPanel } from "../unified-tracking-panel.tsx";
import {
  combinePhoneNumber,
  COUNTRY_DIAL_CODES,
  splitPhoneNumber,
  STARTER_MESSAGE_CHIPS,
  TEMPLATE_VARIABLES,
  type RotatorFormState,
  type WorkspaceChannelItem,
} from "./links-types.ts";

export function LinkSetupTab({
  formState,
  channels,
  channelPhoneMap,
  dialCode,
  displayedLocalPhone,
  destinationPhonePreview,
  directPublicUrl,
  htmlLinkSnippet,
  showDynamicTags,
  showAdvancedDrawer,
  onToggleDynamicTags,
  onToggleAdvancedDrawer,
  onDialCodeChange,
  onSlugManualEdit,
  onUpdateFormState,
  onCommitFormState,
  onCopyHtml,
}: {
  formState: RotatorFormState;
  channels: WorkspaceChannelItem[];
  channelPhoneMap: Map<string, string>;
  dialCode: string;
  displayedLocalPhone: string;
  destinationPhonePreview: string;
  directPublicUrl: string;
  htmlLinkSnippet: string;
  showDynamicTags: boolean;
  showAdvancedDrawer: boolean;
  onToggleDynamicTags: () => void;
  onToggleAdvancedDrawer: () => void;
  onDialCodeChange: (nextCode: string) => void;
  onSlugManualEdit: () => void;
  onUpdateFormState: (
    updater: (prev: RotatorFormState) => RotatorFormState,
  ) => void;
  onCommitFormState: (
    updater: (prev: RotatorFormState) => RotatorFormState,
  ) => void;
  onCopyHtml: () => void;
}) {
  const templateRef = useRef<HTMLTextAreaElement | null>(null);

  const handleInsertVariable = (token: string) => {
    const el = templateRef.current;
    if (!el) {
      onCommitFormState((prev) => ({
        ...prev,
        messageTemplate: `${prev.messageTemplate}${token}`,
      }));
      return;
    }

    const start = el.selectionStart ?? formState.messageTemplate.length;
    const end = el.selectionEnd ?? start;
    const next =
      formState.messageTemplate.slice(0, start) +
      token +
      formState.messageTemplate.slice(end);

    onCommitFormState((prev) => ({ ...prev, messageTemplate: next }));
    requestAnimationFrame(() => {
      el.focus();
      const cursor = start + token.length;
      el.setSelectionRange(cursor, cursor);
    });
  };

  return (
    <div className="mx-auto max-w-2xl min-w-0 space-y-5">
      {/* 1. WhatsApp Line (Channel + Non-Clipping Dial Code & Number) */}
        <div className="@container space-y-3 rounded-xl border border-border/60 bg-card/50 p-4">
          <div className="space-y-0.5">
            <Label htmlFor="rotator-company-phone" className="text-sm font-semibold">
              WhatsApp Line
            </Label>
            <p className="text-xs text-muted-foreground">
              Customers tap your link or scan your QR code to message this number.
            </p>
          </div>

          <div className="space-y-2.5">
            <Select
              value={formState.companyChannelId}
              onValueChange={(val) => {
                const chPhone =
                  val !== "custom" ? channelPhoneMap.get(val) : undefined;
                if (chPhone) {
                  onDialCodeChange(splitPhoneNumber(chPhone, "62").dialCode);
                }
                onCommitFormState((prev) => ({
                  ...prev,
                  companyChannelId: val,
                  ...(chPhone ? { companyPhone: chPhone } : {}),
                }));
              }}
            >
              <SelectTrigger className="w-full min-w-0 bg-background">
                <SelectValue placeholder="Select WhatsApp channel" />
              </SelectTrigger>
              <SelectContent>
                {channels.map((ch) => (
                  <SelectItem key={ch._id} value={ch._id}>
                    {ch.label}
                    {ch.phoneNumber ? ` (${ch.phoneNumber})` : ""}
                  </SelectItem>
                ))}
                <SelectItem value="custom">Custom Number</SelectItem>
              </SelectContent>
            </Select>

            <div className="flex flex-wrap items-center gap-2 @[380px]:flex-nowrap">
              <Select
                value={dialCode}
                onValueChange={(nextCode) => {
                  onDialCodeChange(nextCode);
                  const combined = combinePhoneNumber(
                    nextCode,
                    displayedLocalPhone,
                  );
                  onCommitFormState((prev) => ({
                    ...prev,
                    companyChannelId: "custom",
                    companyPhone: combined,
                  }));
                }}
              >
                <SelectTrigger className="w-auto min-w-[96px] shrink-0 bg-background text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {COUNTRY_DIAL_CODES.map((c) => (
                    <SelectItem key={c.code} value={c.code}>
                      {c.label}
                    </SelectItem>
                  ))}
                  <SelectItem value="custom">Other</SelectItem>
                </SelectContent>
              </Select>
              <Input
                id="rotator-company-phone"
                value={
                  formState.companyChannelId !== "custom"
                    ? splitPhoneNumber(destinationPhonePreview, dialCode)
                        .localDigits
                    : displayedLocalPhone
                }
                onChange={(e) => {
                  const combined = combinePhoneNumber(dialCode, e.target.value);
                  onUpdateFormState((prev) => ({
                    ...prev,
                    companyChannelId: "custom",
                    companyPhone: combined,
                  }));
                }}
                placeholder="811 1000 888"
                className="min-w-[140px] flex-1 bg-background font-mono text-xs"
              />
            </div>

            <p className="text-[11px] text-muted-foreground">
              Leading zero &amp; dashes are cleaned automatically.
            </p>
          </div>
        </div>

        {/* 3. Pre-filled Message */}
        <div className="space-y-3 rounded-xl border border-border/60 bg-card/50 p-4">
          <div className="space-y-0.5">
            <Label htmlFor="rotator-template" className="text-sm font-semibold">
              Pre-filled Message
            </Label>
            <p className="text-xs text-muted-foreground">
              Appears in your customer&apos;s WhatsApp box so they can message you with one tap.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {STARTER_MESSAGE_CHIPS.map((chip) => {
              const active = formState.messageTemplate === chip.text;
              return (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() =>
                    onCommitFormState((prev) => ({
                      ...prev,
                      messageTemplate: chip.text,
                    }))
                  }
                  className={cn(
                    "cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors",
                    active
                      ? "border-primary/50 bg-primary/10 text-foreground shadow-[inset_2px_0_0_var(--primary)]"
                      : "border-border/50 bg-background/80 text-muted-foreground hover:bg-foreground/5 hover:text-foreground",
                  )}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>

          <Textarea
            ref={templateRef}
            id="rotator-template"
            value={formState.messageTemplate}
            onChange={(e) =>
              onUpdateFormState((prev) => ({
                ...prev,
                messageTemplate: e.target.value,
              }))
            }
            rows={3}
            placeholder="Hi! I'd like to ask about your products and pricing."
            className="rounded-xl border-border/60 bg-background focus-visible:border-primary/60"
          />

          <div>
            <button
              type="button"
              onClick={onToggleDynamicTags}
              className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground"
            >
              <span>+ Dynamic tag</span>
              {showDynamicTags ? (
                <ChevronDown className="size-3" />
              ) : (
                <ChevronRight className="size-3" />
              )}
            </button>

            {showDynamicTags && (
              <div className="mt-2 flex flex-wrap gap-1.5 rounded-lg border border-border/60 bg-muted/20 p-2.5">
                {TEMPLATE_VARIABLES.map((v) => (
                  <Button
                    key={v.token}
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-6 cursor-pointer px-2 font-mono text-[10px]"
                    onClick={() => handleInsertVariable(v.token)}
                    title={`Insert ${v.label}`}
                  >
                    + {v.label}
                  </Button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Collapsed Advanced Disclosure: Short URL, Tracking & HTML */}
        <div className="rounded-xl border border-border/60 bg-card/50">
          <button
            type="button"
            aria-expanded={showAdvancedDrawer}
            onClick={onToggleAdvancedDrawer}
            className="flex w-full cursor-pointer items-center justify-between gap-2 px-4 py-3 text-left text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <span className="inline-flex items-center gap-2">
              <SlidersHorizontal className="size-3.5 text-primary" />
              <span>Advanced (Short URL, Tracking &amp; HTML)</span>
            </span>
            {showAdvancedDrawer ? (
              <ChevronDown className="size-4 shrink-0" />
            ) : (
              <ChevronRight className="size-4 shrink-0" />
            )}
          </button>

          {showAdvancedDrawer && (
            <div className="space-y-5 border-t border-border/60 p-4">
              {/* Custom Short URL Slug */}
              <div className="min-w-0 space-y-1.5">
                <Label htmlFor="rotator-slug" className="text-xs font-semibold">
                  Custom Short Link URL
                </Label>
                <div className="flex min-w-0 items-center rounded-md border bg-background pl-2.5 focus-within:border-primary/60">
                  <span className="shrink-0 font-mono text-xs text-muted-foreground">
                    /wa/
                  </span>
                  <Input
                    id="rotator-slug"
                    value={formState.slug}
                    onChange={(e) => {
                      onSlugManualEdit();
                      onUpdateFormState((prev) => ({
                        ...prev,
                        slug: e.target.value,
                      }));
                    }}
                    placeholder="sales-team"
                    className="min-w-0 border-0 bg-transparent font-mono text-xs shadow-none focus-visible:ring-0"
                  />
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Full link: <span className="font-mono">{directPublicUrl}</span>
                </p>
              </div>

              {/* Campaign & Pixel Tracking */}
              <div className="space-y-2 border-t border-border/60 pt-4">
                <p className="text-xs font-semibold">
                  Tracking &amp; Campaign Tag
                </p>
                <UnifiedTrackingPanel
                  mode="rotator"
                  value={formState.tracking}
                  onChange={(updater) =>
                    onCommitFormState((prev) => ({
                      ...prev,
                      tracking: updater(prev.tracking),
                    }))
                  }
                />
              </div>

              {/* Embed HTML Snippet */}
              <div className="space-y-2 border-t border-border/60 pt-4">
                <p className="text-xs font-semibold">Embed HTML Link</p>
                <p className="text-[11px] text-muted-foreground">
                  Paste this snippet into any webpage button or email signature.
                </p>
                <pre className="w-full max-w-full overflow-x-auto rounded-lg border bg-background p-2.5 font-mono text-[10.5px] leading-relaxed text-foreground">
                  {htmlLinkSnippet}
                </pre>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={onCopyHtml}
                  className="h-7 cursor-pointer gap-1.5 rounded-lg px-2.5 text-xs"
                >
                  <Copy className="size-3" />
                  <span>Copy HTML Link</span>
                </Button>
              </div>
            </div>
          )}
        </div>
    </div>
  );
}
