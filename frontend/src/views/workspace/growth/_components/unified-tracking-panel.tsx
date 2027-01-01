import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  Activity,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  MousePointerClick,
  Plus,
  ScanEye,
  X,
} from "lucide-react";
import type { EditableTrackingState } from "./form-studio-types";

const META_EVENTS = ["PageView", "ViewContent", "Lead", "CompleteRegistration", "Contact"];
const TIKTOK_EVENTS = ["ViewContent", "SubmitForm", "CompleteRegistration", "Contact"];

const META_PIXEL_RE = /^\d{5,25}$/;
const GTM_CONTAINER_RE = /^GTM-[A-Z0-9]{4,16}$/;
const TIKTOK_PIXEL_RE = /^[A-Za-z0-9_-]{6,32}$/;

/** Simple-mode conversion choices and their matching TikTok standard event. */
const CONVERSION_PRESETS: {
  value: string;
  label: string;
  hint: string;
  tiktok: string;
}[] = [
  {
    value: "Lead",
    label: "Lead (recommended)",
    hint: "Best for lead forms & WhatsApp enquiries — optimizes ads for real prospects.",
    tiktok: "SubmitForm",
  },
  {
    value: "Contact",
    label: "Contact",
    hint: "Use when the visitor is reaching out directly (e.g. chat / call).",
    tiktok: "Contact",
  },
  {
    value: "CompleteRegistration",
    label: "Complete Registration",
    hint: "Use for event, webinar, or account sign-ups.",
    tiktok: "CompleteRegistration",
  },
];

function isDefaultEventSetup(v: EditableTrackingState): boolean {
  const openOk =
    v.openMetaEvents.length === 0 ||
    (v.openMetaEvents.length === 1 && v.openMetaEvents[0] === "PageView");
  const convertOk = v.convertMetaEvents.length <= 1;
  const ttOpenOk = v.openTiktokEvents.length === 0;
  const ttConvertOk = v.convertTiktokEvents.length <= 1;
  const hasGtm = v.gtmContainerIds.length > 0;
  const gtmOk = !hasGtm || (v.openGtmEnabled && v.convertGtmEnabled);
  return openOk && convertOk && ttOpenOk && ttConvertOk && gtmOk;
}

function TagIdInput({
  id,
  values,
  onChange,
  placeholder,
  validate,
  normalize,
}: {
  id: string;
  values: string[];
  onChange: (next: string[]) => void;
  placeholder: string;
  validate: (val: string) => string | null;
  normalize?: (val: string) => string;
}) {
  const [inputValue, setInputValue] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const commitValue = (raw: string) => {
    const trimmed = normalize ? normalize(raw.trim()) : raw.trim();
    if (!trimmed) return;
    const err = validate(trimmed);
    if (err) {
      setErrorMsg(err);
      return;
    }
    setErrorMsg(null);
    if (!values.includes(trimmed)) {
      onChange([...values, trimmed]);
    }
    setInputValue("");
  };

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-1.5 rounded-md border bg-background px-2 py-1.5 focus-within:ring-1 focus-within:ring-ring">
        {values.map((tag) => (
          <Badge
            key={tag}
            variant="secondary"
            className="gap-1 bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] text-emerald-700 dark:text-emerald-300"
          >
            <span>{tag}</span>
            <button
              type="button"
              onClick={() => onChange(values.filter((v) => v !== tag))}
              className="cursor-pointer rounded-full opacity-70 hover:opacity-100"
              aria-label={`Remove ${tag}`}
            >
              <X className="size-3" />
            </button>
          </Badge>
        ))}
        <div className="flex min-w-[160px] flex-1 items-center gap-1">
          <Input
            id={id}
            value={inputValue}
            onChange={(e) => {
              setInputValue(e.target.value);
              if (errorMsg) setErrorMsg(null);
            }}
            onBlur={() => {
              if (inputValue.trim()) commitValue(inputValue);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === ",") {
                e.preventDefault();
                commitValue(inputValue);
              } else if (e.key === "Backspace" && !inputValue && values.length > 0) {
                onChange(values.slice(0, -1));
              }
            }}
            placeholder={placeholder}
            className="h-7 border-0 bg-transparent px-1 text-xs shadow-none focus-visible:ring-0"
          />
          {inputValue.trim() && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-6 cursor-pointer px-1.5 text-[11px]"
              onClick={() => commitValue(inputValue)}
            >
              <Plus className="mr-0.5 size-3" />
              Add
            </Button>
          )}
        </div>
      </div>
      {errorMsg && <p className="text-[11px] text-destructive">{errorMsg}</p>}
    </div>
  );
}

