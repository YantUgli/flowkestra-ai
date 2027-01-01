import { useEffect, useRef, useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Tabs as TabsPrimitive } from "radix-ui";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ChevronRight,
  Compass,
  Crown,
  Feather,
  Mail,
  Moon,
  Plug,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  User,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { CONFIG_LIMITS } from "@/convex/lib/agent_config.ts";
import { COMPANY_INDUSTRY_OPTIONS, getCompanyIndustryLabel } from "@/convex/lib/company_context.ts";
import type { WorkspaceDefaults } from "@/convex/lib/workspace_settings.ts";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { Slider } from "@/components/ui/slider.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group.tsx";
import { ConfirmDeleteButton, ConfirmDeleteDialog } from "@/components/confirm-delete.tsx";
import BusinessScanModal from "@/components/business-scan-modal.tsx";
import { useOptionalGiaPopup } from "@/components/gia-guided-popup/use-gia-popup.ts";
import { getErrorMessage } from "@/lib/errors.ts";
import { COMMON_CURRENCY_OPTIONS } from "@/lib/workspace-editions.ts";
import TopBar from "../../_components/top-bar.tsx";
import { useOptionalWorkspaceSession } from "../../_lib/workspace-session-context.tsx";
import BillingPage from "./billing/billing-page.tsx";
import { AuditsAndPrivacyTab } from "./governance/governance-page.tsx";
import MembersPage from "./members-page.tsx";
import MyPersonalMemoryCard from "./my-personal-memory-card.tsx";
import WhatsappSettingsTab from "./whatsapp/whatsapp-settings-tab.tsx";
import WorkspaceConnectionsCard from "./workspace-connections-card.tsx";
import WorkspaceDemoModeCard from "./workspace-demo-mode-card.tsx";
import WorkspaceModulesCard from "./workspace-modules-card.tsx";

const MODELS = [
  { value: "lite", label: "Light", icon: Feather, note: "Fast, everyday speed" },
  { value: "pro", label: "Pro", icon: Crown, note: "Deeper thinking for complex work" },
] as const;

