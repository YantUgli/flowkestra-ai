import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import {
  Building2,
  ExternalLink,
  Globe,
  Mail,
  MapPin,
  MessageSquare,
  Pencil,
  Phone,
  Plus,
  Sparkles,
  Tag,
  User,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { formatCurrencyAmount } from "@/convex/lib/crm_form_calc.ts";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import {
  CALM_CARD_CLASS,
  ContactAvatar,
  StagePill,
  TagBadge,
  buildTagColorMap,
  formatDealMoney,
} from "./crm-shared-ui.tsx";

type EditableCompanyField =
  | "domain"
  | "website"
  | "industry"
  | "size"
  | "phone"
  | "address"
  | "notes";

function getSafeExternalUrl(raw?: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return null;
}

/**
 * Right-hand Company 360° drawer displaying account KPIs, editable firmographics,
 * owner/tags controls, and linked contacts with quick 360° and Chat actions.
 */
export default function Company360Drawer({
  workspaceId,
  companyId,
  onClose,
  onOpenContact360,
  onOpenChat,
  onAskCopilot,
}: {
  workspaceId: Id<"workspaces">;
  companyId: Id<"crmCompanies"> | null;
  onClose: () => void;
  onOpenContact360?: (
    contactId: Id<"crmContacts">,
    orderedIds?: Id<"crmContacts">[],
  ) => void;
  onOpenChat?: (contactId: Id<"crmContacts">) => void;
  onAskCopilot?: (prompt: string) => void;
}) {
  const data = useQuery(
    api.crm_companies.getCompany360,
    companyId ? { workspaceId, companyId } : "skip",
  );
  const membersData = useQuery(api.members.list, { workspaceId });
  const workspaceTagsData = useQuery(api.crm.listWorkspaceTags, { workspaceId });

  const updateCompany = useMutation(api.crm_companies.updateCompany);
  const deleteCompany = useMutation(api.crm_companies.deleteCompany);

  const [tab, setTab] = useState<"overview" | "people">("overview");
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [domainDraft, setDomainDraft] = useState("");
  const [websiteDraft, setWebsiteDraft] = useState("");
  const [industryDraft, setIndustryDraft] = useState("");
  const [sizeDraft, setSizeDraft] = useState("");
  const [phoneDraft, setPhoneDraft] = useState("");
  const [addressDraft, setAddressDraft] = useState("");
  const [notesDraft, setNotesDraft] = useState("");
  const [tagInput, setTagInput] = useState("");

  const lastCompanyIdRef = useRef<string | null>(null);

  useEffect(() => {
    const co = data?.company;
    if (!co) return;
    if (lastCompanyIdRef.current !== co._id) {
      lastCompanyIdRef.current = co._id;
      setTab("overview");
      setEditingName(false);
      setNameDraft(co.name);
      setDomainDraft(co.domain ?? "");
      setWebsiteDraft(co.website ?? "");
      setIndustryDraft(co.industry ?? "");
      setSizeDraft(co.size ?? "");
      setPhoneDraft(co.phone ?? "");
      setAddressDraft(co.address ?? "");
      setNotesDraft(co.notes ?? "");
      setTagInput("");
    }
  }, [data?.company]);

  useEffect(() => {
    if (!companyId) {
      lastCompanyIdRef.current = null;
    }
  }, [companyId]);

  const tagColorMap = useMemo(
    () => buildTagColorMap(workspaceTagsData?.tags),
    [workspaceTagsData?.tags],
  );

  const pipelineMap = useMemo(() => {
    const map = new Map<
      Id<"crmPipelines">,
      NonNullable<typeof data>["pipelines"][number]
    >();
    for (const p of data?.pipelines ?? []) {
      map.set(p._id, p);
    }
    return map;
  }, [data?.pipelines]);

  const orderedContactIds = useMemo(
    () => (data?.contacts ?? []).map((c) => c._id),
    [data?.contacts],
  );

  const commitName = async () => {
    setEditingName(false);
    const co = data?.company;
    if (!co) return;
    const trimmed = nameDraft.trim();
    if (!trimmed) {
      setNameDraft(co.name);
      return;
    }
    if (trimmed === co.name) return;
    try {
      await updateCompany({
        companyId: co._id,
        workspaceId,
        name: trimmed,
      });
      toast.success("Company name updated");
    } catch (error) {
      setNameDraft(co.name);
      toast.error(getErrorMessage(error, "Could not update company name"));
    }
  };

  const commitField = async (
    field: EditableCompanyField,
    draftValue: string,
    revert: (saved: string) => void,
    label: string,
  ) => {
    const co = data?.company;
    if (!co) return;
    const saved = co[field] ?? "";
    const trimmed = draftValue.trim();
    if (trimmed === saved) {
      if (draftValue !== saved) revert(saved);
      return;
    }
    try {
      await updateCompany({
        companyId: co._id,
        workspaceId,
        [field]: trimmed,
      });
      toast.success(label);
    } catch (error) {
      revert(saved);
      toast.error(getErrorMessage(error, `Could not save ${label.toLowerCase()}`));
    }
  };

  const handleOwnerChange = async (nextVal: string) => {
    const co = data?.company;
    if (!co) return;
    try {
      if (nextVal === "unassigned") {
        await updateCompany({
          companyId: co._id,
          workspaceId,
          clearAssignedTo: true,
        });
        toast.success("Owner unassigned");
      } else {
        await updateCompany({
          companyId: co._id,
          workspaceId,
          assignedTo: nextVal as Id<"users">,
        });
        toast.success("Owner updated");
      }
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not update owner"));
    }
  };

  const handleAddTag = async (e: React.FormEvent) => {
    e.preventDefault();
    const co = data?.company;
    const nextTag = tagInput.trim();
    if (!co || !nextTag) return;
    if (co.tags.some((t) => t.toLowerCase() === nextTag.toLowerCase())) {
      setTagInput("");
      return;
    }
    try {
      await updateCompany({
        companyId: co._id,
        workspaceId,
        tags: [...co.tags, nextTag],
      });
      setTagInput("");
      toast.success("Tag added");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not add tag"));
    }
  };

  const handleRemoveTag = async (tagToRemove: string) => {
    const co = data?.company;
    if (!co) return;
    try {
      await updateCompany({
        companyId: co._id,
        workspaceId,
        tags: co.tags.filter((t) => t !== tagToRemove),
      });
      toast.success("Tag removed");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not remove tag"));
    }
  };

  const safeWebsiteUrl = getSafeExternalUrl(data?.company.website);

  return (
    <Sheet open={Boolean(companyId)} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-[600px]"
      >
        <SheetTitle className="sr-only">
          {data?.company.name ? `${data.company.name} — Company 360°` : "Company 360°"}
        </SheetTitle>
        <SheetDescription className="sr-only">
          Unified B2B account overview, firmographics, pipeline rollups, and linked contacts.
        </SheetDescription>

        {data === undefined ? (
          <div className="flex flex-1 items-center justify-center">
            <Spinner className="size-6" />
          </div>
        ) : !data ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
            <p className="text-sm font-medium">Company not found</p>
            <Button size="sm" variant="outline" onClick={onClose}>
              Close
            </Button>
          </div>
        ) : (
          <>
            {/* Header */}
            <div className="space-y-3 border-b bg-card/30 px-5 pt-5 pb-4 pr-12">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-border/70 bg-muted/60 text-foreground">
                    <Building2 className="size-5" />
                  </div>
                  <div className="min-w-0">
                    {editingName ? (
                      <Input
                        autoFocus
                        value={nameDraft}
                        onChange={(e) => setNameDraft(e.target.value)}
                        onBlur={() => void commitName()}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.currentTarget.blur();
                          } else if (e.key === "Escape") {
                            setNameDraft(data.company.name);
                            setEditingName(false);
                          }
                        }}
                        className="h-8 text-base font-semibold"
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setNameDraft(data.company.name);
                          setEditingName(true);
                        }}
                        title="Click to rename company"
                        className="group flex max-w-full cursor-pointer items-center gap-1.5 text-left"
                      >
                        <span className="truncate text-base font-semibold text-foreground">
                          {data.company.name}
                        </span>
                        <Pencil className="size-3 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
                      </button>
                    )}

                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      {data.company.domain && <span>{data.company.domain}</span>}
                      {safeWebsiteUrl && (
                        <a
                          href={safeWebsiteUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-primary hover:underline"
                        >
                          <Globe className="size-3" />
                          <span>Website</span>
                          <ExternalLink className="size-2.5" />
                        </a>
                      )}
                      {data.company.isDemo && (
                        <Badge variant="outline" className="px-1.5 py-0 text-[10px]">
                          Demo
                        </Badge>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {onAskCopilot && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        onAskCopilot(
                          `Summarize our B2B account "${data.company.name}" (${data.stats.contactCount} contacts, ${formatCurrencyAmount(data.stats.openPipelineValue, data.currency)} open pipeline) and suggest next steps.`,
                        )
                      }
                      className="h-7 cursor-pointer gap-1 px-2 text-xs"
                    >
                      <Sparkles className="size-3 text-primary" />
                      <span>Co-Pilot</span>
                    </Button>
                  )}
                  <ConfirmDeleteButton
                    itemType="company"
                    itemName={data.company.name}
                    description={`Delete "${data.company.name}"? Linked contacts will remain in your directory without a company link.`}
                    size="icon"
                    className="size-7 cursor-pointer text-muted-foreground hover:text-destructive"
                    onConfirm={async () => {
                      await deleteCompany({
                        companyId: data.company._id,
                        workspaceId,
                      });
                      toast.success("Company deleted");
                      onClose();
                    }}
                  />
                </div>
              </div>

              {/* KPI Strip */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className={`${CALM_CARD_CLASS} px-3 py-2`}>
                  <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                    Contacts
                  </p>
                  <p className="mt-0.5 text-sm font-semibold tabular-nums">
                    {data.stats.contactCount}
                  </p>
                </div>
                <div className={`${CALM_CARD_CLASS} px-3 py-2`}>
                  <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                    Open Pipeline
                  </p>
                  <p className="mt-0.5 text-sm font-semibold tabular-nums">
                    {formatCurrencyAmount(
                      data.stats.openPipelineValue,
                      data.currency,
                    )}
                  </p>
                </div>
                <div className={`${CALM_CARD_CLASS} px-3 py-2`}>
                  <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                    Won Revenue
                  </p>
                  <p className="mt-0.5 text-sm font-semibold text-emerald-600 tabular-nums dark:text-emerald-400">
                    {formatCurrencyAmount(data.stats.wonRevenue, data.currency)}
                  </p>
                </div>
              </div>
            </div>

            {/* Tabs */}
            <Tabs
              value={tab}
              onValueChange={(v) => setTab(v as "overview" | "people")}
              className="flex min-h-0 flex-1 flex-col"
            >
              <div className="border-b px-5">
                <TabsList className="h-9 bg-transparent p-0">
                  <TabsTrigger
                    value="overview"
                    className="h-9 rounded-none border-b-2 border-transparent px-3 text-xs data-[state=active]:border-foreground data-[state=active]:bg-transparent data-[state=active]:shadow-none"
                  >
                    Overview
                  </TabsTrigger>
                  <TabsTrigger
                    value="people"
                    className="h-9 rounded-none border-b-2 border-transparent px-3 text-xs data-[state=active]:border-foreground data-[state=active]:bg-transparent data-[state=active]:shadow-none"
                  >
                    People ({data.contacts.length})
                  </TabsTrigger>
                </TabsList>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto p-5">
                <TabsContent value="overview" className="mt-0 space-y-4">
                  {/* Owner & Tags */}
                  <div className={`${CALM_CARD_CLASS} space-y-3 p-3.5`}>
                    <div className="space-y-1">
                      <Label className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                        <User className="size-3" /> Account Owner
                      </Label>
                      <Select
                        value={data.company.assignedTo ?? "unassigned"}
                        onValueChange={(val) => void handleOwnerChange(val)}
                      >
                        <SelectTrigger className="h-8 bg-background text-xs">
                          <SelectValue placeholder="Unassigned" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="unassigned">Unassigned</SelectItem>
                          {(membersData?.members ?? []).map((m) => (
                            <SelectItem key={m.userId} value={m.userId}>
                              {m.name || m.email || "Member"}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                        <Tag className="size-3" /> Tags
                      </Label>
                      {data.company.tags.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {data.company.tags.map((tag) => (
                            <TagBadge
                              key={tag}
                              name={tag}
                              colorByTagLower={tagColorMap}
                              onRemove={() => void handleRemoveTag(tag)}
                            />
                          ))}
                        </div>
                      )}
                      <form
                        onSubmit={(e) => void handleAddTag(e)}
                        className="flex items-center gap-1.5"
                      >
                        <Input
                          value={tagInput}
                          onChange={(e) => setTagInput(e.target.value)}
                          placeholder="Add tag (e.g. enterprise, vip)..."
                          className="h-7 bg-background text-xs"
                        />
                        <Button
                          type="submit"
                          size="sm"
                          variant="outline"
                          disabled={!tagInput.trim()}
                          className="h-7 cursor-pointer px-2 text-xs"
                        >
                          <Plus className="size-3" />
                        </Button>
                      </form>
                    </div>
                  </div>

                  {/* Firmographics */}
                  <div className={`${CALM_CARD_CLASS} space-y-3 p-3.5`}>
                    <p className="text-xs font-semibold text-foreground">
                      Company Details
                    </p>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <Label
                          htmlFor="co-domain"
                          className="text-[11px] font-medium text-muted-foreground"
                        >
                          Domain
                        </Label>
                        <Input
                          id="co-domain"
                          value={domainDraft}
                          onChange={(e) => setDomainDraft(e.target.value)}
                          onBlur={() =>
                            void commitField(
                              "domain",
                              domainDraft,
                              setDomainDraft,
                              "Domain saved",
                            )
                          }
                          placeholder="acme.com"
                          className="h-8 bg-background text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label
                          htmlFor="co-website"
                          className="text-[11px] font-medium text-muted-foreground"
                        >
                          Website
                        </Label>
                        <Input
                          id="co-website"
                          type="url"
                          value={websiteDraft}
                          onChange={(e) => setWebsiteDraft(e.target.value)}
                          onBlur={() =>
                            void commitField(
                              "website",
                              websiteDraft,
                              setWebsiteDraft,
                              "Website saved",
                            )
                          }
                          placeholder="https://acme.com"
                          className="h-8 bg-background text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label
                          htmlFor="co-industry"
                          className="text-[11px] font-medium text-muted-foreground"
                        >
                          Industry
                        </Label>
                        <Input
                          id="co-industry"
                          value={industryDraft}
                          onChange={(e) => setIndustryDraft(e.target.value)}
                          onBlur={() =>
                            void commitField(
                              "industry",
                              industryDraft,
                              setIndustryDraft,
                              "Industry saved",
                            )
                          }
                          placeholder="Manufacturing"
                          className="h-8 bg-background text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label
                          htmlFor="co-size"
                          className="text-[11px] font-medium text-muted-foreground"
                        >
                          Company Size
                        </Label>
                        <Input
                          id="co-size"
                          value={sizeDraft}
                          onChange={(e) => setSizeDraft(e.target.value)}
                          onBlur={() =>
                            void commitField(
                              "size",
                              sizeDraft,
                              setSizeDraft,
                              "Company size saved",
                            )
                          }
                          placeholder="50-200 employees"
                          className="h-8 bg-background text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label
                          htmlFor="co-phone"
                          className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground"
                        >
                          <Phone className="size-3" /> Phone
                        </Label>
                        <Input
                          id="co-phone"
                          value={phoneDraft}
                          onChange={(e) => setPhoneDraft(e.target.value)}
                          onBlur={() =>
                            void commitField(
                              "phone",
                              phoneDraft,
                              setPhoneDraft,
                              "Phone saved",
                            )
                          }
                          placeholder="62215551234"
                          className="h-8 bg-background text-xs"
                        />
                      </div>
                      <div className="space-y-1 sm:col-span-2">
                        <Label
                          htmlFor="co-address"
                          className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground"
                        >
                          <MapPin className="size-3" /> Address
                        </Label>
                        <Input
                          id="co-address"
                          value={addressDraft}
                          onChange={(e) => setAddressDraft(e.target.value)}
                          onBlur={() =>
                            void commitField(
                              "address",
                              addressDraft,
                              setAddressDraft,
                              "Address saved",
                            )
                          }
                          placeholder="Jl. Sudirman No. 1, Jakarta"
                          className="h-8 bg-background text-xs"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <Label
                          htmlFor="co-notes"
                          className="text-[11px] font-medium text-muted-foreground"
                        >
                          Account Notes
                        </Label>
                        {notesDraft.trim() !== (data.company.notes ?? "") && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              void commitField(
                                "notes",
                                notesDraft,
                                setNotesDraft,
                                "Notes saved",
                              )
                            }
                            className="h-6 cursor-pointer px-2 text-[11px]"
                          >
                            Save Notes
                          </Button>
                        )}
                      </div>
                      <Textarea
                        id="co-notes"
                        rows={3}
                        value={notesDraft}
                        onChange={(e) => setNotesDraft(e.target.value)}
                        onBlur={() =>
                          void commitField(
                            "notes",
                            notesDraft,
                            setNotesDraft,
                            "Notes saved",
                          )
                        }
                        placeholder="Key buying committee context, renewal date, or account notes..."
                        className="bg-background text-xs"
                      />
                    </div>
                  </div>
                </TabsContent>

                <TabsContent value="people" className="mt-0 space-y-2.5">
                  {data.contacts.length === 0 ? (
                    <div
                      className={`${CALM_CARD_CLASS} flex flex-col items-center justify-center gap-2 py-10 text-center`}
                    >
                      <Users className="size-6 text-muted-foreground/50" />
                      <p className="text-xs text-muted-foreground">
                        No contacts linked to {data.company.name} yet.
                      </p>
                    </div>
                  ) : (
                    data.contacts.map((contact) => {
                      const pipeline = pipelineMap.get(contact.pipelineId);
                      const stages = pipeline?.stages ?? [];
                      const dealLabel = formatDealMoney(
                        contact.dealValue,
                        contact.currency ?? data.currency,
                      );
                      return (
                        <div
                          key={contact._id}
                          className={`${CALM_CARD_CLASS} flex flex-col gap-2.5 p-3 sm:flex-row sm:items-center sm:justify-between`}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <ContactAvatar
                              name={contact.name}
                              source={contact.source}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="truncate text-sm font-medium text-foreground">
                                  {contact.name}
                                </span>
                                {stages.length > 0 && (
                                  <StagePill
                                    stageId={contact.stageId}
                                    stages={stages}
                                    compact
                                  />
                                )}
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-muted-foreground">
                                {contact.email && (
                                  <span className="inline-flex items-center gap-1 truncate">
                                    <Mail className="size-3 shrink-0" />
                                    {contact.email}
                                  </span>
                                )}
                                {contact.phone && (
                                  <span className="inline-flex items-center gap-1">
                                    <Phone className="size-3 shrink-0" />+
                                    {contact.phone}
                                  </span>
                                )}
                                {dealLabel && (
                                  <span className="font-medium text-foreground tabular-nums">
                                    {dealLabel}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5">
                            {onOpenContact360 && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  onOpenContact360(
                                    contact._id,
                                    orderedContactIds,
                                  )
                                }
                                className="h-7 cursor-pointer px-2 text-xs"
                              >
                                Contact 360°
                              </Button>
                            )}
                            {onOpenChat && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  onClose();
                                  onOpenChat(contact._id);
                                }}
                                className="h-7 cursor-pointer gap-1 px-2 text-xs"
                              >
                                <MessageSquare className="size-3" />
                                <span>Open Chat</span>
                              </Button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </TabsContent>
              </div>
            </Tabs>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