function EventCheckRow({
  options,
  selected,
  onChange,
  idPrefix,
}: {
  options: string[];
  selected: string[];
  onChange: (next: string[]) => void;
  idPrefix: string;
}) {
  const toggle = (ev: string, checked: boolean) => {
    if (checked) {
      if (!selected.includes(ev)) onChange([...selected, ev]);
    } else {
      onChange(selected.filter((s) => s !== ev));
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2 pt-1">
      {options.map((ev) => {
        const checkboxId = `${idPrefix}-${ev}`;
        return (
          <label
            key={ev}
            htmlFor={checkboxId}
            className="flex cursor-pointer items-center gap-1.5 text-xs text-foreground"
          >
            <Checkbox
              id={checkboxId}
              checked={selected.includes(ev)}
              onCheckedChange={(v) => toggle(ev, v === true)}
            />
            <span>{ev}</span>
          </label>
        );
      })}
    </div>
  );
}

export function UnifiedTrackingPanel({
  mode,
  value,
  onChange,
}: {
  mode: "form" | "rotator";
  value: EditableTrackingState;
  onChange: (updater: (prev: EditableTrackingState) => EditableTrackingState) => void;
}) {
  const [showToken, setShowToken] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(() => !isDefaultEventSetup(value));

  const gtmConvertEventName = mode === "form" ? "generate_lead" : "wa_rotator_click";
  const conversionMoment =
    mode === "form" ? "the lead form is submitted" : "the visitor clicks WhatsApp";

  const currentConversion = value.convertMetaEvents[0] ?? value.triggerEvent ?? "Lead";
  const selectedPreset = CONVERSION_PRESETS.find((p) => p.value === currentConversion);

  const hasMeta = value.metaPixelIds.length > 0;
  const hasGtm = value.gtmContainerIds.length > 0;
  const hasTiktok = value.tiktokPixelIds.length > 0;
  const hasAnyTag = hasMeta || hasGtm || hasTiktok;

  const applyConversionPreset = (eventName: string) => {
    const preset = CONVERSION_PRESETS.find((p) => p.value === eventName);
    onChange((prev) => ({
      ...prev,
      triggerEvent: eventName,
      convertMetaEvents: [eventName],
      convertTiktokEvents: [preset?.tiktok ?? "SubmitForm"],
    }));
  };

  const resetToRecommended = () => {
    onChange((prev) => ({
      ...prev,
      openMetaEvents: ["PageView"],
      openGtmEnabled: true,
      openTiktokEvents: [],
      triggerEvent: "Lead",
      convertMetaEvents: ["Lead"],
      convertGtmEnabled: true,
      convertTiktokEvents: ["SubmitForm"],
    }));
  };

  return (
    <div className="space-y-4">
      {/* Master Enable Header */}
      <div className="flex items-center justify-between gap-3 rounded-lg border bg-card px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div className="flex size-8 items-center justify-center rounded-md bg-emerald-500/10 text-emerald-500">
            <Activity className="size-4" />
          </div>
          <div>
            <p className="text-sm font-semibold">Conversion Tracking</p>
            <p className="text-xs text-muted-foreground">
              Meta Pixel, Server CAPI, Google Tag Manager &amp; TikTok Pixel
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">
            {value.enabled ? "Active" : "Inactive"}
          </span>
          <Switch
            id={`tracking-master-toggle-${mode}`}
            checked={value.enabled}
            onCheckedChange={(checked) =>
              onChange((prev) => ({ ...prev, enabled: checked }))
            }
            aria-label="Enable conversion tracking"
          />
        </div>
      </div>

      {/* Step 1: Pixel & Tag IDs (entered once) */}
      <div className="space-y-3.5 rounded-lg border bg-card p-4">
        <div>
          <h4 className="text-sm font-semibold">Your pixels &amp; tags</h4>
          <p className="text-xs text-muted-foreground">
            Paste each ID once. Leave any platform empty if you don&apos;t use it.
          </p>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`meta-ids-${mode}`} className="text-xs font-medium">
            Meta Pixel ID
          </Label>
          <TagIdInput
            id={`meta-ids-${mode}`}
            values={value.metaPixelIds}
            onChange={(next) =>
              onChange((prev) => ({
                ...prev,
                metaPixelIds: next,
                openMetaEvents:
                  prev.openMetaEvents.length > 0 ? prev.openMetaEvents : ["PageView"],
                convertMetaEvents:
                  prev.convertMetaEvents.length > 0
                    ? prev.convertMetaEvents
                    : [prev.triggerEvent || "Lead"],
              }))
            }
            placeholder="e.g. 123456789012345 — press Enter"
            validate={(v) =>
              META_PIXEL_RE.test(v) ? null : "Meta Pixel ID must be 5–25 digits."
            }
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`gtm-ids-${mode}`} className="text-xs font-medium">
            Google Tag Manager
          </Label>
          <TagIdInput
            id={`gtm-ids-${mode}`}
            values={value.gtmContainerIds}
            onChange={(next) => onChange((prev) => ({ ...prev, gtmContainerIds: next }))}
            placeholder="GTM-XXXXXXX — press Enter"
            normalize={(v) => v.toUpperCase()}
            validate={(v) =>
              GTM_CONTAINER_RE.test(v)
                ? null
                : "GTM Container ID must look like GTM-XXXXXXX."
            }
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`tt-ids-${mode}`} className="text-xs font-medium">
            TikTok Pixel ID
          </Label>
          <TagIdInput
            id={`tt-ids-${mode}`}
            values={value.tiktokPixelIds}
            onChange={(next) =>
              onChange((prev) => ({
                ...prev,
                tiktokPixelIds: next,
                convertTiktokEvents:
                  prev.convertTiktokEvents.length > 0
                    ? prev.convertTiktokEvents
                    : [
                        CONVERSION_PRESETS.find(
                          (p) => p.value === (prev.convertMetaEvents[0] ?? "Lead"),
                        )?.tiktok ?? "SubmitForm",
                      ],
              }))
            }
            placeholder="e.g. C4ABCDEF12345 — press Enter"
            validate={(v) =>
              TIKTOK_PIXEL_RE.test(v)
                ? null
                : "TikTok Pixel ID must be 6–32 letters/digits."
            }
          />
        </div>
      </div>

      {/* Step 2: Conversion event + plain-English summary */}
      <div className="space-y-3.5 rounded-lg border bg-card p-4">
        <div>
          <h4 className="text-sm font-semibold">What counts as a conversion?</h4>
          <p className="text-xs text-muted-foreground">
            Sent once when {conversionMoment}. Your ads learn from this signal.
          </p>
        </div>

        <div className="space-y-1">
          <Select
            value={selectedPreset ? currentConversion : "__custom__"}
            onValueChange={(v) => {
              if (v === "__custom__") return;
              applyConversionPreset(v);
            }}
          >
            <SelectTrigger className="h-8 text-xs" aria-label="Conversion event">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CONVERSION_PRESETS.map((p) => (
                <SelectItem key={p.value} value={p.value}>
                  {p.label}
                </SelectItem>
              ))}
              {!selectedPreset && (
                <SelectItem value="__custom__" disabled>
                  Custom (set in Advanced)
                </SelectItem>
              )}
            </SelectContent>
          </Select>
          <p className="text-[11px] text-muted-foreground">
            {selectedPreset?.hint ??
              "You're using a custom event mix — open Advanced below to review it."}
          </p>
        </div>

        {/* Automatic behavior summary */}
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="space-y-1.5 rounded-md border bg-muted/20 p-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              <ScanEye className="size-3.5 text-sky-500" />
              <span>When the page opens</span>
            </div>
            {hasAnyTag ? (
              <ul className="space-y-0.5 text-[11px] text-muted-foreground">
                {hasMeta && (
                  <li>
                    Meta: <code>{(value.openMetaEvents.length ? value.openMetaEvents : ["PageView"]).join(", ")}</code>
                  </li>
                )}
                {hasGtm && value.openGtmEnabled && (
                  <li>
                    GTM: <code>landing_view</code>
                  </li>
                )}
                {hasTiktok && (
                  <li>
                    TikTok: <code>{["PageView", ...value.openTiktokEvents].join(", ")}</code>
                  </li>
                )}
              </ul>
            ) : (
              <p className="text-[11px] text-muted-foreground">Add a pixel or tag above.</p>
            )}
          </div>

          <div className="space-y-1.5 rounded-md border bg-muted/20 p-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              <MousePointerClick className="size-3.5 text-emerald-500" />
              <span>{mode === "form" ? "When submitted" : "When WhatsApp is clicked"}</span>
            </div>
            {hasAnyTag ? (
              <ul className="space-y-0.5 text-[11px] text-muted-foreground">
                {hasMeta && (
                  <li>
                    Meta: <code>{(value.convertMetaEvents.length ? value.convertMetaEvents : [currentConversion]).join(", ")}</code>
                  </li>
                )}
                {hasGtm && value.convertGtmEnabled && (
                  <li>
                    GTM: <code>{gtmConvertEventName}</code>
                  </li>
                )}
                {hasTiktok && (
                  <li>
                    TikTok: <code>{(value.convertTiktokEvents.length ? value.convertTiktokEvents : ["SubmitForm"]).join(", ")}</code>
                  </li>
                )}
              </ul>
            ) : (
              <p className="text-[11px] text-muted-foreground">Add a pixel or tag above.</p>
            )}
          </div>
        </div>

        {/* Advanced event customization */}
        <div className="rounded-md border">
          <button
            type="button"
            onClick={() => setAdvancedOpen((o) => !o)}
            className="flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left text-xs font-medium"
            aria-expanded={advancedOpen}
          >
            <span>Customize events (Advanced)</span>
            {advancedOpen ? (
              <ChevronUp className="size-3.5 text-muted-foreground" />
            ) : (
              <ChevronDown className="size-3.5 text-muted-foreground" />
            )}
          </button>

          {advancedOpen && (
            <div className="space-y-4 border-t p-3">
              <p className="text-[11px] text-muted-foreground">
                Only change these if your ads specialist asks. Firing several conversion events at once can double-count leads.
              </p>

              <div className="space-y-2">
                <p className="text-xs font-semibold">When the page opens</p>
                <div className="space-y-1">
                  <Label className="text-[11px] text-muted-foreground">Meta events</Label>
                  <EventCheckRow
                    idPrefix={`adv-open-meta-${mode}`}
                    options={META_EVENTS}
                    selected={value.openMetaEvents}
                    onChange={(next) => onChange((prev) => ({ ...prev, openMetaEvents: next }))}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px] text-muted-foreground">TikTok extra events</Label>
                  <EventCheckRow
                    idPrefix={`adv-open-tt-${mode}`}
                    options={TIKTOK_EVENTS}
                    selected={value.openTiktokEvents}
                    onChange={(next) => onChange((prev) => ({ ...prev, openTiktokEvents: next }))}
                  />
                </div>
                <label className="flex cursor-pointer items-center gap-1.5 text-xs">
                  <Checkbox
                    checked={value.openGtmEnabled}
                    onCheckedChange={(v) =>
                      onChange((prev) => ({ ...prev, openGtmEnabled: v === true }))
                    }
                  />
                  <span>
                    Push GTM <code>landing_view</code>
                  </span>
                </label>
              </div>

              <div className="space-y-2 border-t pt-3">
                <p className="text-xs font-semibold">
                  {mode === "form" ? "When submitted" : "When WhatsApp is clicked"}
                </p>
                <div className="space-y-1">
                  <Label className="text-[11px] text-muted-foreground">Meta events</Label>
                  <EventCheckRow
                    idPrefix={`adv-conv-meta-${mode}`}
                    options={META_EVENTS}
                    selected={value.convertMetaEvents}
                    onChange={(next) =>
                      onChange((prev) => ({
                        ...prev,
                        convertMetaEvents: next,
                        triggerEvent: next[0] ?? prev.triggerEvent ?? "Lead",
                      }))
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px] text-muted-foreground">TikTok events</Label>
                  <EventCheckRow
                    idPrefix={`adv-conv-tt-${mode}`}
                    options={TIKTOK_EVENTS}
                    selected={value.convertTiktokEvents}
                    onChange={(next) =>
                      onChange((prev) => ({ ...prev, convertTiktokEvents: next }))
                    }
                  />
                </div>
                <label className="flex cursor-pointer items-center gap-1.5 text-xs">
                  <Checkbox
                    checked={value.convertGtmEnabled}
                    onCheckedChange={(v) =>
                      onChange((prev) => ({ ...prev, convertGtmEnabled: v === true }))
                    }
                  />
                  <span>
                    Push GTM <code>{gtmConvertEventName}</code>
                  </span>
                </label>
              </div>

              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 cursor-pointer text-xs"
                onClick={resetToRecommended}
              >
                Reset to recommended
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Step 3: Server-Side Meta CAPI */}
      <div className="space-y-3 rounded-lg border bg-card p-4">
        <div>
          <h4 className="text-sm font-semibold">Meta Conversions API (optional)</h4>
          <p className="text-xs text-muted-foreground">
            Also sends the conversion from our server, so ad blockers don&apos;t hide it. Meta automatically removes duplicates.
          </p>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`capi-token-${mode}`} className="text-xs font-medium">
            Meta Access Token (CAPI)
          </Label>
          <div className="flex items-center gap-1.5">
            <Input
              id={`capi-token-${mode}`}
              type={showToken ? "text" : "password"}
              value={value.metaAccessToken}
              onChange={(e) =>
                onChange((prev) => ({ ...prev, metaAccessToken: e.target.value }))
              }
              placeholder={
                value.hasMetaAccessToken
                  ? "•••••••••••• (leave empty to keep existing token)"
                  : "EAAG..."
              }
              className="h-8 font-mono text-xs"
              autoComplete="off"
            />
            <Button
              type="button"
              size="icon"
              variant="outline"
              className="size-8 shrink-0 cursor-pointer"
              onClick={() => setShowToken((s) => !s)}
              aria-label={showToken ? "Hide access token" : "Show access token"}
            >
              {showToken ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
            </Button>
          </div>
          {value.hasMetaAccessToken && !value.metaAccessToken && (
            <p className="text-[11px] text-muted-foreground">
              A token is already saved securely on the server. Leave empty to keep it.
            </p>
          )}
          {!hasMeta && value.metaAccessToken.trim() && (
            <p className="text-[11px] text-amber-600 dark:text-amber-400">
              Add a Meta Pixel ID above — CAPI needs it to know where to send events.
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`capi-test-${mode}`} className="text-xs font-medium">
            Test Event Code
          </Label>
          <Input
            id={`capi-test-${mode}`}
            value={value.testEventCode}
            onChange={(e) =>
              onChange((prev) => ({ ...prev, testEventCode: e.target.value }))
            }
            placeholder="TEST9999 (optional, for Meta Events Manager testing)"
            className="h-8 font-mono text-xs"
          />
        </div>
      </div>
    </div>
  );
}