function DefaultsForm({
  workspaceId,
  initial,
}: {
  workspaceId: Id<"workspaces">;
  initial: WorkspaceDefaults;
}) {
  const saveDefaults = useMutation(api.workspaces.saveDefaults);
  const [model, setModel] = useState<"lite" | "pro">(initial.defaultModel);
  const [maxRunsPerDay, setMaxRunsPerDay] = useState(initial.defaultMaxRunsPerDay);
  const [maxStepsPerRun, setMaxStepsPerRun] = useState(initial.defaultMaxStepsPerRun);
  const [limitsOpen, setLimitsOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const dirty =
    model !== initial.defaultModel ||
    maxRunsPerDay !== initial.defaultMaxRunsPerDay ||
    maxStepsPerRun !== initial.defaultMaxStepsPerRun;

  const { runsPerDay, stepsPerRun } = CONFIG_LIMITS;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveDefaults({
        workspaceId,
        defaultModel: model,
        defaultMaxRunsPerDay: maxRunsPerDay,
        defaultMaxStepsPerRun: maxStepsPerRun,
      });
      toast.success("Company agent defaults saved");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not save company defaults"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-5 rounded-xl border bg-card p-6">
      <div>
        <h2 className="text-base font-semibold">Company Agent Defaults</h2>
        <p className="pt-1 text-xs text-muted-foreground">
          Applied to every newly created agent and any existing agent set to inherit company defaults.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Label>Default AI Speed</Label>
        <ToggleGroup
          type="single"
          size="sm"
          value={model}
          onValueChange={(v) => (v === "lite" || v === "pro") && setModel(v)}
          className="rounded-md border"
        >
          {MODELS.map((m) => (
            <ToggleGroupItem
              key={m.value}
              value={m.value}
              className="cursor-pointer gap-1.5 px-3 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
            >
              <m.icon className="size-3.5" />
              {m.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <span className="text-xs text-muted-foreground">
          {MODELS.find((m) => m.value === model)?.note}
        </span>
      </div>

      <Collapsible open={limitsOpen} onOpenChange={setLimitsOpen} className="border-t pt-4">
        <CollapsibleTrigger asChild>
          <button
            type="button"
            className="group flex w-full cursor-pointer items-center justify-between gap-2 rounded-md py-1 text-left text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <span className="inline-flex items-center gap-1.5">
              <ChevronRight
                className={`size-3.5 transition-transform ${
                  limitsOpen ? "rotate-90 text-foreground" : "text-muted-foreground/80"
                }`}
              />
              <span>Advanced run limits</span>
            </span>
            {!limitsOpen && (
              <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-[11px] font-normal tabular-nums text-muted-foreground">
                {maxRunsPerDay} runs/day · {maxStepsPerRun} steps
              </span>
            )}
          </button>
        </CollapsibleTrigger>
        <CollapsibleContent className="space-y-5 pt-4">
          <div className="space-y-2.5">
            <div className="flex items-baseline justify-between">
              <Label htmlFor="default-runs-per-day">Default runs per day</Label>
              <span className="font-mono text-sm tabular-nums">
                {maxRunsPerDay} <span className="text-muted-foreground">runs</span>
              </span>
            </div>
            <Slider
              id="default-runs-per-day"
              aria-label="Default runs per day"
              min={runsPerDay.min}
              max={runsPerDay.max}
              step={10}
              value={[maxRunsPerDay]}
              onValueChange={([v]) => v !== undefined && setMaxRunsPerDay(Math.max(runsPerDay.min, v))}
            />
          </div>

          <div className="space-y-2.5">
            <div className="flex items-baseline justify-between">
              <Label htmlFor="default-steps-per-run">Default steps per run</Label>
              <span className="font-mono text-sm tabular-nums">
                {maxStepsPerRun} <span className="text-muted-foreground">steps</span>
              </span>
            </div>
            <Slider
              id="default-steps-per-run"
              aria-label="Default steps per run"
              min={stepsPerRun.min}
              max={stepsPerRun.max}
              step={1}
              value={[maxStepsPerRun]}
              onValueChange={([v]) => v !== undefined && setMaxStepsPerRun(v)}
            />
          </div>
        </CollapsibleContent>
      </Collapsible>

      <div className="flex items-center justify-end border-t pt-4">
        <Button type="submit" size="sm" disabled={!dirty || saving} className="cursor-pointer">
          {saving && <Spinner />}
          Save defaults
        </Button>
      </div>
    </form>
  );
}

function MyProfileCard({ workspaceId }: { workspaceId: Id<"workspaces"> }) {
  const user = useQuery(api.users.getCurrentUser);
  const membership = useQuery(api.members.getMyMembership, { workspaceId });
  const setDisplayName = useMutation(api.users.setDisplayName);
  const updatePhoneNumber = useMutation(api.members.updatePhoneNumber);
  const requestEmailChange = useAction(api.users.requestEmailChange);
  const confirmEmailChange = useMutation(api.users.confirmEmailChange);
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [phoneDraft, setPhoneDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savingPhone, setSavingPhone] = useState(false);
  const [editingEmail, setEditingEmail] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [emailStep, setEmailStep] = useState<"enter" | "verify">("enter");
  const [emailCode, setEmailCode] = useState("");
  const [emailBusy, setEmailBusy] = useState(false);

  const currentName = user?.name ?? "";
  const value = nameDraft ?? currentName;
  const dirty = value.trim() !== currentName.trim() && value.trim().length > 0;

  const currentPhone = membership?.phoneNumber ?? "";
  const phoneValue = phoneDraft ?? currentPhone;
  const phoneDirty = phoneValue.replace(/\D/g, "") !== currentPhone.replace(/\D/g, "");
  const isViewer = membership?.role === "viewer";

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!value.trim()) return;
    setSaving(true);
    try {
      await setDisplayName({ name: value.trim() });
      setNameDraft(null);
      toast.success("Display name updated");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not update display name"));
    } finally {
      setSaving(false);
    }
  };

  const handleSavePhone = async () => {
    setSavingPhone(true);
    try {
      await updatePhoneNumber({ workspaceId, phoneNumber: phoneValue });
      setPhoneDraft(null);
      toast.success(phoneValue.trim() ? "WhatsApp number saved" : "WhatsApp number cleared");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not update WhatsApp number"));
    } finally {
      setSavingPhone(false);
    }
  };

  const handleRequestEmailCode = async () => {
    if (!newEmail.trim()) return;
    setEmailBusy(true);
    try {
      const res = await requestEmailChange({ newEmail: newEmail.trim() });
      setEmailStep("verify");
      toast.success(`Verification code sent to ${res.sentTo}`);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not send verification code"));
    } finally {
      setEmailBusy(false);
    }
  };

  const handleConfirmEmail = async () => {
    if (!emailCode.trim()) return;
    setEmailBusy(true);
    try {
      const res = await confirmEmailChange({ code: emailCode.trim() });
      setEditingEmail(false);
      setNewEmail("");
      setEmailCode("");
      setEmailStep("enter");
      toast.success(`Login email updated to ${res.email}`);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not verify code"));
    } finally {
      setEmailBusy(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-4 rounded-xl border bg-card p-6">
      <div className="flex items-center gap-2">
        <User className="size-4 text-primary" />
        <h2 className="text-base font-semibold">My Profile</h2>
      </div>
      <p className="text-xs text-muted-foreground">
        Your display name and WhatsApp number are used across the sidebar, Project Suites, and channel clearance.
      </p>
      {user === undefined ? (
        <Skeleton className="h-10 w-full" />
      ) : (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="my-display-name">Display name</Label>
              <div className="flex gap-2">
                <Input
                  id="my-display-name"
                  value={value}
                  maxLength={80}
                  placeholder="Your name"
                  onChange={(e) => setNameDraft(e.target.value)}
                  disabled={saving}
                />
                <Button type="submit" size="sm" disabled={!dirty || saving} className="cursor-pointer">
                  {saving ? <Spinner className="size-4" /> : "Save"}
                </Button>
              </div>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label>Account email</Label>
                {!editingEmail && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingEmail(true);
                      setEmailStep("enter");
                      setNewEmail("");
                      setEmailCode("");
                    }}
                    className="cursor-pointer text-xs font-medium text-primary hover:underline"
                  >
                    Change email
                  </button>
                )}
              </div>
              {!editingEmail ? (
                <Input value={user?.email ?? ""} disabled className="bg-muted/50" />
              ) : emailStep === "enter" ? (
                <div className="space-y-2 rounded-lg border bg-muted/20 p-3">
                  <div className="flex flex-wrap gap-2">
                    <Input
                      type="email"
                      value={newEmail}
                      placeholder="new@yourcompany.com"
                      onChange={(e) => setNewEmail(e.target.value)}
                      disabled={emailBusy}
                      className="min-w-0 w-full flex-1"
                    />
                    <Button
                      type="button"
                      size="sm"
                      disabled={!newEmail.trim() || emailBusy}
                      onClick={() => void handleRequestEmailCode()}
                      className="cursor-pointer gap-1"
                    >
                      {emailBusy ? <Spinner className="size-3.5" /> : <Mail className="size-3.5" />}
                      Send Code
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={emailBusy}
                      onClick={() => setEditingEmail(false)}
                      className="cursor-pointer"
                    >
                      Cancel
                    </Button>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    We&apos;ll send a 6-digit code to verify your new email. Your workspaces, billing plan, and AI credits stay intact.
                  </p>
                </div>
              ) : (
                <div className="space-y-2 rounded-lg border bg-muted/20 p-3">
                  <div className="flex flex-wrap gap-2">
                    <Input
                      value={emailCode}
                      maxLength={6}
                      placeholder="6-digit code"
                      onChange={(e) => setEmailCode(e.target.value)}
                      disabled={emailBusy}
                      className="min-w-0 w-full flex-1"
                    />
                    <Button
                      type="button"
                      size="sm"
                      disabled={emailCode.trim().length < 6 || emailBusy}
                      onClick={() => void handleConfirmEmail()}
                      className="cursor-pointer"
                    >
                      {emailBusy ? <Spinner className="size-3.5" /> : "Verify & Switch"}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={emailBusy}
                      onClick={() => setEditingEmail(false)}
                      className="cursor-pointer"
                    >
                      Cancel
                    </Button>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Enter the 6-digit code sent to <span className="font-medium text-foreground">{newEmail.trim()}</span>.
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="space-y-1.5 border-t pt-4">
            <Label htmlFor="my-whatsapp-phone">My WhatsApp Number (for Internal Channel Clearance)</Label>
            <div className="flex max-w-md gap-2">
              <Input
                id="my-whatsapp-phone"
                value={phoneValue}
                maxLength={24}
                placeholder="e.g. 6281234567890"
                onChange={(e) => setPhoneDraft(e.target.value)}
                disabled={savingPhone || isViewer}
              />
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={!phoneDirty || savingPhone || isViewer}
                onClick={() => void handleSavePhone()}
                className="cursor-pointer"
              >
                {savingPhone ? <Spinner className="size-4" /> : "Save"}
              </Button>
            </div>
            <p className="text-[11px] text-muted-foreground">
              {isViewer
                ? "Guest / Viewer accounts always stay External on communication channels."
                : "When you text your company's agents from this number on WhatsApp, they automatically recognize you as a teammate."}
            </p>
          </div>
        </div>
      )}
    </form>
  );
}

export function PersonalSettingsPage() {
  const { workspaceId } = useParams();
  const wsId = workspaceId as Id<"workspaces">;

  return (
    <div className="flex h-full flex-col">
      <TopBar title="Personal Settings" />
      <div className="flex-1 overflow-auto">
        <div className="mx-auto max-w-3xl space-y-6 px-4 py-8 md:px-8">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight">Personal Settings</h1>
            <p className="pt-1 text-sm text-muted-foreground">
              Manage your display name, WhatsApp clearance number, and private AI style preferences.
            </p>
          </div>
          <MyProfileCard workspaceId={wsId} />
          <MyPersonalMemoryCard workspaceId={wsId} />
        </div>
      </div>
    </div>
  );
}

type LogoVariant = "light" | "dark";

function SquareLogoTile({
  variant,
  url,
  companyName,
  accentColor,
  canEdit,
  uploading,
  onSelectFile,
  onRemove,
}: {
  variant: LogoVariant;
  url: string;
  companyName: string;
  accentColor: string;
  canEdit: boolean;
  uploading: boolean;
  onSelectFile: (file: File) => void;
  onRemove: () => Promise<unknown>;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const isDarkTile = variant === "dark";

  return (
    <div className="flex items-center gap-3 rounded-lg border bg-muted/20 p-3">
      <div
        className={
          isDarkTile
            ? "flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-zinc-700 bg-zinc-900 p-1.5"
            : "flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5"
        }
      >
        {url ? (
          <img
            src={url}
            alt={`${companyName || "Company"} ${variant} background logo`}
            className="h-full w-full object-contain"
          />
        ) : (
          <span
            className="flex size-10 items-center justify-center rounded-lg text-sm font-bold text-white"
            style={{ backgroundColor: accentColor || "#2563eb" }}
          >
            {(companyName || "C").slice(0, 1).toUpperCase()}
          </span>
        )}
      </div>

      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex items-center gap-1.5 text-xs font-medium">
          {isDarkTile ? <Moon className="size-3.5 text-indigo-400" /> : <Sun className="size-3.5 text-amber-500" />}
          <span>{isDarkTile ? "Dark Background Logo" : "Light Background Logo"}</span>
        </div>
        <p className="text-[11px] text-muted-foreground">
          {isDarkTile
            ? "Square JPEG, PNG, WebP, or SVG for dark sidebars."
            : "Square JPEG, PNG, WebP, or SVG for A4 PDFs & light mode."}
        </p>
        {canEdit && (
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            <input
              ref={inputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) onSelectFile(file);
              }}
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={uploading}
              onClick={() => inputRef.current?.click()}
              className="h-7 cursor-pointer gap-1 px-2.5 text-[11px]"
            >
              {uploading ? <Spinner className="size-3" /> : <Upload className="size-3" />}
              {url ? "Replace" : "Upload"}
            </Button>
            {url && (
              <ConfirmDeleteButton
                itemName={isDarkTile ? "dark background logo" : "light background logo"}
                itemType="company logo"
                ariaLabel={`Remove ${variant} logo`}
                onConfirm={onRemove}
                className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md px-2 text-[11px] text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
              >
                <Trash2 className="size-3" />
                Remove
              </ConfirmDeleteButton>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function CompanyProfileCard({
  workspaceId,
  canEdit,
}: {
  workspaceId: Id<"workspaces">;
  canEdit: boolean;
}) {
  const identity = useQuery(api.workspaces.getBusinessIdentity, { workspaceId });
  const updateIdentity = useMutation(api.workspaces.updateBusinessIdentity);
  const generateLogoUploadUrl = useMutation(api.workspaces.generateLogoUploadUrl);

  const [draft, setDraft] = useState<{
    businessName?: string;
    industry?: string;
    customerType?: "b2c" | "b2b" | "both";
    defaultCurrency?: string;
    tagline?: string;
    accentColor?: string;
    website?: string;
    businessEmail?: string;
    businessWhatsapp?: string;
    address?: string;
    taxId?: string;
    signatureName?: string;
    signatureTitle?: string;
    bankDetails?: string;
  }>({});
  const [saving, setSaving] = useState(false);
  const [uploadingVariant, setUploadingVariant] = useState<LogoVariant | null>(null);

  if (identity === undefined) {
    return <Skeleton className="h-80 w-full" />;
  }
  if (!identity) return null;

  const businessName = draft.businessName ?? identity.businessName;
  const serverIndustryDisplay = (() => {
    const raw = (identity.industry ?? "").trim();
    if (!raw || raw.toLowerCase() === "blank") return "";
    const matched = COMPANY_INDUSTRY_OPTIONS.find((opt) => opt.value === raw.toLowerCase());
    return matched ? matched.label : getCompanyIndustryLabel(raw) || raw;
  })();
  const industry = draft.industry ?? serverIndustryDisplay;
  const customerType = draft.customerType ?? identity.customerType ?? "both";
  const defaultCurrency = draft.defaultCurrency ?? identity.defaultCurrency ?? "USD";
  const currencyKnown = COMMON_CURRENCY_OPTIONS.some((c) => c.code === defaultCurrency);
  const tagline = draft.tagline ?? identity.tagline;
  const accentColor = draft.accentColor ?? identity.accentColor;
  const website = draft.website ?? identity.website;
  const businessEmail = draft.businessEmail ?? identity.businessEmail;
  const businessWhatsapp = draft.businessWhatsapp ?? identity.businessWhatsapp;
  const address = draft.address ?? identity.address;
  const taxId = draft.taxId ?? identity.taxId;
  const signatureName = draft.signatureName ?? identity.signatureName;
  const signatureTitle = draft.signatureTitle ?? identity.signatureTitle;
  const bankDetails = draft.bankDetails ?? identity.bankDetails;

  const dirty = Object.keys(draft).some((k) => {
    const key = k as keyof typeof draft;
    if (key === "industry") {
      return (draft.industry ?? "").trim() !== serverIndustryDisplay;
    }
    return String(draft[key] ?? "").trim() !== String(identity[key] ?? "").trim();
  });

  const handleUploadLogo = async (variant: LogoVariant, file: File) => {
    if (!file.type.startsWith("image/")) {
      toast.error("Please choose an image file (PNG, JPEG, WebP, or SVG).");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Logo image must be under 5 MB.");
      return;
    }
    setUploadingVariant(variant);
    try {
      const uploadUrl = await generateLogoUploadUrl({ workspaceId });
      const res = await fetch(uploadUrl, {
        method: "POST",
        headers: { "Content-Type": file.type || "image/png" },
        body: file,
      });
      if (!res.ok) throw new Error("Upload failed");
      const { storageId } = (await res.json()) as { storageId: Id<"_storage"> };
      await updateIdentity({
        workspaceId,
        businessName: businessName.trim() || identity.businessName,
        ...(variant === "light" ? { logoLightStorageId: storageId } : { logoDarkStorageId: storageId }),
      });
      toast.success(
        variant === "light" ? "Light background logo updated" : "Dark background logo updated",
      );
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not upload company logo"));
    } finally {
      setUploadingVariant(null);
    }
  };

  const handleRemoveLogo = async (variant: LogoVariant) => {
    await updateIdentity({
      workspaceId,
      businessName: businessName.trim() || identity.businessName,
      ...(variant === "light" ? { clearLightLogo: true } : { clearDarkLogo: true }),
    });
    toast.success(variant === "light" ? "Light background logo removed" : "Dark background logo removed");
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!businessName.trim()) return;
    setSaving(true);
    try {
      await updateIdentity({
        workspaceId,
        businessName: businessName.trim(),
        industry,
        customerType,
        defaultCurrency,
        tagline: tagline.trim(),
        accentColor: accentColor.trim() || "#2563eb",
        website: website.trim(),
        businessEmail: businessEmail.trim(),
        businessWhatsapp: businessWhatsapp.trim(),
        address: address.trim(),
        taxId: taxId.trim(),
        signatureName: signatureName.trim(),
        signatureTitle: signatureTitle.trim(),
        bankDetails: bankDetails.trim(),
        syncBrandKit: true,
      });
      setDraft({});
      toast.success("Company Profile & Defaults saved — synced across CRM, Back Office & AI");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not update Company Profile"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={(e) => void handleSave(e)} className="space-y-5 rounded-xl border bg-card p-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <Building2 className="size-4 text-primary" />
            <h2 className="text-base font-semibold">Company Profile</h2>
          </div>
          <p className="pt-0.5 text-xs text-muted-foreground">
            Single source of truth for your sidebar branding, CRM, AI agents, and customer-facing Quotations &amp; Invoices.
          </p>
        </div>
        {!canEdit && (
          <span className="rounded-md border bg-muted/40 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
            Read-only (Owner / Admin only)
          </span>
        )}
      </div>

      {/* Square Company Logos for Light & Dark Backgrounds */}
      <div className="grid gap-3 sm:grid-cols-2">
        <SquareLogoTile
          variant="light"
          url={identity.logoLightUrl}
          companyName={businessName}
          accentColor={accentColor}
          canEdit={canEdit}
          uploading={uploadingVariant === "light"}
          onSelectFile={(file) => void handleUploadLogo("light", file)}
          onRemove={() => handleRemoveLogo("light")}
        />
        <SquareLogoTile
          variant="dark"
          url={identity.logoDarkUrl}
          companyName={businessName}
          accentColor={accentColor}
          canEdit={canEdit}
          uploading={uploadingVariant === "dark"}
          onSelectFile={(file) => void handleUploadLogo("dark", file)}
          onRemove={() => handleRemoveLogo("dark")}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="biz-identity-name">Business name</Label>
          <Input
            id="biz-identity-name"
            value={businessName}
            maxLength={60}
            placeholder="Your business name"
            disabled={!canEdit || saving}
            onChange={(e) => setDraft((d) => ({ ...d, businessName: e.target.value }))}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="biz-identity-tagline">Tagline / Subtitle</Label>
          <Input
            id="biz-identity-tagline"
            value={tagline}
            maxLength={180}
            placeholder="Packaging & Logistics Partner"
            disabled={!canEdit || saving}
            onChange={(e) => setDraft((d) => ({ ...d, tagline: e.target.value }))}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="biz-identity-email">Official business email</Label>
          <Input
            id="biz-identity-email"
            type="email"
            value={businessEmail}
            maxLength={120}
            placeholder="sales@yourcompany.com"
            disabled={!canEdit || saving}
            onChange={(e) => setDraft((d) => ({ ...d, businessEmail: e.target.value }))}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="biz-identity-wa">Business WhatsApp / Phone</Label>
          <Input
            id="biz-identity-wa"
            value={businessWhatsapp}
            maxLength={24}
            placeholder="e.g. 6281234567890"
            disabled={!canEdit || saving}
            onChange={(e) => setDraft((d) => ({ ...d, businessWhatsapp: e.target.value }))}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="biz-identity-website">Website</Label>
          <Input
            id="biz-identity-website"
            value={website}
            maxLength={160}
            placeholder="https://yourcompany.com"
            disabled={!canEdit || saving}
            onChange={(e) => setDraft((d) => ({ ...d, website: e.target.value }))}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Brand Accent Color</Label>
          <div className="flex items-center gap-2">
            <Input
              type="color"
              value={accentColor || "#2563eb"}
              disabled={!canEdit || saving}
              onChange={(e) => setDraft((d) => ({ ...d, accentColor: e.target.value }))}
              className="h-9 w-14 cursor-pointer p-1"
            />
            <Input
              value={accentColor || "#2563eb"}
              disabled={!canEdit || saving}
              onChange={(e) => setDraft((d) => ({ ...d, accentColor: e.target.value }))}
              className="font-mono text-xs"
            />
          </div>
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="biz-identity-address">Office address</Label>
          <Input
            id="biz-identity-address"
            value={address}
            maxLength={300}
            placeholder="Jl. Sudirman Kav. 10, Jakarta Selatan"
            disabled={!canEdit || saving}
            onChange={(e) => setDraft((d) => ({ ...d, address: e.target.value }))}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="biz-identity-tax">Tax ID / NPWP</Label>
          <Input
            id="biz-identity-tax"
            value={taxId}
            maxLength={80}
            placeholder="01.234.567.8-999.000"
            disabled={!canEdit || saving}
            onChange={(e) => setDraft((d) => ({ ...d, taxId: e.target.value }))}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Authorized signer name &amp; title</Label>
          <div className="grid grid-cols-2 gap-2">
            <Input
              value={signatureName}
              maxLength={100}
              placeholder="Rani Wijaya"
              disabled={!canEdit || saving}
              onChange={(e) => setDraft((d) => ({ ...d, signatureName: e.target.value }))}
            />
            <Input
              value={signatureTitle}
              maxLength={100}
              placeholder="Managing Director"
              disabled={!canEdit || saving}
              onChange={(e) => setDraft((d) => ({ ...d, signatureTitle: e.target.value }))}
            />
          </div>
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="biz-identity-bank">Customer payment / bank details (for Quotations &amp; Invoices)</Label>
          <Textarea
            id="biz-identity-bank"
            rows={2}
            value={bankDetails}
            maxLength={400}
            placeholder="Bank BCA · Acc: 123-456-7890 · a/n PT Harmoni Karya"
            disabled={!canEdit || saving}
            onChange={(e) => setDraft((d) => ({ ...d, bankDetails: e.target.value }))}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="biz-identity-industry">Business Type / Industry</Label>
          <Input
            id="biz-identity-industry"
            list="biz-identity-industry-suggestions"
            value={industry}
            maxLength={80}
            placeholder="e.g., Corporate & Professional Training"
            disabled={!canEdit || saving}
            onChange={(e) => setDraft((d) => ({ ...d, industry: e.target.value }))}
          />
          <datalist id="biz-identity-industry-suggestions">
            {COMPANY_INDUSTRY_OPTIONS.filter((opt) => opt.value !== "blank").map((opt) => (
              <option key={opt.value} value={opt.label} />
            ))}
          </datalist>
          <p className="text-[11px] text-muted-foreground">
            Helps GIA and your AI team tailor suggestions, replies, and sample data to your business.
          </p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="biz-identity-currency">Default Company Currency</Label>
          <Select
            value={defaultCurrency}
            disabled={!canEdit || saving}
            onValueChange={(val) => setDraft((d) => ({ ...d, defaultCurrency: val }))}
          >
            <SelectTrigger id="biz-identity-currency">
              <SelectValue placeholder="Select currency" />
            </SelectTrigger>
            <SelectContent>
              {!currencyKnown && defaultCurrency && (
                <SelectItem value={defaultCurrency}>{defaultCurrency}</SelectItem>
              )}
              {COMMON_CURRENCY_OPTIONS.map((opt) => (
                <SelectItem key={opt.code} value={opt.code}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-[11px] text-muted-foreground">
            Shared default currency across CRM deals, Overview metrics, and Back Office.
          </p>
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label>Customer Focus (B2C / B2B)</Label>
          <ToggleGroup
            type="single"
            value={customerType}
            onValueChange={(val) => {
              if (val === "b2c" || val === "b2b" || val === "both") {
                setDraft((d) => ({ ...d, customerType: val }));
              }
            }}
            disabled={!canEdit || saving}
            className="justify-start"
          >
            <ToggleGroupItem value="b2c" variant="outline" className="cursor-pointer px-3 text-xs">
              B2C (Consumers)
            </ToggleGroupItem>
            <ToggleGroupItem value="b2b" variant="outline" className="cursor-pointer px-3 text-xs">
              B2B (Businesses)
            </ToggleGroupItem>
            <ToggleGroupItem value="both" variant="outline" className="cursor-pointer px-3 text-xs">
              B2B &amp; B2C
            </ToggleGroupItem>
          </ToggleGroup>
          <p className="text-[11px] text-muted-foreground">
            Guides Marketing growth checklists, campaigns, and GIA recommendations.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
        <p className="text-[11px] text-muted-foreground">
          SaaS subscription billing email &amp; tax receipts live separately in <span className="font-medium text-foreground">Billing Plan</span> (Owner only).
        </p>
        {canEdit && (
          <Button type="submit" size="sm" disabled={!dirty || !businessName.trim() || saving} className="cursor-pointer">
            {saving ? <Spinner className="size-4" /> : "Save company profile"}
          </Button>
        )}
      </div>
    </form>
  );
}

function DangerZoneCard({
  workspaceId,
  companyName,
}: {
  workspaceId: Id<"workspaces">;
  companyName: string;
}) {
  const navigate = useNavigate();
  const session = useOptionalWorkspaceSession();
  const fallbackWorkspaces = useQuery(api.workspaces.listMine, session ? "skip" : {});
  const workspaces = session ? session.workspaces : fallbackWorkspaces;
  const removeWorkspace = useMutation(api.workspaces.remove);
  const [open, setOpen] = useState(false);
  const [confirmInput, setConfirmInput] = useState("");
  const [deleting, setDeleting] = useState(false);

  const nameMatches = confirmInput.trim() === companyName.trim();

  const handleDelete = async () => {
    if (!nameMatches || deleting) return;
    setDeleting(true);
    const fallback = workspaces?.find((w) => w._id !== workspaceId);
    try {
      await removeWorkspace({
        workspaceId,
        confirmName: confirmInput.trim(),
      });
      toast.success(`Deleted "${companyName}"`);
      setOpen(false);
      navigate(fallback ? `/w/${fallback._id}` : "/", { replace: true });
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not delete company"));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4 rounded-xl border border-destructive/40 bg-destructive/5 p-6">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 size-5 shrink-0 text-destructive" />
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-destructive">Danger Zone</h2>
          <p className="text-xs text-muted-foreground">
            Permanently delete <span className="font-medium text-foreground">{companyName}</span>. This removes all AI agents, Company Vault documents, Playbooks &amp; Rules, Project Suites, channel connections, and cancels any active subscription. Billing invoices remain archived for compliance.
          </p>
        </div>
      </div>

      <div className="flex justify-end border-t border-destructive/20 pt-4">
        <Button
          type="button"
          size="sm"
          variant="destructive"
          className="cursor-pointer gap-1.5"
          onClick={() => {
            setConfirmInput("");
            setOpen(true);
          }}
        >
          <Trash2 className="size-3.5" />
          Delete Company
        </Button>
      </div>

      <AlertDialog
        open={open}
        onOpenChange={(next) => {
          if (!deleting) {
            setOpen(next);
            if (!next) setConfirmInput("");
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {companyName}?</AlertDialogTitle>
            <AlertDialogDescription>
              This action is permanent and cannot be undone. All agents, documents, playbooks,
              rules, projects, and active channel sessions for this company will be deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="confirm-delete-company" className="text-xs">
              Type <span className="font-semibold text-foreground">{companyName}</span> to permanently delete this company
            </Label>
            <Input
              id="confirm-delete-company"
              value={confirmInput}
              onChange={(e) => setConfirmInput(e.target.value)}
              placeholder={companyName}
              disabled={deleting}
              autoComplete="off"
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel className="cursor-pointer" disabled={deleting}>
              Cancel
            </AlertDialogCancel>
            <Button
              type="button"
              variant="destructive"
              className="cursor-pointer"
              disabled={!nameMatches || deleting}
              onClick={() => void handleDelete()}
            >
              {deleting && <Spinner className="size-3.5" />}
              Delete company permanently
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function ReadyToGoLiveCard({
  workspaceId,
  onOpenRefresh,
  onOpenQuickTour,
}: {
  workspaceId: Id<"workspaces">;
  onOpenRefresh: () => void;
  onOpenQuickTour: () => void;
}) {
  const channelData = useQuery(api.channels.listWorkspaceChannels, { workspaceId });
  const connections = useQuery(api.connections.list, { workspaceId });
  const demoStatus = useQuery(api.demo_mode.getWorkspaceDemoStatus, { workspaceId });
  const clearDemo = useMutation(api.demo_mode.clearWorkspaceDemo);

  const [clearingSample, setClearingSample] = useState(false);
  const [confirmClearSample, setConfirmClearSample] = useState(false);

  const hasConnectedWhatsApp = Boolean(
    channelData?.channels?.some((c) => c.scope === "workspace" && c.status === "connected"),
  );
  const hasConnectedGoogle = Boolean(connections?.some((c) => c.provider === "google"));
  const hasConnectedChannelOrApp = hasConnectedWhatsApp || hasConnectedGoogle;

  const sampleActive = Boolean(demoStatus?.active);
  const sampleAreaPills = demoStatus?.active
    ? [
        { label: "Sales & Ops", count: demoStatus.areas.salesOps },
        { label: "Marketing", count: demoStatus.areas.marketing },
        { label: "Back Office", count: demoStatus.areas.backOffice },
        { label: "Projects", count: demoStatus.areas.projects },
        { label: "Meeting Room", count: demoStatus.areas.meetings },
        { label: "Company Vault", count: demoStatus.areas.brain },
      ].filter((a) => a.count > 0)
    : [];

  const handleClearSampleData = async () => {
    setClearingSample(true);
    try {
      await clearDemo({ workspaceId });
      toast.success("All sample data cleared safely. Your real records remain untouched.");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not clear sample data"));
    } finally {
      setClearingSample(false);
    }
  };

  return (
    <section className="space-y-4 rounded-xl border bg-card p-6">
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold">Ready to Go Live</h2>
          <button
            type="button"
            onClick={onOpenQuickTour}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <Compass className="size-3.5" />
            <span>Quick Tour</span>
          </button>
        </div>
        <p className="text-xs text-muted-foreground">
          Connect live channels, refresh your business details anytime, or clear sample data when you&apos;re ready for real customers.
        </p>
      </div>

      <ol className="divide-y rounded-lg border bg-background/50">
        {/* Row 1: Connect WhatsApp & Google */}
        <li className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
          <div className="flex min-w-0 items-start gap-3">
            {hasConnectedChannelOrApp ? (
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-500" />
            ) : (
              <Plug className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            )}
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-medium">Connect WhatsApp &amp; Google</p>
                {hasConnectedWhatsApp && (
                  <span className="rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                    WhatsApp connected
                  </span>
                )}
                {hasConnectedGoogle && (
                  <span className="rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                    Google connected
                  </span>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                Link your company WhatsApp line and Google Workspace so AI teammates can reply and use Docs, Gmail, and Sheets.
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button asChild size="sm" variant="outline" className="h-8 text-xs">
              <Link to={`/w/${workspaceId}/settings?tab=channels`}>
                <span>Channels</span>
              </Link>
            </Button>
            <Button asChild size="sm" variant="outline" className="h-8 text-xs">
              <Link to={`/w/${workspaceId}/settings?tab=integrations`}>
                <span>Integrations</span>
              </Link>
            </Button>
          </div>
        </li>

        {/* Row 2: Refresh Business Info & Docs */}
        <li className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
          <div className="flex min-w-0 items-start gap-3">
            <Sparkles className="mt-0.5 size-4 shrink-0 text-primary" />
            <div className="min-w-0 space-y-0.5">
              <p className="text-sm font-medium">Refresh Business Info &amp; Docs</p>
              <p className="text-xs text-muted-foreground">
                Updated your website, pricing, or brochure? Let GIA scan your site or read new files to refresh your profile and Company Vault.
              </p>
            </div>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onOpenRefresh}
            className="h-8 shrink-0 cursor-pointer gap-1.5 text-xs"
          >
            <Sparkles className="size-3.5 text-primary" />
            <span>Scan Website / Upload Docs</span>
          </Button>
        </li>

        {/* Row 3 (Last Row): Sample Data */}
        <li className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
          <div className="flex min-w-0 items-start gap-3">
            {sampleActive ? (
              <Sparkles className="mt-0.5 size-4 shrink-0 text-primary" />
            ) : (
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-500" />
            )}
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-medium">Sample Data</p>
                <span
                  className={
                    sampleActive
                      ? "rounded-full border border-primary/35 bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary"
                      : "rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground"
                  }
                >
                  {sampleActive
                    ? `${demoStatus?.totalDemoRecords ?? 0} sample items active`
                    : "None active"}
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                {sampleActive
                  ? "Sample items are tagged separately so you can explore safely. Clearing them never touches your real customers or AI teammates."
                  : "All sample data is cleared. Open any empty tab and ask GIA whenever you want to try sample data again."}
              </p>
              {sampleAreaPills.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {sampleAreaPills.map((area) => (
                    <span
                      key={area.label}
                      className="inline-flex items-center gap-1 rounded-full border bg-muted/40 px-2 py-0.5 text-[10px] font-medium text-foreground"
                    >
                      <span>{area.label}</span>
                      <span className="font-mono text-muted-foreground">{area.count}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
          {sampleActive && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={clearingSample}
              onClick={() => setConfirmClearSample(true)}
              className="h-8 shrink-0 cursor-pointer gap-1.5 text-xs"
            >
              {clearingSample ? (
                <Spinner className="size-3.5" />
              ) : (
                <Trash2 className="size-3.5" />
              )}
              <span>Clear All Sample Data</span>
            </Button>
          )}
        </li>
      </ol>

      <ConfirmDeleteDialog
        open={confirmClearSample}
        onOpenChange={setConfirmClearSample}
        title="Clear all sample data?"
        description="This removes every sample record across Sales & Operations, Marketing, Creative & Social Media, Back Office, Project Suites, Meeting Room, and Company Vault. Real customer records, AI teammates, Team Members, and Billing are never touched."
        confirmLabel="Clear All Sample Data"
        onConfirm={handleClearSampleData}
      />
    </section>
  );
}

const SETTINGS_TABS = new Set([
  "defaults",
  "team",
  "channels",
  "integrations",
  "billing",
  "modules",
  "audits",
]);

const SETTINGS_TAB_ITEMS = [
  { value: "defaults", label: "Company Defaults" },
  { value: "team", label: "Team & Permissions" },
  { value: "channels", label: "Channels" },
  { value: "integrations", label: "Integrations" },
  { value: "billing", label: "Billing Plan" },
  { value: "modules", label: "Workspace Modules" },
  { value: "audits", label: "Audits & Privacy" },
] as const;

export default function WorkspaceSettingsPage() {
  const { workspaceId } = useParams();
  const wsId = workspaceId as Id<"workspaces">;
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get("tab") ?? "defaults";
  const activeTab =
    rawTab === "privacy" || rawTab === "audits"
      ? "audits"
      : rawTab === "whatsapp"
        ? "channels"
        : SETTINGS_TABS.has(rawTab)
          ? rawTab
          : "defaults";
  const auditsInitialSubTab = rawTab === "privacy" ? "privacy" : "checks";
  const hasSetupParam = searchParams.get("setup") === "1";

  const session = useOptionalWorkspaceSession();
  const fallbackWorkspace = useQuery(
    api.workspaces.get,
    session ? "skip" : { workspaceId: wsId },
  );
  const workspace = session ? session.workspace : fallbackWorkspace;
  const defaults = useQuery(
    api.workspaces.getDefaults,
    activeTab === "defaults" ? { workspaceId: wsId } : "skip",
  );
  const giaPopup = useOptionalGiaPopup();
  const startOnboardingTour = useMutation(api.onboarding.startOnboarding);
  const canEdit = workspace?.role === "owner" || workspace?.role === "admin";

  const [scanModalOpen, setScanModalOpen] = useState(false);
  const [prefillScanUrl, setPrefillScanUrl] = useState("");
  const setupHandledRef = useRef(false);

  useEffect(() => {
    if (!hasSetupParam || workspace === undefined || setupHandledRef.current) return;
    setupHandledRef.current = true;
    const scanUrlParam = searchParams.get("scanUrl")?.trim() ?? "";
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete("setup");
    nextParams.delete("scanUrl");
    setSearchParams(nextParams, { replace: true });
    if (canEdit) {
      const t = window.setTimeout(() => {
        if (giaPopup) {
          giaPopup.openPopup({
            mode: "workspace_setup",
            workspaceId: wsId,
            title: "Refresh Business Info with GIA",
            subtitle: "Chat, paste your website, or attach brochures.",
            ...(scanUrlParam ? { initialWebsiteUrl: scanUrlParam } : {}),
          });
          return;
        }
        if (scanUrlParam) {
          setPrefillScanUrl(scanUrlParam);
        }
        setScanModalOpen(true);
      }, 0);
      return () => window.clearTimeout(t);
    }
  }, [hasSetupParam, workspace, canEdit, searchParams, setSearchParams, giaPopup, wsId]);

  useEffect(() => {
    const onOpenScan = () => {
      if (!canEdit) return;
      if (giaPopup) {
        giaPopup.openPopup({
          mode: "workspace_setup",
          workspaceId: wsId,
          title: "Refresh Business Info with GIA",
          subtitle: "Chat, paste your website, or attach brochures.",
        });
        return;
      }
      setScanModalOpen(true);
    };
    window.addEventListener("omni:open-business-scan", onOpenScan);
    return () => window.removeEventListener("omni:open-business-scan", onOpenScan);
  }, [canEdit, giaPopup, wsId]);

  return (
    <div className="flex h-full flex-col">
      <TopBar title="Settings" />
      <div className="flex-1 overflow-auto">
        <div className="mx-auto max-w-5xl px-4 py-8 md:px-8">
          <h1 className="font-serif text-3xl font-semibold tracking-tight">Settings</h1>
          <p className="pt-1 pb-6 text-sm text-muted-foreground">
            Manage company defaults, team permissions, WhatsApp, integrations, billing, modules, AI accuracy audits, and privacy compliance.
          </p>
          <TabsPrimitive.Root
            value={activeTab}
            onValueChange={(next) =>
              setSearchParams(next === "defaults" ? {} : { tab: next }, { replace: true })
            }
          >
            <TabsPrimitive.List
              aria-label="Settings sections"
              className="flex w-full items-center gap-1 overflow-x-auto border-b border-border/70 pb-2"
            >
              {SETTINGS_TAB_ITEMS.map((tab) => (
                <TabsPrimitive.Trigger
                  key={tab.value}
                  value={tab.value}
                  className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs font-medium whitespace-nowrap text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none data-[state=active]:bg-sidebar-accent data-[state=active]:font-semibold data-[state=active]:text-sidebar-accent-foreground data-[state=active]:shadow-[inset_2.5px_0_0_var(--primary)]"
                >
                  {tab.label}
                </TabsPrimitive.Trigger>
              ))}
            </TabsPrimitive.List>

            <TabsPrimitive.Content value="team" className="pt-6 outline-none">
              <div className="max-w-3xl space-y-6">
                <MembersPage embedded />
              </div>
            </TabsPrimitive.Content>

            <TabsPrimitive.Content value="modules" className="pt-6 outline-none">
              <div className="max-w-4xl space-y-6">
                <WorkspaceModulesCard workspaceId={wsId} />
              </div>
            </TabsPrimitive.Content>

            <TabsPrimitive.Content value="integrations" className="pt-6 outline-none">
              <div className="max-w-3xl space-y-6">
                <WorkspaceConnectionsCard workspaceId={wsId} />
              </div>
            </TabsPrimitive.Content>

            <TabsPrimitive.Content value="channels" className="pt-6 outline-none">
              <WhatsappSettingsTab workspaceId={wsId} />
            </TabsPrimitive.Content>

            <TabsPrimitive.Content value="defaults" className="pt-6 outline-none">
              <div className="max-w-3xl space-y-6">
                {canEdit && (
                  <ReadyToGoLiveCard
                    workspaceId={wsId}
                    onOpenRefresh={() => {
                      if (giaPopup) {
                        giaPopup.openPopup({
                          mode: "workspace_setup",
                          workspaceId: wsId,
                          title: "Refresh Business Info with GIA",
                          subtitle: "Chat, paste your website, or attach brochures.",
                        });
                        return;
                      }
                      setScanModalOpen(true);
                    }}
                    onOpenQuickTour={() => {
                      void startOnboardingTour({ workspaceId: wsId }).catch((err) => {
                        toast.error(getErrorMessage(err, "Could not start Quick Tour"));
                      });
                    }}
                  />
                )}
                <CompanyProfileCard
                  workspaceId={wsId}
                  canEdit={canEdit}
                />
                <div className="space-y-2">
                  {defaults === undefined ? (
                    <Skeleton className="h-64 w-full" />
                  ) : (
                    <DefaultsForm key={JSON.stringify(defaults)} workspaceId={wsId} initial={defaults} />
                  )}
                </div>
                {!canEdit && (
                  <WorkspaceDemoModeCard
                    workspaceId={wsId}
                    isViewer={workspace?.role === "viewer"}
                  />
                )}
                {workspace?.role === "owner" && (
                  <DangerZoneCard workspaceId={wsId} companyName={workspace.name} />
                )}
              </div>
            </TabsPrimitive.Content>

            <TabsPrimitive.Content value="billing" className="pt-6 outline-none">
              <BillingPage embedded />
            </TabsPrimitive.Content>

            <TabsPrimitive.Content value="audits" className="pt-6 outline-none">
              <div className="max-w-3xl space-y-6">
                <AuditsAndPrivacyTab
                  workspaceId={wsId}
                  initialSubTab={auditsInitialSubTab}
                />
              </div>
            </TabsPrimitive.Content>
          </TabsPrimitive.Root>
        </div>
      </div>

      <BusinessScanModal
        key={prefillScanUrl || "default"}
        open={scanModalOpen}
        onOpenChange={setScanModalOpen}
        workspaceId={wsId}
        defaultTransitionToTour={false}
        initialWebsiteUrl={prefillScanUrl || undefined}
      />
    </div>
  );
}
