import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import { useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Copy,
  FileText,
  Globe,
  Paperclip,
  Send,
  Sparkles,
  UploadCloud,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import type { WorkspaceBlueprint } from "@/convex/lib/workspace_blueprint.ts";
import type { SetupInterviewProfile } from "@/convex/guided_popup.ts";
import AgentAvatar from "@/components/agent-avatar.tsx";
import MarkdownContent from "@/components/markdown-content.tsx";
import { Badge } from "@/components/ui/badge.tsx";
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
import { Textarea } from "@/components/ui/textarea.tsx";
import {
  ACCEPTED_DOCUMENT_EXTENSIONS,
  formatFileSize,
  parseDocumentFile,
} from "@/lib/document-parser.ts";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";
import type { GiaGuidedPopupRequest, GiaGuidedPopupStep } from "./gia-popup-types.ts";

type ChatTurn = {
  id: string;
  role: "assistant" | "user";
  content: string;
  attachments?: string[];
  quickReplies?: string[];
};

type UploadedInterviewDoc = {
  id: string;
  title: string;
  text: string;
  fileName: string;
  fileSize: number;
};

const MAX_UPLOAD_FILES = 5;

const DEFAULT_SETUP_GREETING =
  "Let's get you set up and running in a few minutes! First, let's tailor this workspace for your company.\n\nWhat is your company name and what do you do? If it's faster, paste your website link or drop a brochure, price list, or company profile below — I'll read it and gather what I need from there.";

const DEFAULT_SETUP_QUICK_REPLIES = [
  "I'll paste my website link",
  "Let me upload a company profile or brochure",
  "We're a B2B services company",
  "We're a local retail or clinic business",
];

const BLUEPRINT_PROGRESS_STEPS = [
  "Reading your company profile, website, and documents...",
  "Tailoring your catalog, booking link, and starter AI teammate...",
  "Crafting realistic sample leads, chats, and starter campaign...",
  "Finalizing your Business Blueprint preview...",
];

const BASE_BLUEPRINT_SECTIONS = {
  applySettings: true,
  applyPipelineAndCatalog: true,
  applyQuoteWidgetAndBooking: true,
  applyKnowledgeAndRules: true,
  applyStarterAgent: true,
} as const;

export function GiaGuidedPopupBody({
  request,
  variant = "dialog",
  onClose,
}: {
  request: GiaGuidedPopupRequest;
  variant?: "dialog" | "inline";
  onClose?: () => void;
}) {
  const navigate = useNavigate();
  const baseId = useId();
  const fileInputId = `${baseId}-files`;
  const scrollEndRef = useRef<HTMLDivElement>(null);
  const seqRef = useRef(1);

  const existingWorkspace = useQuery(
    api.workspaces.get,
    request.workspaceId ? { workspaceId: request.workspaceId } : "skip",
  );
  const myWorkspaces = useQuery(
    api.workspaces.listMine,
    request.mode === "workspace_setup" && request.allowCloneWorkspace && !request.workspaceId
      ? {}
      : "skip",
  );
  const adminWorkspaces = useMemo(
    () => (myWorkspaces ?? []).filter((w) => w.role === "owner" || w.role === "admin"),
    [myWorkspaces],
  );

  const interviewStepAction = useAction(api.guided_popup.interviewStep);
  const draftSetupBlueprintAction = useAction(api.guided_popup.draftSetupBlueprint);
  const createWorkspace = useMutation(api.workspaces.create);
  const cloneWorkspaceSnapshot = useMutation(api.cartridges.cloneWorkspaceSnapshot);
  const applyWorkspaceBlueprint = useMutation(api.business_scan.applyWorkspaceBlueprint);

  // Clone sub-view (optional quiet agency escape hatch)
  const [showCloneView, setShowCloneView] = useState(false);
  const [cloneName, setCloneName] = useState("");
  const [cloneSourceId, setCloneSourceId] = useState<string>("");
  const [cloning, setCloning] = useState(false);

  // Tour / Custom guide step state
  const guideSteps: GiaGuidedPopupStep[] = useMemo(() => {
    if (request.steps && request.steps.length > 0) return request.steps;
    return [
      {
        title: "Explore Your Workspace",
        description:
          "Your core screens are ready with tailored sample data so you can click around freely and clear sample data anytime in 1 click.",
        route: "/sales-ops?tab=inbox",
        actionLabel: "Open Inbox",
      },
      {
        title: "Customize Tabs & Stages Anytime",
        description:
          "Ask GIA in the right pane whenever you want to rename a tab or match your team's pipeline stages.",
        route: "/sales-ops?tab=pipeline",
        actionLabel: "Open Pipeline",
      },
      {
        title: "Connect Real Channels When Ready",
        description:
          "Head to Settings → WhatsApp to connect your live business number, or publish a Lead Form to bring real customer inquiries straight in.",
        route: "/settings?tab=whatsapp",
        actionLabel: "Open WhatsApp Settings",
      },
    ];
  }, [request.steps]);
  const [tourIndex, setTourIndex] = useState(0);

  // Setup interview & Blueprint review states
  const openingMessage =
    request.initialPrompt?.trim() ||
    (request.workspaceId && existingWorkspace?.name
      ? `Let's refresh and tailor **${existingWorkspace.name}** together! Share your latest website link, drop a brochure or price list, or tell me what your company offers and who you serve.`
      : DEFAULT_SETUP_GREETING);

  const [turns, setTurns] = useState<ChatTurn[]>(() => [
    {
      id: "opening",
      role: "assistant",
      content: openingMessage,
      quickReplies: request.mode === "workspace_setup" ? DEFAULT_SETUP_QUICK_REPLIES : undefined,
    },
  ]);
  const [inputText, setInputText] = useState(request.initialWebsiteUrl?.trim() ?? "");
  const [uploadedDocs, setUploadedDocs] = useState<UploadedInterviewDoc[]>([]);
  const [parsingFiles, setParsingFiles] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [thinking, setThinking] = useState(false);

  const [profileOverrides, setProfileOverrides] = useState<SetupInterviewProfile>(() => ({
    ...(request.initialWebsiteUrl?.trim() ? { websiteUrl: request.initialWebsiteUrl.trim() } : {}),
  }));
  const profile: SetupInterviewProfile = useMemo(
    () => ({
      ...(existingWorkspace?.name ? { companyName: existingWorkspace.name } : {}),
      ...(existingWorkspace?.industry &&
      existingWorkspace.industry.toLowerCase() !== "blank"
        ? { businessDescription: existingWorkspace.industry }
        : {}),
      ...(existingWorkspace?.customerType
        ? { customerType: existingWorkspace.customerType }
        : {}),
      ...profileOverrides,
    }),
    [existingWorkspace, profileOverrides],
  );
  const [alreadyCrawledUrl, setAlreadyCrawledUrl] = useState<string>("");
  const [crawledWebsiteText, setCrawledWebsiteText] = useState<string>("");
  const [readyForBlueprint, setReadyForBlueprint] = useState(false);

  // Blueprint drafting & review states
  const [draftingBlueprint, setDraftingBlueprint] = useState(false);
  const [draftTick, setDraftTick] = useState(0);
  const [blueprintResult, setBlueprintResult] = useState<{
    blueprint: WorkspaceBlueprint;
    blueprintId?: Id<"workspaceBlueprints">;
    businessTypeLabel: string;
  } | null>(null);
  const [includeSampleData, setIncludeSampleData] = useState(true);
  const [launching, setLaunching] = useState(false);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [turns.length, thinking]);

  useEffect(() => {
    if (!draftingBlueprint) return;
    const timer = window.setInterval(() => {
      setDraftTick((n) => n + 1);
    }, 1800);
    return () => window.clearInterval(timer);
  }, [draftingBlueprint]);

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const remainingSlots = MAX_UPLOAD_FILES - uploadedDocs.length;
    if (remainingSlots <= 0) {
      toast.info(`You can attach up to ${MAX_UPLOAD_FILES} files.`);
      return;
    }
    const files = Array.from(fileList).slice(0, remainingSlots);
    setParsingFiles(true);
    try {
      const parsed: UploadedInterviewDoc[] = [];
      for (const file of files) {
        try {
          const doc = await parseDocumentFile(file);
          parsed.push({
            id: `file-${seqRef.current++}-${file.name}`,
            title: doc.title,
            text: doc.body,
            fileName: doc.fileName,
            fileSize: doc.fileSize,
          });
        } catch (err) {
          toast.error(getErrorMessage(err, `Could not read ${file.name}`));
        }
      }
      if (parsed.length > 0) {
        setUploadedDocs((prev) => [...prev, ...parsed].slice(0, MAX_UPLOAD_FILES));
        toast.success(
          `Attached ${parsed.length} ${parsed.length === 1 ? "file" : "files"} — click Send so GIA can read ${parsed.length === 1 ? "it" : "them"}.`,
        );
      }
    } finally {
      setParsingFiles(false);
    }
  };

  const handleSendTurn = async (overrideText?: string) => {
    if (thinking || draftingBlueprint) return;
    const text = (overrideText ?? inputText).trim();
    if (!text && uploadedDocs.length === 0) return;

    const attachedNames = uploadedDocs.map((d) => d.fileName);
    const userTurn: ChatTurn = {
      id: `u-${seqRef.current++}`,
      role: "user",
      content: text || `Shared ${attachedNames.join(", ")}`,
      attachments: attachedNames.length > 0 ? attachedNames : undefined,
    };

    const nextTurns = [...turns, userTurn];
    setTurns(nextTurns);
    if (!overrideText) setInputText("");
    setThinking(true);

    try {
      const res = await interviewStepAction({
        ...(request.workspaceId ? { workspaceId: request.workspaceId } : {}),
        messages: turns.map((t) => ({ role: t.role, content: t.content })),
        latestMessage: text,
        ...(alreadyCrawledUrl ? { alreadyCrawledUrl } : {}),
        ...(crawledWebsiteText ? { existingWebsiteText: crawledWebsiteText } : {}),
        ...(uploadedDocs.length > 0
          ? {
              documents: uploadedDocs.map((d) => ({
                title: d.title,
                text: d.text,
                fileName: d.fileName,
              })),
            }
          : {}),
        profile,
      });

      setProfileOverrides(res.profile);
      if (res.crawledWebsiteText) {
        setCrawledWebsiteText(res.crawledWebsiteText);
        if (res.profile.websiteUrl) {
          setAlreadyCrawledUrl(res.profile.websiteUrl);
        }
      }
      setReadyForBlueprint(res.readyForBlueprint);
      if (res.warning) {
        toast.info(res.warning);
      }

      setTurns((prev) => [
        ...prev,
        {
          id: `a-${seqRef.current++}`,
          role: "assistant",
          content: res.reply,
          quickReplies: res.quickReplies,
        },
      ]);
    } catch (err) {
      toast.error(getErrorMessage(err, "GIA could not process that reply right now"));
    } finally {
      setThinking(false);
    }
  };

  const handleDraftBlueprint = async () => {
    if (draftingBlueprint || thinking) return;
    const fallbackName =
      profile.companyName?.trim() || existingWorkspace?.name?.trim() || "";
    if (!fallbackName && turns.length <= 1 && uploadedDocs.length === 0) {
      toast.error("Tell GIA your company name or share your website / brochure first.");
      return;
    }

    setDraftingBlueprint(true);
    setDraftTick(0);
    try {
      const transcript = turns
        .filter((t) => t.id !== "opening")
        .map((t) => `${t.role === "user" ? "Owner" : "GIA"}: ${t.content}`)
        .join("\n");

      const res = await draftSetupBlueprintAction({
        ...(request.workspaceId ? { workspaceId: request.workspaceId } : {}),
        profile: {
          ...profile,
          companyName: fallbackName || "My Company",
        },
        conversationTranscript: transcript,
        ...(crawledWebsiteText ? { crawledWebsiteText } : {}),
        ...(uploadedDocs.length > 0
          ? {
              documents: uploadedDocs.map((d) => ({
                title: d.title,
                text: d.text,
                fileName: d.fileName,
              })),
            }
          : {}),
      });
      setBlueprintResult(res);
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not draft your Business Blueprint right now"));
    } finally {
      setDraftingBlueprint(false);
    }
  };

  const focusComposerWithDraft = (draft: string) => {
    setInputText(draft);
    window.requestAnimationFrame(() => {
      const inputEl = document.getElementById(`${baseId}-composer`) as HTMLTextAreaElement | null;
      if (!inputEl) return;
      inputEl.focus();
      const len = draft.length;
      inputEl.setSelectionRange(len, len);
    });
  };

  const handleQuickReplyClick = (chip: string) => {
    if (/upload a company profile|brochure/i.test(chip)) {
      document.getElementById(fileInputId)?.click();
      window.requestAnimationFrame(() => {
        const inputEl = document.getElementById(`${baseId}-composer`) as HTMLTextAreaElement | null;
        inputEl?.focus();
      });
      return;
    }
    if (/paste my website link/i.test(chip)) {
      focusComposerWithDraft("Our website is https://");
      return;
    }
    if (/we're a b2b services company/i.test(chip)) {
      focusComposerWithDraft("We're a B2B services company called ");
      return;
    }
    if (/we're a local retail or clinic business/i.test(chip)) {
      focusComposerWithDraft("We're a local business called ");
      return;
    }
    // Always place the drafted answer into the composer so the user can refine before sending
    focusComposerWithDraft(chip);
  };

  const updateBlueprint = (updater: (prev: WorkspaceBlueprint) => WorkspaceBlueprint) => {
    setBlueprintResult((prev) =>
      prev ? { ...prev, blueprint: updater(prev.blueprint) } : prev,
    );
  };

  const handleLaunchWorkspace = async () => {
    if (!blueprintResult || launching) return;
    const cleanName = blueprintResult.blueprint.settings.businessName.trim();
    if (!cleanName) {
      toast.error("Please enter a company name.");
      return;
    }
    setLaunching(true);
    request.onLaunchingChange?.(true);
    try {
      let targetWorkspaceId = request.workspaceId;
      if (!targetWorkspaceId) {
        targetWorkspaceId = await createWorkspace({
          name: cleanName,
          templateId: "blank",
          fromGuidedSetup: true,
          ...(blueprintResult.businessTypeLabel.trim()
            ? { industry: blueprintResult.businessTypeLabel.trim() }
            : {}),
          customerType: blueprintResult.blueprint.customerType,
          ...(blueprintResult.blueprint.settings.website?.trim()
            ? { websiteUrl: blueprintResult.blueprint.settings.website.trim() }
            : {}),
        });
      }

      const applyRes = await applyWorkspaceBlueprint({
        workspaceId: targetWorkspaceId,
        ...(blueprintResult.blueprintId ? { blueprintId: blueprintResult.blueprintId } : {}),
        blueprint: blueprintResult.blueprint,
        sections: {
          ...BASE_BLUEPRINT_SECTIONS,
          applyTailoredDemoData: includeSampleData,
        },
        businessTypeLabel: blueprintResult.businessTypeLabel.trim() || undefined,
        transitionToTour: false,
      });

      const reportNote = applyRes.strategyReportQueued
        ? " Your Marketing Executive Report is also drafting in the background!"
        : "";
      toast.success(
        request.workspaceId
          ? includeSampleData
            ? `Workspace updated with your tailored blueprint and sample data!${reportNote}`
            : `Workspace updated with your tailored blueprint!${reportNote}`
          : includeSampleData
            ? `${cleanName} is ready with tailored sample data — explore freely!${reportNote}`
            : `${cleanName} is ready — explore freely!${reportNote}`,
      );

      request.onWorkspaceLaunched?.(targetWorkspaceId);
      request.onComplete?.();
      onClose?.();
      if (!request.workspaceId) {
        navigate(`/w/${targetWorkspaceId}`);
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not launch workspace"));
    } finally {
      setLaunching(false);
      request.onLaunchingChange?.(false);
    }
  };

  const handleCloneWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = cloneName.trim();
    const resolvedSource = (cloneSourceId || adminWorkspaces[0]?._id) as
      | Id<"workspaces">
      | undefined;
    if (!trimmed || !resolvedSource || cloning) return;
    setCloning(true);
    try {
      const id = await cloneWorkspaceSnapshot({
        sourceWorkspaceId: resolvedSource,
        newWorkspaceName: trimmed,
      });
      toast.success(`Cloned "${trimmed}" cleanly!`);
      request.onWorkspaceLaunched?.(id);
      request.onComplete?.();
      onClose?.();
      navigate(`/w/${id}`);
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not clone workspace"));
    } finally {
      setCloning(false);
    }
  };

  const canOfferClone = Boolean(
    request.mode === "workspace_setup" &&
      request.allowCloneWorkspace &&
      !request.workspaceId &&
      adminWorkspaces.length > 0,
  );

  const progressValue = Math.min(92, 18 + draftTick * 18);
  const progressMessage =
    BLUEPRINT_PROGRESS_STEPS[Math.min(BLUEPRINT_PROGRESS_STEPS.length - 1, draftTick)] ??
    BLUEPRINT_PROGRESS_STEPS[0];

  // Mode: Guided Tour or Custom Guide
  if (request.mode === "guided_tour" || request.mode === "custom_guide") {
    const step = guideSteps[tourIndex] ?? guideSteps[0]!;
    const isLast = tourIndex >= guideSteps.length - 1;
    return (
      <div className="flex flex-col gap-4">
        <div className={cn("flex items-center justify-between gap-2 border-b pb-3", variant === "dialog" && "pr-8")}>
          <div className="flex items-center gap-2.5">
            <AgentAvatar name="GIA" color="indigo" isGia size="sm" />
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                {request.title ||
                  (request.mode === "guided_tour" ? "Quick Guided Tour" : "GIA Guide")}
              </h2>
              {request.subtitle && (
                <p className="text-xs text-muted-foreground">{request.subtitle}</p>
              )}
            </div>
          </div>
          <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
            Step {tourIndex + 1} of {guideSteps.length}
          </span>
        </div>

        <div className="space-y-3 rounded-xl border bg-muted/20 p-4">
          <h3 className="text-sm font-semibold text-foreground">{step.title}</h3>
          <p className="text-sm leading-relaxed text-muted-foreground">{step.description}</p>
          {step.route && request.workspaceId && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="cursor-pointer gap-1.5"
              onClick={() => {
                const normalized = step.route!.startsWith("/") ? step.route! : `/${step.route!}`;
                navigate(`/w/${request.workspaceId}${normalized}`);
              }}
            >
              <span>{step.actionLabel || "Open this screen"}</span>
              <ArrowRight className="size-3.5" />
            </Button>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={tourIndex === 0}
            onClick={() => setTourIndex((i) => Math.max(0, i - 1))}
            className="cursor-pointer gap-1.5"
          >
            <ArrowLeft className="size-3.5" />
            <span>Back</span>
          </Button>
          <div className="flex items-center gap-1.5">
            {guideSteps.map((_, idx) => (
              <span
                key={idx}
                className={cn(
                  "h-1.5 rounded-full transition-all",
                  idx === tourIndex ? "w-5 bg-primary" : "w-1.5 bg-muted-foreground/30",
                )}
              />
            ))}
          </div>
          {isLast ? (
            <Button
              type="button"
              size="sm"
              className="cursor-pointer gap-1.5"
              onClick={() => {
                request.onComplete?.();
                onClose?.();
              }}
            >
              <CheckCircle2 className="size-3.5" />
              <span>Done</span>
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              className="cursor-pointer gap-1.5"
              onClick={() => setTourIndex((i) => Math.min(guideSteps.length - 1, i + 1))}
            >
              <span>Next</span>
              <ArrowRight className="size-3.5" />
            </Button>
          )}
        </div>
      </div>
    );
  }

  // Quiet Clone Workspace sub-view for agencies
  if (showCloneView && canOfferClone) {
    return (
      <form onSubmit={handleCloneWorkspace} className="space-y-4">
        <div className={cn("flex items-center justify-between gap-2 border-b pb-3", variant === "dialog" && "pr-8")}>
          <div className="flex items-center gap-2">
            <Copy className="size-4 text-primary" />
            <div>
              <h2 className="text-sm font-semibold text-foreground">Clone Existing Workspace</h2>
              <p className="text-xs text-muted-foreground">
                Copy agents, playbooks, rules, and brand structure into a new company.
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setShowCloneView(false)}
            className="h-7 cursor-pointer gap-1 text-xs text-muted-foreground"
          >
            <ArrowLeft className="size-3" />
            <span>Back to GIA</span>
          </Button>
        </div>

        <div className="space-y-2">
          <Label htmlFor={`${baseId}-clone-name`}>New company name</Label>
          <Input
            id={`${baseId}-clone-name`}
            value={cloneName}
            onChange={(e) => setCloneName(e.target.value)}
            placeholder="e.g., Acme Corp"
            maxLength={60}
            required
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor={`${baseId}-clone-source`}>Clone from workspace</Label>
          <Select
            value={cloneSourceId || (adminWorkspaces[0]?._id ?? "")}
            onValueChange={setCloneSourceId}
          >
            <SelectTrigger id={`${baseId}-clone-source`}>
              <SelectValue placeholder="Choose a workspace to clone" />
            </SelectTrigger>
            <SelectContent>
              {adminWorkspaces.map((w) => (
                <SelectItem key={w._id} value={w._id}>
                  {w.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => setShowCloneView(false)}
            disabled={cloning}
            className="cursor-pointer"
          >
            Back
          </Button>
          <Button
            type="submit"
            disabled={!cloneName.trim() || cloning}
            className="cursor-pointer gap-1.5"
          >
            {cloning ? <Spinner className="size-3.5" /> : <Copy className="size-3.5" />}
            <span>{cloning ? "Cloning..." : "Clone Workspace"}</span>
          </Button>
        </div>
      </form>
    );
  }

  // Stage B: Review & Launch Your Business Blueprint (NO checkbox wall!)
  if (blueprintResult && request.mode === "workspace_setup") {
    const bp = blueprintResult.blueprint;
    return (
      <div className="space-y-4">
        <div className={cn("flex flex-wrap items-center justify-between gap-2 border-b pb-3", variant === "dialog" && "pr-8")}>
          <div className="flex items-center gap-2.5">
            <AgentAvatar name="GIA" color="indigo" isGia size="sm" />
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Review &amp; Launch Your Business Blueprint
              </h2>
              <p className="text-xs text-muted-foreground">
                Check the tailored details below, adjust anything you like, and launch.
              </p>
            </div>
          </div>
          <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-medium text-primary">
            Step 2 of 2 · Review
          </span>
        </div>

        {/* Sources & Context Pills */}
        <div className="flex flex-wrap items-center gap-1.5 rounded-lg border bg-muted/25 px-3 py-2 text-xs">
          {blueprintResult.businessTypeLabel && (
            <Badge variant="secondary">{blueprintResult.businessTypeLabel}</Badge>
          )}
          <Badge variant="outline" className="uppercase">
            {bp.customerType}
          </Badge>
          <Badge variant="outline">{bp.settings.defaultCurrency}</Badge>
          {bp.sourcesUsed.map((s, idx) => (
            <span
              key={`${s.kind}-${idx}`}
              className="rounded-full border bg-background px-2 py-0.5 text-[11px] text-muted-foreground"
            >
              {s.label}
            </span>
          ))}
        </div>

        {bp.warnings.length > 0 && (
          <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <div className="space-y-0.5">
              <p className="font-medium">Notes from setup</p>
              <ul className="list-disc pl-4">
                {bp.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {/* Key Editable Basics */}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor={`${baseId}-bp-name`} className="text-xs">
              Company Name
            </Label>
            <Input
              id={`${baseId}-bp-name`}
              value={bp.settings.businessName}
              onChange={(e) =>
                updateBlueprint((prev) => ({
                  ...prev,
                  settings: { ...prev.settings, businessName: e.target.value },
                }))
              }
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`${baseId}-bp-type`} className="text-xs">
              Business Type
            </Label>
            <Input
              id={`${baseId}-bp-type`}
              value={blueprintResult.businessTypeLabel}
              placeholder="e.g. Corporate Training & Consulting"
              onChange={(e) =>
                setBlueprintResult((prev) =>
                  prev ? { ...prev, businessTypeLabel: e.target.value } : prev,
                )
              }
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`${baseId}-bp-currency`} className="text-xs">
              Default Currency
            </Label>
            <Input
              id={`${baseId}-bp-currency`}
              value={bp.settings.defaultCurrency}
              maxLength={6}
              onChange={(e) =>
                updateBlueprint((prev) => ({
                  ...prev,
                  settings: {
                    ...prev.settings,
                    defaultCurrency: e.target.value.toUpperCase(),
                  },
                }))
              }
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`${baseId}-bp-agent`} className="text-xs">
              Starter AI Teammate
            </Label>
            <Input
              id={`${baseId}-bp-agent`}
              value={bp.starterAgent.name}
              onChange={(e) =>
                updateBlueprint((prev) => ({
                  ...prev,
                  starterAgent: { ...prev.starterAgent, name: e.target.value },
                }))
              }
            />
          </div>
        </div>

        <div className="space-y-1">
          <Label htmlFor={`${baseId}-bp-summary`} className="text-xs">
            Business Summary
          </Label>
          <Textarea
            id={`${baseId}-bp-summary`}
            rows={2}
            value={bp.summary}
            onChange={(e) =>
              updateBlueprint((prev) => ({ ...prev, summary: e.target.value }))
            }
          />
        </div>

        {/* Clean Sample Data Choice Card (no noisy preview tabs) */}
        <div className="space-y-3 rounded-xl border border-border/80 bg-muted/20 p-3.5">
          <div className="space-y-1">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <Sparkles className="size-3.5 text-primary" />
              <span>Tailored Sample Data Ready</span>
            </p>
            <p className="text-xs leading-relaxed text-muted-foreground">
              We&apos;ve prepared sample data tailored for{" "}
              <strong className="text-foreground">
                {bp.settings.businessName.trim() || "your company"}
              </strong>{" "}
              across Inbox, Pipeline, Contacts, Booking Calendar, Catalog, and starter Marketing
              so your screens aren&apos;t blank when you log in.
            </p>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              disabled={launching}
              onClick={() => setIncludeSampleData(true)}
              className={cn(
                "flex cursor-pointer flex-col items-start gap-0.5 rounded-lg border px-3 py-2.5 text-left transition",
                includeSampleData
                  ? "border-primary/60 bg-primary/10 text-foreground"
                  : "border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground",
              )}
            >
              <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <span>Use tailored sample data</span>
                <span className="rounded bg-primary/20 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                  Recommended
                </span>
              </span>
              <span className="text-[11px] text-muted-foreground">
                Pre-fill screens so you can explore right away.
              </span>
            </button>

            <button
              type="button"
              disabled={launching}
              onClick={() => setIncludeSampleData(false)}
              className={cn(
                "flex cursor-pointer flex-col items-start gap-0.5 rounded-lg border px-3 py-2.5 text-left transition",
                !includeSampleData
                  ? "border-primary/60 bg-primary/10 text-foreground"
                  : "border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground",
              )}
            >
              <span className="text-xs font-semibold text-foreground">
                Start with empty screens
              </span>
              <span className="text-[11px] text-muted-foreground">
                Skip sample data and add your real records.
              </span>
            </button>
          </div>

          <p className="text-[11px] leading-relaxed text-muted-foreground">
            {includeSampleData ? (
              <>
                <strong className="text-foreground">How to remove later:</strong> Open{" "}
                <strong className="text-foreground">
                  Settings → Company Defaults → Sample Data
                </strong>{" "}
                and click <strong className="text-foreground">Clear All Sample Data</strong> (or
                use the top bar on any tab). Your real records are always kept safe.
              </>
            ) : (
              <>
                Your company details, Knowledge Vault, and starter AI teammate will still be set
                up. You can ask GIA for sample data anytime later.
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={launching}
            onClick={() => setBlueprintResult(null)}
            className="cursor-pointer gap-1.5 text-muted-foreground"
          >
            <ArrowLeft className="size-3.5" />
            <span>Back to GIA</span>
          </Button>
          <Button
            type="button"
            disabled={launching || !bp.settings.businessName.trim()}
            onClick={() => void handleLaunchWorkspace()}
            className="cursor-pointer gap-1.5"
          >
            {launching ? <Spinner className="size-3.5" /> : <CheckCircle2 className="size-3.5" />}
            <span>
              {launching
                ? "Launching workspace..."
                : request.workspaceId
                  ? "Apply to Workspace"
                  : "Launch My Workspace"}
            </span>
          </Button>
        </div>
      </div>
    );
  }

  // Stage A: Step-by-Step AI Interview with GIA (works for workspace_setup & interview modes)
  return (
    <div
      className={cn(
        "flex flex-col",
        variant === "dialog" ? "max-h-[78vh] min-h-[460px]" : "min-h-[440px]",
      )}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        void handleFilesSelected(e.dataTransfer.files);
      }}
    >
      {/* One Calm Header */}
      <div className={cn("flex shrink-0 items-center justify-between gap-2 border-b pb-3", variant === "dialog" && "pr-8")}>
        <div className="flex min-w-0 items-center gap-2.5">
          <AgentAvatar name="GIA" color="indigo" isGia size="sm" />
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-foreground">
              {request.title || "Set Up Your Workspace with GIA"}
            </h2>
            <p className="truncate text-xs text-muted-foreground">
              {request.subtitle || "Chat, paste your website, or attach brochures."}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {request.mode === "workspace_setup" && (
            <span className="hidden rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground sm:inline-flex">
              Step 1 of 2 · Interview
            </span>
          )}
          {canOfferClone && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowCloneView(true)}
              className="h-7 cursor-pointer gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
            >
              <Copy className="size-3" />
              <span>Clone existing</span>
            </Button>
          )}
        </div>
      </div>

      {/* Live Learned Context Chips (calm, whisper-quiet reassurance) */}
      {(profile.companyName ||
        profile.businessDescription ||
        profile.websiteUrl ||
        profile.customerType ||
        profile.currency) && (
        <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b bg-muted/15 px-1 py-2 text-[11px]">
          <span className="text-muted-foreground">GIA noted:</span>
          {profile.companyName && (
            <Badge variant="secondary" className="text-[11px] font-medium">
              {profile.companyName}
            </Badge>
          )}
          {profile.businessDescription && (
            <Badge variant="outline" className="max-w-[220px] truncate text-[11px]">
              {profile.businessDescription}
            </Badge>
          )}
          {profile.customerType && (
            <Badge variant="outline" className="text-[11px] uppercase">
              {profile.customerType}
            </Badge>
          )}
          {profile.currency && (
            <Badge variant="outline" className="text-[11px]">
              {profile.currency}
            </Badge>
          )}
          {profile.websiteUrl && (
            <span className="inline-flex items-center gap-1 rounded-full border bg-background px-2 py-0.5 text-[11px] text-muted-foreground">
              <Globe className="size-3 text-primary" />
              <span className="max-w-[160px] truncate">
                {profile.websiteUrl.replace(/^https?:\/\//i, "")}
              </span>
            </span>
          )}
        </div>
      )}

      {/* Drafting Blueprint Progress Overlay */}
      {draftingBlueprint ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 px-4 py-10 text-center">
          <div className="flex size-11 items-center justify-center rounded-2xl border border-primary/30 bg-primary/10 text-primary">
            <Sparkles className="size-5 animate-pulse" />
          </div>
          <div className="w-full max-w-sm space-y-2">
            <div className="flex items-center justify-between text-xs font-medium text-foreground">
              <span>Building your Business Blueprint</span>
              <span className="tabular-nums text-primary">{progressValue}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary transition-all duration-500"
                style={{ width: `${progressValue}%` }}
              />
            </div>
            <p className="text-xs text-muted-foreground">{progressMessage}</p>
          </div>
        </div>
      ) : (
        <>
          {/* Scrollable GIA Interview Feed */}
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto py-4 pr-1">
            {turns.map((turn, idx) => {
              const isLatestAssistant =
                turn.role === "assistant" && idx === turns.length - 1 && !thinking;
              if (turn.role === "user") {
                return (
                  <div key={turn.id} className="flex justify-end">
                    <div className="max-w-[85%] space-y-1.5 rounded-2xl rounded-tr-md bg-primary/12 px-3.5 py-2.5 text-sm leading-relaxed text-foreground">
                      <p className="whitespace-pre-wrap">{turn.content}</p>
                      {turn.attachments && turn.attachments.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {turn.attachments.map((fileName) => (
                            <span
                              key={fileName}
                              className="inline-flex items-center gap-1 rounded-md border border-primary/25 bg-background/70 px-2 py-0.5 text-[11px] text-muted-foreground"
                            >
                              <FileText className="size-3 text-primary" />
                              <span className="max-w-[180px] truncate">{fileName}</span>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              }
              return (
                <div key={turn.id} className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <AgentAvatar name="GIA" color="indigo" isGia size="sm" />
                    <span className="text-xs font-medium text-foreground">GIA</span>
                  </div>
                  <div className="space-y-2.5 pl-7">
                    <MarkdownContent text={turn.content} />
                    {isLatestAssistant &&
                      turn.quickReplies &&
                      turn.quickReplies.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {turn.quickReplies.map((chip) => (
                            <button
                              key={chip}
                              type="button"
                              onClick={() => handleQuickReplyClick(chip)}
                              className="cursor-pointer rounded-full border border-border bg-card px-3 py-1.5 text-xs text-foreground transition hover:border-primary/50 hover:bg-primary/5"
                            >
                              {chip}
                            </button>
                          ))}
                        </div>
                      )}
                  </div>
                </div>
              );
            })}

            {thinking && (
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <AgentAvatar name="GIA" color="indigo" isGia size="sm" />
                  <span className="text-xs font-medium text-foreground">GIA</span>
                </div>
                <div className="flex items-center gap-2 pl-7 text-xs text-muted-foreground">
                  <Spinner className="size-3.5 text-primary" />
                  <span>Reading your details and thinking...</span>
                </div>
              </div>
            )}
            <div ref={scrollEndRef} />
          </div>

          {/* Ready Banner when GIA has enough context */}
          {request.mode === "workspace_setup" && readyForBlueprint && !thinking && (
            <div className="mb-2 flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/35 bg-primary/8 px-3.5 py-2.5">
              <div className="min-w-0 text-xs">
                <p className="font-medium text-foreground">
                  Ready to build your Business Blueprint!
                </p>
                <p className="text-muted-foreground">
                  Add another detail below, or review your tailored setup now.
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                onClick={() => void handleDraftBlueprint()}
                className="cursor-pointer gap-1.5"
              >
                <Sparkles className="size-3.5" />
                <span>Review Blueprint</span>
                <ArrowRight className="size-3.5" />
              </Button>
            </div>
          )}

          {/* Attached Files Strip */}
          {uploadedDocs.length > 0 && (
            <div className="mb-2 flex shrink-0 flex-wrap gap-1.5">
              {uploadedDocs.map((doc) => (
                <div
                  key={doc.id}
                  className="inline-flex items-center gap-1.5 rounded-lg border bg-muted/40 px-2.5 py-1 text-xs"
                >
                  <FileText className="size-3.5 shrink-0 text-primary" />
                  <span className="max-w-[180px] truncate font-medium">{doc.fileName}</span>
                  <span className="text-[11px] text-muted-foreground">
                    {formatFileSize(doc.fileSize)}
                  </span>
                  <button
                    type="button"
                    aria-label={`Remove ${doc.fileName}`}
                    onClick={() =>
                      setUploadedDocs((prev) => prev.filter((d) => d.id !== doc.id))
                    }
                    className="cursor-pointer rounded p-0.5 text-muted-foreground hover:bg-foreground/10 hover:text-foreground"
                  >
                    <X className="size-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Soft Calm Composer with File Dropzone */}
          <div
            className={cn(
              "shrink-0 rounded-2xl border bg-background p-2 transition focus-within:border-primary/60",
              dragOver && "border-primary bg-primary/5",
            )}
          >
            {dragOver && (
              <div className="flex items-center justify-center gap-2 py-3 text-xs font-medium text-primary">
                <UploadCloud className="size-4" />
                <span>Drop PDF, DOCX, XLSX, CSV, TXT, or MD files here</span>
              </div>
            )}
            <textarea
              id={`${baseId}-composer`}
              rows={2}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void handleSendTurn();
                }
              }}
              placeholder="Reply to GIA, paste your website URL (e.g. yourcompany.com), or drop brochures..."
              disabled={thinking || parsingFiles}
              className="w-full resize-none bg-transparent px-2 py-1 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/50 pt-1.5">
              <div className="flex items-center gap-1.5">
                <input
                  id={fileInputId}
                  type="file"
                  multiple
                  accept={ACCEPTED_DOCUMENT_EXTENSIONS}
                  className="hidden"
                  onChange={(e) => {
                    void handleFilesSelected(e.target.files);
                    e.target.value = "";
                  }}
                />
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={thinking || parsingFiles || uploadedDocs.length >= MAX_UPLOAD_FILES}
                  onClick={() => document.getElementById(fileInputId)?.click()}
                  className="h-7 cursor-pointer gap-1.5 px-2 text-xs text-muted-foreground hover:text-foreground"
                >
                  {parsingFiles ? (
                    <Spinner className="size-3.5" />
                  ) : (
                    <Paperclip className="size-3.5" />
                  )}
                  <span>{parsingFiles ? "Reading file..." : "Attach files"}</span>
                </Button>
                <span className="hidden text-[11px] text-muted-foreground/75 sm:inline">
                  PDF, DOCX, XLSX, CSV
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                {request.mode === "interview" && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      request.onComplete?.();
                      onClose?.();
                    }}
                    className="h-7 cursor-pointer text-xs"
                  >
                    Done
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  disabled={thinking || parsingFiles || (!inputText.trim() && uploadedDocs.length === 0)}
                  onClick={() => void handleSendTurn()}
                  className="h-7 cursor-pointer gap-1.5 rounded-full px-3 text-xs"
                >
                  <Send className="size-3" />
                  <span>Send</span>
                </Button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
