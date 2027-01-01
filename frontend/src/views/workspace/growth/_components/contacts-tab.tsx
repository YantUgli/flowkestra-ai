import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import {
  ArrowUpDown,
  Check,
  Copy,
  Download,
  GitMerge,
  Kanban,
  MessageSquare,
  MoreHorizontal,
  Pencil,
  Plus,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  User,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Doc, Id } from "@/convex/_generated/dataModel.d.ts";
import { ConfirmDeleteButton, ConfirmDeleteDialog } from "@/components/confirm-delete.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Checkbox } from "@/components/ui/checkbox.tsx";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu.tsx";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from "@/components/ui/context-menu.tsx";
import {
  CALM_CARD_CLASS,
  ContactAvatar,
  StagePill,
  TagBadge,
  buildTagColorMap,
  formatDealMoney,
  sortContactFieldDefinitions,
} from "./crm-shared-ui.tsx";
import CompaniesView from "./companies-view.tsx";
import { CompanyCombobox, CompanyPillButton } from "./company-combobox.tsx";
import { CustomFieldInput } from "./custom-field-input.tsx";
import {
  CalmDropdownIconButton,
  CalmFilterPopoverButton,
  CalmSearchPopover,
  CalmToolbarHeader,
  CalmTooltipIconButton,
} from "./crm-toolbar-controls.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.tsx";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { getErrorMessage } from "@/lib/errors.ts";

type ContactFormState = {
  name: string;
  phone: string;
  email: string;
  company: string;
  companyId?: Id<"crmCompanies">;
  pipelineId: string;
  stageId: string;
  dealValue: string;
  tags: string;
  assignedTo: string;
  notes: string;
  customFields: Record<string, string>;
};

export default function ContactsTab({
  workspaceId,
  customerType,
  onOpenChat,
  onOpenContact360,
  onOpenCompany360,
  onViewInPipeline,
  onAskCopilot,
  highlightContactId,
  copilotSearch,
}: {
  workspaceId: Id<"workspaces">;
  customerType?: "b2c" | "b2b" | "both";
  onOpenChat: (contactId: Id<"crmContacts">) => void;
  onOpenContact360?: (contactId: Id<"crmContacts">, orderedIds?: Id<"crmContacts">[]) => void;
  onOpenCompany360?: (companyId: Id<"crmCompanies">) => void;
  onViewInPipeline?: (contactId: Id<"crmContacts">) => void;
  onAskCopilot?: (prompt: string) => void;
  highlightContactId?: string | null;
  copilotSearch?: { id: string; query: string } | null;
}) {
  const showCompanies = customerType !== "b2c";
  const [directoryView, setDirectoryView] = useState<"people" | "companies">("people");
  const [prevShowCompanies, setPrevShowCompanies] = useState(showCompanies);
  if (showCompanies !== prevShowCompanies) {
    setPrevShowCompanies(showCompanies);
    if (!showCompanies && directoryView !== "people") {
      setDirectoryView("people");
    }
  }
  const activeDirectoryView = showCompanies ? directoryView : "people";
  const [search, setSearch] = useState("");
  const lastSearchIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!copilotSearch || lastSearchIdRef.current === copilotSearch.id) return;
    lastSearchIdRef.current = copilotSearch.id;
    setSearch(copilotSearch.query);
  }, [copilotSearch]);
  const contacts = useQuery(api.crm.listContacts, {
    workspaceId,
    search: search.trim() || undefined,
  });
  const pipelines = useQuery(api.crm.listPipelines, { workspaceId });
  const membersData = useQuery(api.members.list, { workspaceId });
  const workspaceTagsData = useQuery(api.crm.listWorkspaceTags, { workspaceId });
  const settings = useQuery(api.crm.getSettings, { workspaceId });
  const fieldDefs = useMemo(
    () => sortContactFieldDefinitions(settings?.contactFieldDefinitions),
    [settings?.contactFieldDefinitions],
  );
  const tagColorMap = useMemo(
    () => buildTagColorMap(workspaceTagsData?.tags),
    [workspaceTagsData?.tags],
  );

  const createContact = useMutation(api.crm.createContact);
  const updateContact = useMutation(api.crm.updateContact);
  const moveContactStage = useMutation(api.crm.moveContactStage);
  const deleteContact = useMutation(api.crm.deleteContact);
  const bulkImportContacts = useMutation(api.crm.bulkImportContacts);
  const bulkUpdateContacts = useMutation(api.crm.bulkUpdateContacts);
  const mergeContacts = useMutation(api.crm.mergeContacts);

  const [stageFilter, setStageFilter] = useState<string>("all");
  const [tagFilter, setTagFilter] = useState<string>("all");
  const [ownerFilter, setOwnerFilter] = useState<string>("all");
  const [sortKey, setSortKey] = useState<"name" | "dealValue" | "stage" | "updatedAt">("updatedAt");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [selectedIds, setSelectedIds] = useState<Set<Id<"crmContacts">>>(new Set());
  const [bulkTagInput, setBulkTagInput] = useState("");
  const [deleteDialogState, setDeleteDialogState] = useState<
    | { mode: "single"; contactId: Id<"crmContacts">; name: string }
    | { mode: "bulk"; count: number }
    | null
  >(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importCsvText, setImportCsvText] = useState("");
  const [importing, setImporting] = useState(false);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingContact, setEditingContact] =
    useState<Doc<"crmContacts"> | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<ContactFormState>({
    name: "",
    phone: "",
    email: "",
    company: "",
    companyId: undefined,
    pipelineId: "",
    stageId: "",
    dealValue: "",
    tags: "",
    assignedTo: "unassigned",
    notes: "",
    customFields: {},
  });

  const defaultPipeline = useMemo(
    () => pipelines?.find((p) => p.isDefault) ?? pipelines?.[0] ?? null,
    [pipelines],
  );

  const pipelineMap = useMemo(() => {
    const map = new Map<Id<"crmPipelines">, NonNullable<typeof pipelines>[number]>();
    for (const p of pipelines ?? []) {
      map.set(p._id, p);
    }
    return map;
  }, [pipelines]);

  const memberNameMap = useMemo(() => {
    const map = new Map<Id<"users">, string>();
    for (const m of membersData?.members ?? []) {
      map.set(m.userId, m.name || m.email || "Member");
    }
    return map;
  }, [membersData]);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const c of contacts ?? []) {
      for (const t of c.tags) set.add(t);
    }
    return Array.from(set).sort();
  }, [contacts]);

  const allStages = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of pipelines ?? []) {
      for (const s of p.stages) {
        if (!map.has(s.id)) map.set(s.id, s.name);
      }
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [pipelines]);

  const filteredContacts = useMemo(() => {
    const filtered = (contacts ?? []).filter((c) => {
      if (stageFilter !== "all" && c.stageId !== stageFilter) return false;
      if (tagFilter !== "all" && !c.tags.includes(tagFilter)) return false;
      if (ownerFilter === "unassigned" && c.assignedTo) return false;
      if (
        ownerFilter !== "all" &&
        ownerFilter !== "unassigned" &&
        c.assignedTo !== ownerFilter
      ) {
        return false;
      }
      return true;
    });
    return filtered.slice().sort((a, b) => {
      let cmp: number;
      if (sortKey === "name") {
        cmp = a.name.localeCompare(b.name);
      } else if (sortKey === "dealValue") {
        cmp = (a.dealValue ?? -1) - (b.dealValue ?? -1);
      } else if (sortKey === "stage") {
        cmp = a.stageId.localeCompare(b.stageId);
      } else {
        cmp = a.updatedAt.localeCompare(b.updatedAt);
      }
      return sortDir === "asc" ? cmp : -cmp;
    });
  }, [contacts, stageFilter, tagFilter, ownerFilter, sortKey, sortDir]);

  const orderedContactIds = useMemo(
    () => filteredContacts.map((c) => c._id),
    [filteredContacts],
  );

  const toggleSort = (key: "name" | "dealValue" | "stage" | "updatedAt") => {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir(key === "name" ? "asc" : "desc");
    }
  };

  const toggleSelected = (id: Id<"crmContacts">) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleExportCsv = (overrideRows?: typeof filteredContacts) => {
    const rows = overrideRows ?? filteredContacts;
    if (rows.length === 0) {
      toast.info("No contacts to export");
      return;
    }
    const esc = (val: string | undefined) => {
      const s = (val ?? "").replace(/"/g, '""');
      return `"${s}"`;
    };
    const header = [
      "Name",
      "Phone",
      "Email",
      "Company",
      "Stage",
      "Tags",
      "UTM Source",
      "UTM Medium",
      "UTM Campaign",
      "Notes",
      ...fieldDefs.map((d) => esc(d.label)),
    ];
    const lines = [
      header.join(","),
      ...rows.map((c) =>
        [
          esc(c.name),
          esc(c.phone ? `+${c.phone}` : ""),
          esc(c.email),
          esc(c.company),
          esc(c.stageId),
          esc(c.tags.join("; ")),
          esc(c.utmSource),
          esc(c.utmMedium),
          esc(c.utmCampaign),
          esc(c.notes),
          ...fieldDefs.map((d) => esc(c.customFields?.[d.key])),
        ].join(","),
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `contacts-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${rows.length} contacts`);
  };

  const handleImportCsv = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawLines = importCsvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (rawLines.length === 0) return;

    const parseLine = (line: string) =>
      line.split(",").map((cell) => cell.trim().replace(/^"|"$/g, ""));

    const first = parseLine(rawLines[0]!).map((h) => h.toLowerCase());
    const hasHeader = first.some((h) => h === "name" || h === "phone" || h === "email");
    const dataLines = hasHeader ? rawLines.slice(1) : rawLines;

    const idxName = hasHeader ? Math.max(0, first.indexOf("name")) : 0;
    const idxPhone = hasHeader ? first.indexOf("phone") : 1;
    const idxEmail = hasHeader ? first.indexOf("email") : 2;
    const idxCompany = hasHeader ? first.indexOf("company") : 3;
    const idxTags = hasHeader ? first.indexOf("tags") : 4;

    const rows = dataLines.map((line) => {
      const cols = parseLine(line);
      return {
        name: cols[idxName] ?? "",
        phone: idxPhone >= 0 ? cols[idxPhone] : undefined,
        email: idxEmail >= 0 ? cols[idxEmail] : undefined,
        company: idxCompany >= 0 ? cols[idxCompany] : undefined,
        tags:
          idxTags >= 0 && cols[idxTags]
            ? cols[idxTags]!.split(";").map((t) => t.trim()).filter(Boolean)
            : [],
      };
    });

    setImporting(true);
    try {
      const res = await bulkImportContacts({ workspaceId, rows });
      toast.success(`Imported ${res.created} contacts (${res.skipped} skipped/duplicates)`);
      setImportCsvText("");
      setImportOpen(false);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not import contacts"));
    } finally {
      setImporting(false);
    }
  };

  const formStages = useMemo(() => {
    const p =
      (form.pipelineId
        ? pipelineMap.get(form.pipelineId as Id<"crmPipelines">)
        : defaultPipeline) ?? defaultPipeline;
    return (p?.stages ?? []).slice().sort((a, b) => a.order - b.order);
  }, [form.pipelineId, pipelineMap, defaultPipeline]);

  const openCreateDialog = () => {
    const p = defaultPipeline;
    setEditingContact(null);
    setForm({
      name: "",
      phone: "",
      email: "",
      company: "",
      companyId: undefined,
      pipelineId: p?._id ?? "",
      stageId: p?.stages[0]?.id ?? "new_lead",
      dealValue: "",
      tags: "",
      assignedTo: "unassigned",
      notes: "",
      customFields: {},
    });
    setDialogOpen(true);
  };

  const openEditDialog = (contact: Doc<"crmContacts">) => {
    setEditingContact(contact);
    setForm({
      name: contact.name,
      phone: contact.phone ?? "",
      email: contact.email ?? "",
      company: contact.company ?? "",
      companyId: contact.companyId,
      pipelineId: contact.pipelineId,
      stageId: contact.stageId,
      dealValue:
        contact.dealValue !== undefined ? String(contact.dealValue) : "",
      tags: contact.tags.join(", "),
      assignedTo: contact.assignedTo ?? "unassigned",
      notes: contact.notes ?? "",
      customFields: contact.customFields ? { ...contact.customFields } : {},
    });
    setDialogOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    for (const def of fieldDefs) {
      if (def.required && !(form.customFields[def.key] ?? "").trim()) {
        toast.error(`${def.label} is required`);
        return;
      }
    }
    setSaving(true);
    try {
      const parsedValue = form.dealValue.trim()
        ? Number(form.dealValue)
        : undefined;
      const tags = form.tags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
      const assignedTo =
        form.assignedTo !== "unassigned"
          ? (form.assignedTo as Id<"users">)
          : undefined;

      if (editingContact) {
        const trimmedCompany = form.company.trim();
        await updateContact({
          contactId: editingContact._id,
          workspaceId,
          name: form.name.trim(),
          phone: form.phone.trim(),
          email: form.email.trim(),
          company: trimmedCompany || undefined,
          companyId: form.companyId,
          clearCompany: trimmedCompany === "" && !form.companyId,
          pipelineId: form.pipelineId
            ? (form.pipelineId as Id<"crmPipelines">)
            : undefined,
          stageId: form.stageId || undefined,
          dealValue:
            parsedValue !== undefined && Number.isFinite(parsedValue)
              ? parsedValue
              : undefined,
          tags,
          assignedTo,
          notes: form.notes.trim(),
          customFields: form.customFields,
        });
        toast.success("Contact updated");
      } else {
        await createContact({
          workspaceId,
          name: form.name.trim(),
          phone: form.phone.trim() || undefined,
          email: form.email.trim() || undefined,
          company: form.company.trim() || undefined,
          companyId: form.companyId,
          pipelineId: form.pipelineId
            ? (form.pipelineId as Id<"crmPipelines">)
            : undefined,
          stageId: form.stageId || undefined,
          dealValue:
            parsedValue !== undefined && Number.isFinite(parsedValue)
              ? parsedValue
              : undefined,
          tags,
          assignedTo,
          notes: form.notes.trim() || undefined,
          customFields: form.customFields,
          source: "manual",
        });
        toast.success("Contact created");
      }
      setDialogOpen(false);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not save contact"));
    } finally {
      setSaving(false);
    }
  };

  const activeDirectoryFilterCount =
    Number(stageFilter !== "all") +
    Number(tagFilter !== "all") +
    Number(ownerFilter !== "all");

  const viewSwitcher = showCompanies ? (
    <div
      role="tablist"
      aria-label="Directory view"
      className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-muted/40 p-0.5 text-xs"
    >
      <button
        type="button"
        role="tab"
        aria-selected={activeDirectoryView === "people"}
        onClick={() => setDirectoryView("people")}
        className={`cursor-pointer rounded-lg px-2.5 py-1 font-medium transition-colors ${
          activeDirectoryView === "people"
            ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground shadow-[inset_2.5px_0_0_var(--primary)]"
            : "text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
        }`}
      >
        People
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={activeDirectoryView === "companies"}
        onClick={() => setDirectoryView("companies")}
        className={`cursor-pointer rounded-lg px-2.5 py-1 font-medium transition-colors ${
          activeDirectoryView === "companies"
            ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground shadow-[inset_2.5px_0_0_var(--primary)]"
            : "text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
        }`}
      >
        Companies
      </button>
    </div>
  ) : null;

  if (showCompanies && activeDirectoryView === "companies") {
    return (
      <CompaniesView
        workspaceId={workspaceId}
        viewSwitcher={viewSwitcher}
        onOpenCompany360={onOpenCompany360}
        onAskCopilot={onAskCopilot}
      />
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Unified 1-Row Directory Bar */}
      <CalmToolbarHeader
        left={
          <div className="flex min-w-0 items-center gap-3">
            {viewSwitcher}
            {contacts ? (
              <span className="text-xs font-medium text-foreground tabular-nums">
                {filteredContacts.length}{" "}
                <span className="font-normal text-muted-foreground">
                  {filteredContacts.length === 1 ? "contact" : "contacts"}
                  {filteredContacts.length !== contacts.length &&
                    ` of ${contacts.length}`}
                </span>
              </span>
            ) : (
              <span className="text-xs text-muted-foreground">Directory</span>
            )}
          </div>
        }
        right={
          <>
            <CalmSearchPopover
              value={search}
              onChange={setSearch}
              placeholder="Search contacts, phone, or tag..."
              tooltipLabel="Search contacts"
            />

            <CalmFilterPopoverButton
              activeCount={activeDirectoryFilterCount}
              tooltipLabel="Filter contacts"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">Filter Directory</span>
                {activeDirectoryFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setStageFilter("all");
                      setTagFilter("all");
                      setOwnerFilter("all");
                    }}
                    className="cursor-pointer text-[11px] text-muted-foreground hover:text-foreground"
                  >
                    Reset
                  </button>
                )}
              </div>
              <div className="space-y-1.5">
                <Label className="text-[11px] text-muted-foreground">Stage</Label>
                <Select value={stageFilter} onValueChange={setStageFilter}>
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue placeholder="All stages" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Stages</SelectItem>
                    {allStages.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-[11px] text-muted-foreground">Tag</Label>
                <Select value={tagFilter} onValueChange={setTagFilter}>
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue placeholder="All tags" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Tags</SelectItem>
                    {allTags.map((t) => (
                      <SelectItem key={t} value={t}>
                        {t}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-[11px] text-muted-foreground">Owner</Label>
                <Select value={ownerFilter} onValueChange={setOwnerFilter}>
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue placeholder="All owners" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Owners</SelectItem>
                    <SelectItem value="unassigned">Unassigned</SelectItem>
                    {(membersData?.members ?? []).map((m) => (
                      <SelectItem key={m.userId} value={m.userId}>
                        {m.name || m.email || "Member"}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </CalmFilterPopoverButton>

            <CalmDropdownIconButton
              label="Import / Export CSV"
              icon={<MoreHorizontal className="size-3.5" />}
              contentClassName="w-44"
            >
              <DropdownMenuItem onClick={() => setImportOpen(true)}>
                <Upload className="mr-2 size-3.5" />
                <span>Import CSV</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleExportCsv()}>
                <Download className="mr-2 size-3.5" />
                <span>Export CSV</span>
              </DropdownMenuItem>
            </CalmDropdownIconButton>

            <CalmTooltipIconButton
              variant="ink"
              label="New Contact"
              icon={<Plus className="size-4" />}
              onClick={openCreateDialog}
            />
          </>
        }
      />

      {/* Bulk Action Bar */}
      {selectedIds.size > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-primary/5 px-4 py-2">
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
            <span>{selectedIds.size} selected</span>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-xs"
              onClick={() => setSelectedIds(new Set())}
            >
              Clear
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1">
              <Input
                value={bulkTagInput}
                onChange={(e) => setBulkTagInput(e.target.value)}
                placeholder="Tag name..."
                className="h-7 w-28 text-xs"
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!bulkTagInput.trim()}
                className="h-7 cursor-pointer gap-1 px-2 text-xs"
                onClick={async () => {
                  await bulkUpdateContacts({
                    workspaceId,
                    contactIds: Array.from(selectedIds),
                    action: "add_tag",
                    tag: bulkTagInput.trim(),
                  });
                  toast.success(`Tagged ${selectedIds.size} contacts`);
                  setBulkTagInput("");
                }}
              >
                <Tag className="size-3" /> Add Tag
              </Button>
            </div>
            <Select
              onValueChange={async (stageId) => {
                await bulkUpdateContacts({
                  workspaceId,
                  contactIds: Array.from(selectedIds),
                  action: "move_stage",
                  stageId,
                });
                toast.success(`Moved ${selectedIds.size} contacts`);
              }}
            >
              <SelectTrigger className="h-7 w-32 text-xs">
                <SelectValue placeholder="Move stage..." />
              </SelectTrigger>
              <SelectContent>
                {allStages.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {selectedIds.size >= 2 && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 cursor-pointer gap-1 px-2 text-xs"
                onClick={async () => {
                  const ids = Array.from(selectedIds);
                  await mergeContacts({
                    workspaceId,
                    primaryId: ids[0]!,
                    secondaryIds: ids.slice(1),
                  });
                  toast.success(`Merged ${ids.length} contacts`);
                  setSelectedIds(new Set());
                }}
              >
                <GitMerge className="size-3" /> Merge ({selectedIds.size})
              </Button>
            )}
            <ConfirmDeleteButton
              itemType="selected contacts"
              itemName={`${selectedIds.size} contacts`}
              size="sm"
              className="h-7 cursor-pointer text-xs"
              onConfirm={async () => {
                await bulkUpdateContacts({
                  workspaceId,
                  contactIds: Array.from(selectedIds),
                  action: "delete",
                });
                toast.success(`Deleted ${selectedIds.size} contacts`);
                setSelectedIds(new Set());
              }}
            />
          </div>
        </div>
      )}

      {/* Directory Table */}
      <div className="min-h-0 flex-1 overflow-auto p-4">
        {contacts === undefined ? (
          <div className="flex h-full items-center justify-center">
            <Spinner className="size-6" />
          </div>
        ) : filteredContacts.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 py-12 text-center text-muted-foreground">
            <Users className="size-8 opacity-40" />
            <p className="text-sm font-medium text-foreground">
              {search.trim() || stageFilter !== "all" || tagFilter !== "all" || ownerFilter !== "all"
                ? "No matching contacts"
                : "No contacts yet"}
            </p>
            <p className="max-w-xs text-xs">
              Add a contact manually, import a CSV, or connect WhatsApp so inbound leads are
              captured automatically.
            </p>
          </div>
        ) : (
          <div className={CALM_CARD_CLASS}>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">
                    <Checkbox
                      aria-label="Select all contacts"
                      checked={
                        filteredContacts.length > 0 &&
                        filteredContacts.every((c) => selectedIds.has(c._id))
                      }
                      onCheckedChange={(checked) => {
                        if (checked) {
                          setSelectedIds(new Set(filteredContacts.map((c) => c._id)));
                        } else {
                          setSelectedIds(new Set());
                        }
                      }}
                    />
                  </TableHead>
                  <TableHead>
                    <button
                      type="button"
                      onClick={() => toggleSort("name")}
                      className="inline-flex cursor-pointer items-center gap-1 hover:text-foreground"
                    >
                      <span>Contact</span>
                      <ArrowUpDown className="size-3 opacity-60" />
                    </button>
                  </TableHead>
                  <TableHead>Phone / Email</TableHead>
                  <TableHead>
                    <button
                      type="button"
                      onClick={() => toggleSort("stage")}
                      className="inline-flex cursor-pointer items-center gap-1 hover:text-foreground"
                    >
                      <span>Stage</span>
                      <ArrowUpDown className="size-3 opacity-60" />
                    </button>
                  </TableHead>
                  <TableHead>
                    <button
                      type="button"
                      onClick={() => toggleSort("dealValue")}
                      className="inline-flex cursor-pointer items-center gap-1 hover:text-foreground"
                    >
                      <span>Deal Value</span>
                      <ArrowUpDown className="size-3 opacity-60" />
                    </button>
                  </TableHead>
                  <TableHead>Tags</TableHead>
                  <TableHead>Owner</TableHead>
                  <TableHead>
                    <button
                      type="button"
                      onClick={() => toggleSort("updatedAt")}
                      className="inline-flex cursor-pointer items-center gap-1 hover:text-foreground"
                    >
                      <span>Updated</span>
                      <ArrowUpDown className="size-3 opacity-60" />
                    </button>
                  </TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredContacts.map((contact) => {
                  const pipeline = pipelineMap.get(contact.pipelineId) ?? defaultPipeline;
                  const stages = pipeline?.stages ?? [];
                  const isMultiSelected = selectedIds.size >= 2 && selectedIds.has(contact._id);
                  const isHighlighted = highlightContactId === contact._id;

                  return (
                    <ContextMenu key={contact._id}>
                      <ContextMenuTrigger asChild>
                        <TableRow
                          onDoubleClick={() => onOpenContact360?.(contact._id, orderedContactIds)}
                          className={`cursor-pointer ${
                            isHighlighted ? "bg-primary/10 ring-1 ring-inset ring-primary/50" : ""
                          }`}
                        >
                          <TableCell onClick={(e) => e.stopPropagation()}>
                            <Checkbox
                              aria-label={`Select ${contact.name}`}
                              checked={selectedIds.has(contact._id)}
                              onCheckedChange={() => toggleSelected(contact._id)}
                            />
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2.5 text-left">
                              <button
                                type="button"
                                onClick={() => onOpenContact360?.(contact._id, orderedContactIds)}
                                className="shrink-0 cursor-pointer"
                                aria-label={`Open ${contact.name} 360°`}
                              >
                                <ContactAvatar
                                  name={contact.name}
                                  source={contact.source}
                                  size="sm"
                                />
                              </button>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => onOpenContact360?.(contact._id, orderedContactIds)}
                                    className="cursor-pointer truncate text-left font-medium hover:underline"
                                  >
                                    {contact.name}
                                  </button>
                                  {contact.isDemo && (
                                    <span className="text-[10px] font-medium text-muted-foreground/70">
                                      Demo
                                    </span>
                                  )}
                                  {contact.optedOut && (
                                    <Badge
                                      variant="outline"
                                      className="border-red-500/40 bg-red-500/10 px-1.5 py-0 text-[10px] text-red-600 dark:text-red-400"
                                      title={contact.optOutReason ?? "Opted out"}
                                    >
                                      Opted Out
                                    </Badge>
                                  )}
                                </div>
                                {contact.company && (
                                  <div className="mt-0.5">
                                    <CompanyPillButton
                                      name={contact.company}
                                      companyId={contact.companyId}
                                      onOpenCompany={onOpenCompany360}
                                    />
                                  </div>
                                )}
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {contact.phone && <div>+{contact.phone}</div>}
                            {contact.email && <div>{contact.email}</div>}
                            {!contact.phone && !contact.email && "—"}
                          </TableCell>
                          <TableCell onClick={(e) => e.stopPropagation()}>
                            {pipeline ? (
                              <StagePill
                                stageId={contact.stageId}
                                stages={stages}
                                compact
                                onChangeStage={async (nextStageId) => {
                                  await moveContactStage({
                                    contactId: contact._id,
                                    workspaceId,
                                    pipelineId: pipeline._id,
                                    stageId: nextStageId,
                                  });
                                  toast.success("Stage updated");
                                }}
                              />
                            ) : (
                              <span className="text-xs text-muted-foreground">
                                {contact.stageId}
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="text-xs font-medium tabular-nums">
                            {formatDealMoney(contact.dealValue, contact.currency) || "—"}
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-wrap gap-1">
                              {contact.tags.length === 0 ? (
                                <span className="text-xs text-muted-foreground">—</span>
                              ) : (
                                contact.tags.map((tag) => (
                                  <TagBadge
                                    key={tag}
                                    name={tag}
                                    colorByTagLower={tagColorMap}
                                  />
                                ))
                              )}
                            </div>
                          </TableCell>
                          <TableCell onClick={(e) => e.stopPropagation()}>
                            <Select
                              value={contact.assignedTo ?? "unassigned"}
                              onValueChange={async (val) => {
                                const assignedTo =
                                  val === "unassigned" ? undefined : (val as Id<"users">);
                                await updateContact({
                                  contactId: contact._id,
                                  workspaceId,
                                  assignedTo,
                                });
                                toast.success(assignedTo ? "Owner updated" : "Unassigned");
                              }}
                            >
                              <SelectTrigger className="h-7 w-[124px] border-transparent bg-transparent text-xs text-muted-foreground shadow-none hover:border-border/70 hover:bg-muted/50 hover:text-foreground">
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
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground tabular-nums">
                            {new Date(contact.updatedAt).toLocaleDateString()}
                          </TableCell>
                          <TableCell
                            onClick={(e) => e.stopPropagation()}
                            className="text-right"
                          >
                            <div className="inline-flex items-center justify-end gap-1">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => onOpenChat(contact._id)}
                                className="h-7 cursor-pointer gap-1 px-2 text-xs"
                              >
                                <MessageSquare className="size-3" />
                                <span>Chat</span>
                              </Button>
                              {onOpenContact360 && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => onOpenContact360(contact._id, orderedContactIds)}
                                  className="h-7 cursor-pointer px-2 text-xs"
                                >
                                  360°
                                </Button>
                              )}
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                aria-label={`Edit ${contact.name}`}
                                onClick={() => openEditDialog(contact)}
                                className="size-7 cursor-pointer text-muted-foreground hover:text-foreground"
                              >
                                <Pencil className="size-3.5" />
                              </Button>
                              <ConfirmDeleteButton
                                itemType="contact"
                                itemName={contact.name}
                                size="icon"
                                className="size-7 cursor-pointer text-muted-foreground hover:text-destructive"
                                onConfirm={() =>
                                  deleteContact({
                                    contactId: contact._id,
                                    workspaceId,
                                  })
                                }
                              />
                            </div>
                          </TableCell>
                        </TableRow>
                      </ContextMenuTrigger>

                      {isMultiSelected ? (
                        <ContextMenuContent className="w-60">
                          <ContextMenuSub>
                            <ContextMenuSubTrigger>
                              <Kanban className="mr-2 size-3.5" />
                              <span>Move {selectedIds.size} to Stage</span>
                            </ContextMenuSubTrigger>
                            <ContextMenuSubContent className="w-44">
                              {allStages.map((s) => (
                                <ContextMenuItem
                                  key={s.id}
                                  onSelect={async () => {
                                    await bulkUpdateContacts({
                                      workspaceId,
                                      contactIds: Array.from(selectedIds),
                                      action: "move_stage",
                                      stageId: s.id,
                                    });
                                    toast.success(`Moved ${selectedIds.size} contacts to ${s.name}`);
                                  }}
                                >
                                  <span>{s.name}</span>
                                </ContextMenuItem>
                              ))}
                            </ContextMenuSubContent>
                          </ContextMenuSub>

                          <ContextMenuSub>
                            <ContextMenuSubTrigger>
                              <User className="mr-2 size-3.5" />
                              <span>Assign {selectedIds.size} to Owner</span>
                            </ContextMenuSubTrigger>
                            <ContextMenuSubContent className="w-44">
                              <ContextMenuItem
                                onSelect={async () => {
                                  await bulkUpdateContacts({
                                    workspaceId,
                                    contactIds: Array.from(selectedIds),
                                    action: "assign_owner",
                                    assignedTo: undefined,
                                  });
                                  toast.success(`Unassigned ${selectedIds.size} contacts`);
                                }}
                              >
                                <span>Unassigned</span>
                              </ContextMenuItem>
                              {(membersData?.members ?? []).map((m) => (
                                <ContextMenuItem
                                  key={m.userId}
                                  onSelect={async () => {
                                    await bulkUpdateContacts({
                                      workspaceId,
                                      contactIds: Array.from(selectedIds),
                                      action: "assign_owner",
                                      assignedTo: m.userId,
                                    });
                                    toast.success(
                                      `Assigned ${selectedIds.size} contacts to ${
                                        m.name || m.email || "Teammate"
                                      }`,
                                    );
                                  }}
                                >
                                  <span className="truncate">{m.name || m.email || "Member"}</span>
                                </ContextMenuItem>
                              ))}
                            </ContextMenuSubContent>
                          </ContextMenuSub>

                          <ContextMenuItem
                            onSelect={async () => {
                              const ids = Array.from(selectedIds);
                              await mergeContacts({
                                workspaceId,
                                primaryId: ids[0]!,
                                secondaryIds: ids.slice(1),
                              });
                              toast.success(`Merged ${ids.length} contacts`);
                              setSelectedIds(new Set());
                            }}
                          >
                            <GitMerge className="size-3.5" />
                            <span>Merge {selectedIds.size} Contacts</span>
                          </ContextMenuItem>

                          <ContextMenuItem
                            onSelect={() =>
                              handleExportCsv(
                                filteredContacts.filter((c) => selectedIds.has(c._id)),
                              )
                            }
                          >
                            <Download className="size-3.5" />
                            <span>Export {selectedIds.size} Selected CSV</span>
                          </ContextMenuItem>

                          <ContextMenuSeparator />

                          <ContextMenuItem
                            variant="destructive"
                            onSelect={() =>
                              setDeleteDialogState({ mode: "bulk", count: selectedIds.size })
                            }
                          >
                            <Trash2 className="size-3.5" />
                            <span>Delete {selectedIds.size} Contacts</span>
                          </ContextMenuItem>
                        </ContextMenuContent>
                      ) : (
                        <ContextMenuContent className="w-56">
                          {onOpenContact360 && (
                            <ContextMenuItem
                              onSelect={() => onOpenContact360(contact._id, orderedContactIds)}
                            >
                              <User className="size-3.5" />
                              <span>Open Contact 360°</span>
                              <ContextMenuShortcut>2×Click</ContextMenuShortcut>
                            </ContextMenuItem>
                          )}
                          <ContextMenuItem onSelect={() => onOpenChat(contact._id)}>
                            <MessageSquare className="size-3.5" />
                            <span>Open WhatsApp Chat</span>
                          </ContextMenuItem>
                          {onViewInPipeline && (
                            <ContextMenuItem onSelect={() => onViewInPipeline(contact._id)}>
                              <Kanban className="size-3.5" />
                              <span>View in Pipeline</span>
                            </ContextMenuItem>
                          )}

                          {pipeline && (
                            <ContextMenuSub>
                              <ContextMenuSubTrigger>
                                <Sparkles className="mr-2 size-3.5" />
                                <span>Move to Stage</span>
                              </ContextMenuSubTrigger>
                              <ContextMenuSubContent className="w-44">
                                {stages.map((s) => (
                                  <ContextMenuItem
                                    key={s.id}
                                    onSelect={async () => {
                                      await moveContactStage({
                                        contactId: contact._id,
                                        workspaceId,
                                        pipelineId: pipeline._id,
                                        stageId: s.id,
                                      });
                                      toast.success(`Moved ${contact.name} to ${s.name}`);
                                    }}
                                  >
                                    <span
                                      className="size-2 rounded-full"
                                      style={{ backgroundColor: s.color }}
                                    />
                                    <span>{s.name}</span>
                                    {contact.stageId === s.id && (
                                      <Check className="ml-auto size-3.5 text-primary" />
                                    )}
                                  </ContextMenuItem>
                                ))}
                              </ContextMenuSubContent>
                            </ContextMenuSub>
                          )}

                          <ContextMenuSub>
                            <ContextMenuSubTrigger>
                              <User className="mr-2 size-3.5" />
                              <span>Assign Owner</span>
                            </ContextMenuSubTrigger>
                            <ContextMenuSubContent className="w-44">
                              <ContextMenuItem
                                onSelect={async () => {
                                  await updateContact({
                                    contactId: contact._id,
                                    workspaceId,
                                    assignedTo: undefined,
                                  });
                                  toast.success("Owner unassigned");
                                }}
                              >
                                <span>Unassigned</span>
                              </ContextMenuItem>
                              {(membersData?.members ?? []).map((m) => (
                                <ContextMenuItem
                                  key={m.userId}
                                  onSelect={async () => {
                                    await updateContact({
                                      contactId: contact._id,
                                      workspaceId,
                                      assignedTo: m.userId,
                                    });
                                    toast.success(
                                      `Assigned to ${m.name || m.email || "Teammate"}`,
                                    );
                                  }}
                                >
                                  <span className="truncate">{m.name || m.email || "Member"}</span>
                                  {contact.assignedTo === m.userId && (
                                    <Check className="ml-auto size-3.5 text-primary" />
                                  )}
                                </ContextMenuItem>
                              ))}
                            </ContextMenuSubContent>
                          </ContextMenuSub>

                          {contact.phone && (
                            <ContextMenuItem
                              onSelect={() => {
                                void navigator.clipboard.writeText(`+${contact.phone}`);
                                toast.success("Phone copied");
                              }}
                            >
                              <Copy className="size-3.5" />
                              <span>Copy Phone</span>
                            </ContextMenuItem>
                          )}
                          {contact.email && (
                            <ContextMenuItem
                              onSelect={() => {
                                void navigator.clipboard.writeText(contact.email!);
                                toast.success("Email copied");
                              }}
                            >
                              <Copy className="size-3.5" />
                              <span>Copy Email</span>
                            </ContextMenuItem>
                          )}
                          {onAskCopilot && (
                            <ContextMenuItem
                              onSelect={() =>
                                onAskCopilot(
                                  `Review contact "${contact.name}"${
                                    contact.company ? ` (${contact.company})` : ""
                                  } and suggest the best next outreach or follow-up.`,
                                )
                              }
                            >
                              <Sparkles className="size-3.5 text-primary" />
                              <span>Ask AI Co-Pilot</span>
                            </ContextMenuItem>
                          )}

                          <ContextMenuSeparator />

                          <ContextMenuItem
                            variant="destructive"
                            onSelect={() =>
                              setDeleteDialogState({
                                mode: "single",
                                contactId: contact._id,
                                name: contact.name,
                              })
                            }
                          >
                            <Trash2 className="size-3.5" />
                            <span>Delete Contact</span>
                          </ContextMenuItem>
                        </ContextMenuContent>
                      )}
                    </ContextMenu>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      {/* Create / Edit Contact Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[85vh] max-w-md overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editingContact ? "Edit Contact" : "New Contact"}
            </DialogTitle>
            <DialogDescription>
              {editingContact
                ? "Update contact details, stage, and notes."
                : "Add a new contact to your Sales & Operations directory."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleSave(e)} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="contact-name">Name *</Label>
              <Input
                id="contact-name"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Budi Santoso"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="contact-phone">Phone / WhatsApp</Label>
                <Input
                  id="contact-phone"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="628123456789"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="contact-company">Company</Label>
                <CompanyCombobox
                  id="contact-company"
                  workspaceId={workspaceId}
                  value={{
                    companyId: form.companyId,
                    companyName: form.company,
                  }}
                  onChange={(next) =>
                    setForm({
                      ...form,
                      companyId: next.companyId,
                      company: next.companyName,
                    })
                  }
                  placeholder="PT Maju Jaya"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="contact-email">Email</Label>
                <Input
                  id="contact-email"
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="budi@company.com"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="contact-value">Deal Value</Label>
                <Input
                  id="contact-value"
                  type="number"
                  min={0}
                  value={form.dealValue}
                  onChange={(e) =>
                    setForm({ ...form, dealValue: e.target.value })
                  }
                  placeholder="1500"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Pipeline</Label>
                <Select
                  value={form.pipelineId}
                  onValueChange={(nextPipelineId) => {
                    const nextPipeline = pipelineMap.get(
                      nextPipelineId as Id<"crmPipelines">,
                    );
                    setForm({
                      ...form,
                      pipelineId: nextPipelineId,
                      stageId: nextPipeline?.stages[0]?.id ?? "new_lead",
                    });
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(pipelines ?? []).map((p) => (
                      <SelectItem key={p._id} value={p._id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Stage</Label>
                <Select
                  value={form.stageId}
                  onValueChange={(stageId) => setForm({ ...form, stageId })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {formStages.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Owner</Label>
                <Select
                  value={form.assignedTo}
                  onValueChange={(assignedTo) =>
                    setForm({ ...form, assignedTo })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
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
                <Label htmlFor="contact-tags">Tags (comma-separated)</Label>
                <Input
                  id="contact-tags"
                  value={form.tags}
                  onChange={(e) => setForm({ ...form, tags: e.target.value })}
                  placeholder="vip, whatsapp"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="contact-notes">Notes</Label>
              <Textarea
                id="contact-notes"
                rows={2}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Notes about this contact..."
              />
            </div>

            {fieldDefs.length > 0 && (
              <div className="space-y-3 border-t border-border/60 pt-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Custom Fields
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {fieldDefs.map((def) => (
                    <div key={def.key} className="space-y-1.5">
                      <Label htmlFor={`contact-cf-${def.key}`}>
                        {def.label}
                        {def.required ? " *" : ""}
                      </Label>
                      <CustomFieldInput
                        id={`contact-cf-${def.key}`}
                        definition={def}
                        value={form.customFields[def.key] ?? ""}
                        onChange={(val) =>
                          setForm((prev) => ({
                            ...prev,
                            customFields: {
                              ...prev.customFields,
                              [def.key]: val,
                            },
                          }))
                        }
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving || !form.name.trim()}>
                {saving
                  ? "Saving..."
                  : editingContact
                    ? "Save Changes"
                    : "Create Contact"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Import CSV Dialog */}
      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Import Contacts (CSV)</DialogTitle>
            <DialogDescription>
              Paste CSV rows or upload a `.csv` file with columns: `name, phone, email, company, tags` (separate multiple tags with `;`).
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleImportCsv} className="space-y-4">
            <Input
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                void file.text().then((txt) => setImportCsvText(txt));
              }}
            />
            <Textarea
              rows={7}
              value={importCsvText}
              onChange={(e) => setImportCsvText(e.target.value)}
              placeholder={"name,phone,email,company,tags\nBudi Santoso,08123456789,budi@example.com,KaryaWood,vip;teak"}
              className="font-mono text-xs"
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setImportOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={importing || !importCsvText.trim()}>
                {importing ? "Importing..." : "Import Contacts"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDeleteDialog
        open={deleteDialogState !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteDialogState(null);
        }}
        title={
          deleteDialogState?.mode === "bulk"
            ? `Delete ${deleteDialogState.count} contacts?`
            : deleteDialogState?.mode === "single"
              ? `Delete contact "${deleteDialogState.name}"?`
              : "Delete?"
        }
        description="Removes contact details, open tasks, and linked WhatsApp conversation history."
        confirmLabel="Delete"
        onConfirm={async () => {
          if (!deleteDialogState) return;
          if (deleteDialogState.mode === "bulk") {
            await bulkUpdateContacts({
              workspaceId,
              contactIds: Array.from(selectedIds),
              action: "delete",
            });
            toast.success(`Deleted ${deleteDialogState.count} contacts`);
            setSelectedIds(new Set());
          } else {
            await deleteContact({
              contactId: deleteDialogState.contactId,
              workspaceId,
            });
            toast.success(`Deleted "${deleteDialogState.name}"`);
          }
          setDeleteDialogState(null);
        }}
      />
    </div>
  );
}
