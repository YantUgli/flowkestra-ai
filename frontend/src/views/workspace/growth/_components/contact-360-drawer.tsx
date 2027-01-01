import { useEffect, useMemo, useRef, useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import {
  Bot,
  Building2,
  Calendar,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  Kanban,
  LifeBuoy,
  Lock,
  Mail,
  MessageSquare,
  Phone,
  PhoneCall,
  Plus,
  Send,
  Settings2,
  Sparkles,
  Tag,
  Trash2,
  User,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import type { ContactFieldDefinition } from "@/convex/lib/crm/shared.ts";
import { buildCallRequestInteractivePayload } from "@/convex/lib/whatsapp_interactive.ts";
import { ConfirmDeleteDialog } from "@/components/confirm-delete.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Checkbox } from "@/components/ui/checkbox.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";
import { Input } from "@/components/ui/input.tsx";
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
import { cn } from "@/lib/utils.ts";
import {
  ContactAvatar,
  StagePill,
  TagBadge,
  WhatsappWindowBadge,
  buildTagColorMap,
  formatDealMoney,
  isTaskOverdue,
  sortContactFieldDefinitions,
} from "./crm-shared-ui.tsx";
import { CompanyCombobox, CompanyPillButton } from "./company-combobox.tsx";
import { CustomFieldInput } from "./custom-field-input.tsx";
import CreateTicketDialog from "./create-ticket-dialog.tsx";
import { resolveWhatsappWindowBadge } from "./inbox/inbox-helpers.ts";
import TagManagerDialog from "./tag-manager-dialog.tsx";
import TagPickerPopover from "./tag-picker-popover.tsx";
import {
  TicketPriorityBadge,
  TicketSlaBadge,
  TicketStagePill,
} from "./ticket-shared-ui.tsx";

function isEditableElementFocused(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  if (tag === "input" || tag === "textarea" || tag === "select") return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest("[contenteditable='true']"));
}

export default function Contact360Drawer({
  workspaceId,
  contactId,
  orderedContactIds,
  onSelectContactId,
  onOpenInInbox,
  onViewInPipeline,
  onScheduleBooking,
  onOpenTicket,
  onOpenCompany360,
  onAskCopilot,
}: {
  workspaceId: Id<"workspaces">;
  contactId: Id<"crmContacts"> | null;
  orderedContactIds?: Id<"crmContacts">[];
  onSelectContactId: (id: Id<"crmContacts"> | null) => void;
  onOpenInInbox: (contactId: Id<"crmContacts">) => void;
  onViewInPipeline: (contactId: Id<"crmContacts">) => void;
  onScheduleBooking?: (contact: {
    contactId: Id<"crmContacts">;
    name: string;
    phone?: string;
    email?: string;
  }) => void;
  onOpenTicket?: (ticketId: Id<"crmTickets">) => void;
  onOpenCompany360?: (companyId: Id<"crmCompanies">) => void;
  onAskCopilot: (prompt: string) => void;
}) {
  const data = useQuery(
    api.crm.getContact360,
    contactId ? { workspaceId, contactId } : "skip",
  );
  const pipelines = useQuery(api.crm.listPipelines, { workspaceId });
  const membersData = useQuery(api.members.list, { workspaceId });
  const workspaceTagsData = useQuery(api.crm.listWorkspaceTags, { workspaceId });
  const settings = useQuery(api.crm.getSettings, { workspaceId });
  const fieldDefs = useMemo(
    () => sortContactFieldDefinitions(settings?.contactFieldDefinitions),
    [settings?.contactFieldDefinitions],
  );
  const definedFieldKeySet = useMemo(
    () => new Set(fieldDefs.map((d) => d.key)),
    [fieldDefs],
  );
  const extraCustomFieldEntries = useMemo(
    () =>
      Object.entries(data?.contact.customFields ?? {}).filter(
        ([key, val]) => !definedFieldKeySet.has(key) && val.trim() !== "",
      ),
    [data?.contact.customFields, definedFieldKeySet],
  );
  const tagColorMap = useMemo(
    () => buildTagColorMap(workspaceTagsData?.tags),
    [workspaceTagsData?.tags],
  );

  const updateContact = useMutation(api.crm.updateContact);
  const toggleContactTag = useMutation(api.crm.toggleContactTag);
  const moveContactStage = useMutation(api.crm.moveContactStage);
  const deleteContact = useMutation(api.crm.deleteContact);
  const assignConversation = useMutation(api.crm.assignConversation);
  const setConversationMode = useMutation(api.crm.setConversationMode);
  const promoteConversationToInbox = useMutation(
    api.crm.promoteConversationToInbox,
  );
  const sendHumanReply = useMutation(api.crm.sendHumanReply);
  const addWhisperNote = useMutation(api.crm.addWhisperNote);
  const createTask = useMutation(api.crm.createTask);
  const toggleTask = useMutation(api.crm.toggleTask);
  const sendViaGateway = useAction(api.channels.sendViaGateway);

  const [tab, setTab] = useState<"overview" | "chat" | "tasks" | "tickets" | "activity">("overview");
  const [createTicketOpen, setCreateTicketOpen] = useState(false);
  const [tagManagerOpen, setTagManagerOpen] = useState(false);
  const [deleteContactOpen, setDeleteContactOpen] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [editingDeal, setEditingDeal] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [phoneDraft, setPhoneDraft] = useState("");
  const [emailDraft, setEmailDraft] = useState("");
  const [companyDraft, setCompanyDraft] = useState("");
  const [companyIdDraft, setCompanyIdDraft] = useState<Id<"crmCompanies"> | undefined>(
    undefined,
  );
  const [dealDraft, setDealDraft] = useState("");
  const [notesDraft, setNotesDraft] = useState("");
  const [customFieldsDraft, setCustomFieldsDraft] = useState<
    Record<string, string>
  >({});
  const [quickChatText, setQuickChatText] = useState("");
  const [quickChatMode, setQuickChatMode] = useState<"reply" | "whisper">("reply");
  const [sendingChat, setSendingChat] = useState(false);
  const [sendingCallRequest, setSendingCallRequest] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskDue, setNewTaskDue] = useState("");
  const [savingTask, setSavingTask] = useState(false);

  const lastContactIdRef = useRef<string | null>(null);
  const lastCustomFieldsSigRef = useRef<string>("");
  useEffect(() => {
    const c = data?.contact;
    if (!c) return;
    const customFieldsSig = JSON.stringify(c.customFields ?? {});
    if (lastContactIdRef.current !== c._id) {
      lastContactIdRef.current = c._id;
      lastCustomFieldsSigRef.current = customFieldsSig;
      setEditingName(false);
      setEditingDeal(false);
      setNameDraft(c.name);
      setPhoneDraft(c.phone ?? "");
      setEmailDraft(c.email ?? "");
      setCompanyDraft(c.company ?? "");
      setCompanyIdDraft(c.companyId);
      setDealDraft(c.dealValue !== undefined ? String(c.dealValue) : "");
      setNotesDraft(c.notes ?? "");
      setCustomFieldsDraft(c.customFields ? { ...c.customFields } : {});
      setQuickChatText("");
    } else {
      if (lastCustomFieldsSigRef.current !== customFieldsSig) {
        lastCustomFieldsSigRef.current = customFieldsSig;
        setCustomFieldsDraft(c.customFields ? { ...c.customFields } : {});
      }
      setCompanyDraft(c.company ?? "");
      setCompanyIdDraft(c.companyId);
    }
  }, [data?.contact]);

  useEffect(() => {
    if (!contactId) {
      lastContactIdRef.current = null;
      lastCustomFieldsSigRef.current = "";
    }
  }, [contactId]);

  const currentIdx = useMemo(() => {
    if (!contactId || !orderedContactIds || orderedContactIds.length === 0) return -1;
    return orderedContactIds.indexOf(contactId);
  }, [contactId, orderedContactIds]);

  const prevId =
    currentIdx > 0 && orderedContactIds ? orderedContactIds[currentIdx - 1]! : null;
  const nextId =
    currentIdx >= 0 &&
    orderedContactIds &&
    currentIdx < orderedContactIds.length - 1
      ? orderedContactIds[currentIdx + 1]!
      : null;

  useEffect(() => {
    if (!contactId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableElementFocused(e.target)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if ((e.key === "j" || e.key === "J") && nextId) {
        e.preventDefault();
        onSelectContactId(nextId);
      } else if ((e.key === "k" || e.key === "K") && prevId) {
        e.preventDefault();
        onSelectContactId(prevId);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [contactId, nextId, prevId, onSelectContactId]);

  const memberOptions = membersData?.members ?? [];

  const handlePatchContact = async (
    patch: Record<string, unknown>,
    label?: string,
  ): Promise<boolean> => {
    if (!data?.contact) return false;
    try {
      await updateContact({
        contactId: data.contact._id,
        workspaceId,
        ...patch,
      });
      if (label) toast.success(label);
      return true;
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not update contact"));
      return false;
    }
  };

  const commitCustomField = async (
    def: ContactFieldDefinition,
    nextValue: string,
  ) => {
    if (!data?.contact) return;
    const savedValue = data.contact.customFields?.[def.key] ?? "";
    const normalizedNext = def.type === "select" ? nextValue : nextValue.trim();
    if (normalizedNext === savedValue) {
      if (nextValue !== savedValue) {
        setCustomFieldsDraft((prev) => ({
          ...prev,
          [def.key]: savedValue,
        }));
      }
      return;
    }
    const ok = await handlePatchContact(
      { customFields: { [def.key]: normalizedNext } },
      `${def.label} saved`,
    );
    if (!ok) {
      setCustomFieldsDraft((prev) => ({
        ...prev,
        [def.key]: savedValue,
      }));
    }
  };

  const handleOwnerChange = async (nextVal: string) => {
    if (!data?.contact) return;
    const assignedTo = nextVal === "unassigned" ? undefined : (nextVal as Id<"users">);
    try {
      if (data.conversation) {
        await assignConversation({
          conversationId: data.conversation._id,
          workspaceId,
          assignedTo,
        });
      } else {
        await updateContact({
          contactId: data.contact._id,
          workspaceId,
          assignedTo,
        });
      }
      toast.success(assignedTo ? "Owner updated" : "Owner unassigned");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not assign owner"));
    }
  };

  const handleSendQuickChat = async () => {
    if (!data?.conversation || !quickChatText.trim()) return;
    setSendingChat(true);
    try {
      if (quickChatMode === "whisper") {
        await addWhisperNote({
          conversationId: data.conversation._id,
          workspaceId,
          content: quickChatText.trim(),
        });
        toast.success("Internal note added");
      } else {
        await sendHumanReply({
          conversationId: data.conversation._id,
          workspaceId,
          content: quickChatText.trim(),
        });
        toast.success("Reply queued");
      }
      setQuickChatText("");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not send message"));
    } finally {
      setSendingChat(false);
    }
  };

  const handleSendCallRequest = async () => {
    if (!data?.conversation || sendingCallRequest) return;
    setSendingCallRequest(true);
    try {
      const payload = buildCallRequestInteractivePayload(data.contact.name);
      const targetPhone = data.contact.phone || data.conversation.externalJid || "";
      const windowInfo = resolveWhatsappWindowBadge({
        lastInboundAt: data.lastInboundAt ?? data.conversation.lastInboundAt,
        ctwaFreeUntil: data.conversation.ctwaFreeUntil,
      });
      const freeWindowActive = windowInfo ? !windowInfo.closed : true;

      let gatewayNotice: string | null = null;
      let externalMessageId: string | undefined;
      let deliveryStatus: "sent" | "failed" | undefined;
      let fallbackTextUsed = false;

      if (data.conversation.channelId && targetPhone) {
        try {
          const res = await sendViaGateway({
            channelId: data.conversation.channelId,
            workspaceId,
            phone: targetPhone,
            text: payload.body,
            interactive: payload,
            freeWindowActive,
          });
          if (!res.ok) {
            gatewayNotice =
              res.error ||
              "WhatsApp Gateway returned an error — saved in CRM only.";
            deliveryStatus = "failed";
          } else {
            if (typeof res.messageId === "string" && res.messageId) {
              externalMessageId = res.messageId;
            }
            fallbackTextUsed = Boolean(res.fallbackTextUsed);
            deliveryStatus = "sent";
          }
        } catch (err) {
          gatewayNotice = getErrorMessage(
            err,
            "WhatsApp Gateway is offline — saved in CRM only.",
          );
          deliveryStatus = "failed";
        }
      }

      await sendHumanReply({
        conversationId: data.conversation._id,
        workspaceId,
        content: payload.body,
        ...(externalMessageId ? { externalMessageId } : {}),
        ...(deliveryStatus ? { deliveryStatus } : {}),
        ...(gatewayNotice ? { deliveryError: gatewayNotice } : {}),
        interactivePayload: {
          ...payload,
          fallbackTextUsed,
        },
      });
      if (gatewayNotice) {
        toast.warning(gatewayNotice);
      } else {
        toast.success(
          fallbackTextUsed
            ? "Sent as numbered text (QR line)"
            : "Call request card sent",
        );
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not send call request card"));
    } finally {
      setSendingCallRequest(false);
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data?.contact || !newTaskTitle.trim()) return;
    setSavingTask(true);
    try {
      await createTask({
        workspaceId,
        contactId: data.contact._id,
        title: newTaskTitle.trim(),
        dueAt: newTaskDue || undefined,
      });
      setNewTaskTitle("");
      setNewTaskDue("");
      toast.success("Task added");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not create task"));
    } finally {
      setSavingTask(false);
    }
  };

  const openTaskCount = useMemo(
    () => (data?.tasks ?? []).filter((t) => !t.completed).length,
    [data?.tasks],
  );

  return (
    <Sheet open={Boolean(contactId)} onOpenChange={(open) => !open && onSelectContactId(null)}>
      <SheetContent
        side="right"
        className="flex w-full max-w-[min(600px,100vw)] flex-col gap-0 overflow-hidden p-0 sm:max-w-[min(600px,calc(100vw-1rem))]"
      >
        <SheetTitle className="sr-only">
          {data?.contact?.name ? `${data.contact.name} — Contact 360°` : "Contact 360°"}
        </SheetTitle>
        <SheetDescription className="sr-only">
          Unified contact profile, WhatsApp conversation history, pipeline stage, and tasks.
        </SheetDescription>

        {data === undefined ? (
          <div className="flex flex-1 items-center justify-center">
            <Spinner className="size-6" />
          </div>
        ) : (
          <>
            {/* Calm 2-Row Top Banner (coordinated with Inbox top banner) */}
            <div className="min-w-0 space-y-2 border-b bg-background/95 px-5 pt-4 pb-3">
              {/* Row 1: Identity + Stepper + Primary Inbox + Coordinated Actions Menu */}
              <div className="flex flex-wrap items-center justify-between gap-2 pr-8">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <ContactAvatar
                    name={data.contact.name}
                    source={data.contact.source}
                    size="md"
                  />
                  <div className="min-w-0">
                    {editingName ? (
                      <Input
                        autoFocus
                        value={nameDraft}
                        onChange={(e) => setNameDraft(e.target.value)}
                        onBlur={() => {
                          setEditingName(false);
                          if (nameDraft.trim() && nameDraft.trim() !== data.contact.name) {
                            void handlePatchContact({ name: nameDraft.trim() }, "Name updated");
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            setEditingName(false);
                            if (nameDraft.trim() && nameDraft.trim() !== data.contact.name) {
                              void handlePatchContact({ name: nameDraft.trim() }, "Name updated");
                            }
                          } else if (e.key === "Escape") {
                            setNameDraft(data.contact.name);
                            setEditingName(false);
                          }
                        }}
                        className="h-7 text-sm font-semibold"
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setNameDraft(data.contact.name);
                          setEditingName(true);
                        }}
                        title="Click to edit name"
                        className="block max-w-full cursor-text truncate text-left text-sm font-semibold text-foreground hover:underline"
                      >
                        {data.contact.name}
                      </button>
                    )}

                    <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                      {data.contact.company && (
                        <CompanyPillButton
                          name={data.contact.company}
                          companyId={data.contact.companyId}
                          onOpenCompany={onOpenCompany360}
                        />
                      )}
                      {data.contact.company && data.contact.phone && <span>·</span>}
                      {data.contact.phone ? (
                        <span className="truncate">+{data.contact.phone}</span>
                      ) : !data.contact.company ? (
                        <span className="truncate">{data.contact.source} contact</span>
                      ) : null}
                      {data.contact.phone && (
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard.writeText(`+${data.contact.phone}`);
                            toast.success("Phone copied");
                          }}
                          title="Copy phone number"
                          aria-label="Copy phone number"
                          className="shrink-0 cursor-pointer rounded p-0.5 text-muted-foreground hover:text-foreground"
                        >
                          <Copy className="size-3" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {orderedContactIds && orderedContactIds.length > 1 && (
                    <div className="flex items-center gap-0.5">
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        disabled={!prevId}
                        onClick={() => prevId && onSelectContactId(prevId)}
                        title="Previous contact (K)"
                        aria-label="Previous contact"
                        className="size-7 cursor-pointer text-muted-foreground hover:text-foreground"
                      >
                        <ChevronLeft className="size-3.5" />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        disabled={!nextId}
                        onClick={() => nextId && onSelectContactId(nextId)}
                        title="Next contact (J)"
                        aria-label="Next contact"
                        className="size-7 cursor-pointer text-muted-foreground hover:text-foreground"
                      >
                        <ChevronRight className="size-3.5" />
                      </Button>
                    </div>
                  )}

                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      if (data.conversation?.inboxVisibility === "campaign_only") {
                        void promoteConversationToInbox({
                          conversationId: data.conversation._id,
                          workspaceId,
                        }).catch(() => {});
                      }
                      onSelectContactId(null);
                      onOpenInInbox(data.contact._id);
                    }}
                    className="h-7 cursor-pointer gap-1.5 rounded-full px-2.5 text-xs"
                  >
                    <MessageSquare className="size-3 text-primary" />
                    <span>Inbox</span>
                  </Button>

                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        aria-label="Contact actions menu"
                        className="h-7 cursor-pointer gap-1 px-2.5 text-xs"
                      >
                        <span>Actions</span>
                        <ChevronDown className="size-3 opacity-70" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-56 bg-popover">
                      <DropdownMenuItem
                        onClick={() => {
                          onSelectContactId(null);
                          onOpenInInbox(data.contact._id);
                        }}
                      >
                        <MessageSquare className="mr-2 size-3.5" />
                        <span>Open in Inbox</span>
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={() => {
                          onSelectContactId(null);
                          onViewInPipeline(data.contact._id);
                        }}
                      >
                        <Kanban className="mr-2 size-3.5" />
                        <span>View in Pipeline</span>
                      </DropdownMenuItem>
                      {onScheduleBooking && (
                        <DropdownMenuItem
                          onClick={() => {
                            onSelectContactId(null);
                            onScheduleBooking({
                              contactId: data.contact._id,
                              name: data.contact.name,
                              phone: data.contact.phone,
                              email: data.contact.email,
                            });
                          }}
                        >
                          <Calendar className="mr-2 size-3.5 text-primary" />
                          <span>Schedule Booking</span>
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuItem
                        onClick={() => {
                          onAskCopilot(
                            `Review CRM contact "${data.contact.name}"${
                              data.contact.company ? ` (${data.contact.company})` : ""
                            } currently in stage "${
                              data.stage?.name ?? data.contact.stageId
                            }" and suggest the best next action or WhatsApp follow-up.`,
                          );
                        }}
                      >
                        <Sparkles className="mr-2 size-3.5 text-primary" />
                        <span>Ask AI Co-Pilot</span>
                      </DropdownMenuItem>

                      <DropdownMenuSeparator />

                      <DropdownMenuItem
                        onClick={() => {
                          setTab("tickets");
                          setCreateTicketOpen(true);
                        }}
                      >
                        <LifeBuoy className="mr-2 size-3.5 text-primary" />
                        <span>Create Support Ticket</span>
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => setTagManagerOpen(true)}>
                        <Settings2 className="mr-2 size-3.5" />
                        <span>Manage Workspace Tags</span>
                      </DropdownMenuItem>
                      {data.contact.phone && (
                        <DropdownMenuItem
                          onClick={() => {
                            void navigator.clipboard.writeText(`+${data.contact.phone}`);
                            toast.success("Phone copied");
                          }}
                        >
                          <Copy className="mr-2 size-3.5" />
                          <span>Copy Phone Number</span>
                        </DropdownMenuItem>
                      )}

                      {(() => {
                        const callDigits = (data.contact.phone ?? "").replace(/\D/g, "");
                        if (callDigits.length < 6) return null;
                        return (
                          <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem asChild>
                              <a href={`tel:+${callDigits}`} className="cursor-pointer">
                                <PhoneCall className="mr-2 size-3.5" />
                                <span>Call Customer</span>
                              </a>
                            </DropdownMenuItem>
                            <DropdownMenuItem asChild>
                              <a
                                href={`https://wa.me/${callDigits}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="cursor-pointer"
                              >
                                <ExternalLink className="mr-2 size-3.5" />
                                <span>Open in WhatsApp</span>
                              </a>
                            </DropdownMenuItem>
                            {data.conversation && (
                              <DropdownMenuItem
                                disabled={sendingCallRequest}
                                onClick={() => void handleSendCallRequest()}
                              >
                                <Phone className="mr-2 size-3.5 text-primary" />
                                <span>
                                  {sendingCallRequest
                                    ? "Sending Call Request..."
                                    : 'Send "Request a Call" Card'}
                                </span>
                              </DropdownMenuItem>
                            )}
                          </>
                        );
                      })()}

                      <DropdownMenuSeparator />

                      <DropdownMenuItem
                        className="text-destructive focus:text-destructive"
                        onClick={() => setDeleteContactOpen(true)}
                      >
                        <Trash2 className="mr-2 size-3.5" />
                        <span>Delete Contact</span>
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>

              {/* Row 2: Calm Context Pills Strip */}
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <StagePill
                  stageId={data.contact.stageId}
                  stages={data.pipeline?.stages ?? []}
                  compact
                  onChangeStage={async (nextStageId) => {
                    await moveContactStage({
                      contactId: data.contact._id,
                      workspaceId,
                      pipelineId: data.contact.pipelineId,
                      stageId: nextStageId,
                    });
                    toast.success("Stage updated");
                  }}
                />

                <WhatsappWindowBadge
                  lastInboundAt={data.lastInboundAt ?? data.conversation?.lastInboundAt}
                  ctwaFreeUntil={data.conversation?.ctwaFreeUntil}
                />

                {data.conversation?.inboxVisibility === "campaign_only" && (
                  <div className="inline-flex items-center gap-1.5">
                    <Badge
                      variant="outline"
                      title={
                        data.conversation.campaignCaptureReason ??
                        "Short promo reply kept out of Inbox until a real conversation starts."
                      }
                      className="border-border/70 bg-muted/50 text-[10px] font-medium text-muted-foreground"
                    >
                      Campaign Capture · Not in Inbox
                    </Badge>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        void promoteConversationToInbox({
                          conversationId: data.conversation!._id,
                          workspaceId,
                        })
                          .then(() => {
                            toast.success("Moved to Inbox");
                          })
                          .catch((error) => {
                            toast.error(
                              getErrorMessage(error, "Could not move to Inbox"),
                            );
                          });
                      }}
                      className="h-6 cursor-pointer rounded-full px-2.5 text-[10px]"
                    >
                      Move to Inbox
                    </Button>
                  </div>
                )}

                {data.conversation ? (
                  <button
                    type="button"
                    onClick={async () => {
                      const nextMode = data.conversation!.mode === "ai" ? "manual" : "ai";
                      await setConversationMode({
                        conversationId: data.conversation!._id,
                        workspaceId,
                        mode: nextMode,
                      });
                      toast.success(
                        nextMode === "ai" ? "Switched to AI Auto" : "Switched to Manual mode",
                      );
                    }}
                    title="Click to toggle AI Auto / Manual mode"
                    className="cursor-pointer"
                  >
                    <Badge
                      variant="outline"
                      className={cn(
                        "gap-1 text-[10px] transition hover:opacity-80",
                        data.conversation.mode === "ai"
                          ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                          : "border-sky-500/40 bg-sky-500/10 text-sky-600 dark:text-sky-400",
                      )}
                    >
                      {data.conversation.mode === "ai" ? (
                        <>
                          <Bot className="size-2.5" />
                          <span>AI Auto</span>
                        </>
                      ) : (
                        <>
                          <User className="size-2.5" />
                          <span>Manual</span>
                        </>
                      )}
                    </Badge>
                  </button>
                ) : (
                  <Select
                    value={data.contact.pipelineId}
                    onValueChange={(nextPipelineId) => {
                      const p = pipelines?.find((x) => x._id === nextPipelineId);
                      const firstStage = p?.stages.slice().sort((a, b) => a.order - b.order)[0];
                      if (!firstStage) return;
                      void moveContactStage({
                        contactId: data.contact._id,
                        workspaceId,
                        pipelineId: p._id,
                        stageId: firstStage.id,
                      });
                    }}
                  >
                    <SelectTrigger className="h-6 w-auto rounded-full bg-background px-2.5 text-[10px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(pipelines ?? []).map((p) => (
                        <SelectItem key={p._id} value={p._id} className="text-xs">
                          {p.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}

                {editingDeal ? (
                  <Input
                    autoFocus
                    type="number"
                    min={0}
                    value={dealDraft}
                    onChange={(e) => setDealDraft(e.target.value)}
                    onBlur={() => {
                      setEditingDeal(false);
                      const parsed = dealDraft.trim() ? Number(dealDraft) : undefined;
                      if (
                        parsed !== data.contact.dealValue &&
                        (parsed === undefined || Number.isFinite(parsed))
                      ) {
                        void handlePatchContact({ dealValue: parsed }, "Deal value updated");
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.currentTarget.blur();
                      } else if (e.key === "Escape") {
                        setDealDraft(
                          data.contact.dealValue !== undefined
                            ? String(data.contact.dealValue)
                            : "",
                        );
                        setEditingDeal(false);
                      }
                    }}
                    placeholder="0"
                    className="h-6 w-24 rounded-full bg-background px-2.5 text-[11px] tabular-nums"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => setEditingDeal(true)}
                    title="Click to edit deal value"
                    className="cursor-pointer"
                  >
                    <Badge
                      variant="outline"
                      className="text-[10px] font-medium tabular-nums transition hover:border-primary/40"
                    >
                      {data.contact.dealValue
                        ? formatDealMoney(data.contact.dealValue, data.contact.currency)
                        : "+ Deal Value"}
                    </Badge>
                  </button>
                )}

                <Select
                  value={data.contact.assignedTo ?? "unassigned"}
                  onValueChange={(v) => void handleOwnerChange(v)}
                >
                  <SelectTrigger
                    aria-label="Contact owner"
                    className="h-6 w-auto max-w-[140px] cursor-pointer gap-1 rounded-full bg-muted/40 px-2.5 text-[10px] font-medium hover:bg-muted/70"
                  >
                    <User className="size-2.5 shrink-0 text-muted-foreground" />
                    <SelectValue placeholder="Unassigned" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="unassigned" className="text-xs">
                      Unassigned
                    </SelectItem>
                    {memberOptions.map((m) => (
                      <SelectItem key={m.userId} value={m.userId} className="text-xs">
                        {m.name || m.email || "Member"}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Clean Tabs */}
            <Tabs
              value={tab}
              onValueChange={(v) => setTab(v as typeof tab)}
              className="flex min-h-0 flex-1 flex-col"
            >
              <div className="min-w-0 overflow-x-auto border-b bg-muted/15 px-5 pt-1.5">
                <TabsList className="border-b-0 pb-[1px]">
                  <TabsTrigger value="overview">
                    Overview
                  </TabsTrigger>
                  <TabsTrigger value="chat">
                    Chat Peek
                    {data.messages.length > 0 && (
                      <span className="text-[10px] text-muted-foreground">
                        ({data.messages.length})
                      </span>
                    )}
                  </TabsTrigger>
                  <TabsTrigger value="tasks">
                    Tasks
                    {openTaskCount > 0 && (
                      <Badge variant="secondary" className="h-4 px-1 text-[10px]">
                        {openTaskCount}
                      </Badge>
                    )}
                  </TabsTrigger>
                  <TabsTrigger value="tickets">
                    Tickets
                    {(data.tickets ?? []).filter((t) => t.stage !== "resolved").length > 0 && (
                      <Badge variant="secondary" className="h-4 px-1 text-[10px]">
                        {(data.tickets ?? []).filter((t) => t.stage !== "resolved").length}
                      </Badge>
                    )}
                  </TabsTrigger>
                  <TabsTrigger value="activity">
                    Activity
                  </TabsTrigger>
                </TabsList>
              </div>

              <div className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto px-5 py-4">
                <TabsContent value="overview" className="mt-0 space-y-3.5">
                  {/* Card 1: Contact Details */}
                  <div className="space-y-3 rounded-xl border bg-card/40 p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Contact Details
                      </span>
                      <Badge variant="outline" className="text-[10px] capitalize">
                        {data.contact.source}
                      </Badge>
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <label className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                          <Phone className="size-3" /> Phone / WhatsApp
                        </label>
                        <Input
                          value={phoneDraft}
                          onChange={(e) => setPhoneDraft(e.target.value)}
                          onBlur={() => {
                            if (phoneDraft.trim() !== (data.contact.phone ?? "")) {
                              void handlePatchContact(
                                { phone: phoneDraft.trim() || undefined },
                                "Phone saved",
                              );
                            }
                          }}
                          placeholder="+62812..."
                          className="h-8 bg-background text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                          <Mail className="size-3" /> Email
                        </label>
                        <Input
                          value={emailDraft}
                          onChange={(e) => setEmailDraft(e.target.value)}
                          onBlur={() => {
                            if (emailDraft.trim() !== (data.contact.email ?? "")) {
                              void handlePatchContact(
                                { email: emailDraft.trim() || undefined },
                                "Email saved",
                              );
                            }
                          }}
                          placeholder="lead@company.com"
                          className="h-8 bg-background text-xs"
                        />
                      </div>
                      <div className="space-y-1 sm:col-span-2">
                        <label
                          htmlFor="contact-360-company"
                          className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground"
                        >
                          <Building2 className="size-3" /> Company
                        </label>
                        <CompanyCombobox
                          id="contact-360-company"
                          workspaceId={workspaceId}
                          value={{
                            companyId: companyIdDraft,
                            companyName: companyDraft,
                          }}
                          onChange={(next) => {
                            const prevCompany = data.contact.company ?? "";
                            const prevCompanyId = data.contact.companyId;
                            setCompanyIdDraft(next.companyId);
                            setCompanyDraft(next.companyName);
                            const clearCompany =
                              !next.companyId && next.companyName.trim() === "";
                            void (async () => {
                              const ok = await handlePatchContact(
                                {
                                  companyId: next.companyId,
                                  company: next.companyName.trim() || undefined,
                                  clearCompany,
                                },
                                clearCompany ? "Company cleared" : "Company saved",
                              );
                              if (!ok) {
                                setCompanyDraft(prevCompany);
                                setCompanyIdDraft(prevCompanyId);
                              }
                            })();
                          }}
                          placeholder="Select or type company..."
                        />
                      </div>
                    </div>
                  </div>

                  {(fieldDefs.length > 0 || extraCustomFieldEntries.length > 0) && (
                    <div className="space-y-3 rounded-xl border bg-card/40 p-3.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Custom Fields
                        </span>
                      </div>
                      {fieldDefs.length > 0 && (
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          {fieldDefs.map((def) => (
                            <div key={def.key} className="space-y-1">
                              <label
                                htmlFor={`drawer-cf-${def.key}`}
                                className="block text-[11px] font-medium text-muted-foreground"
                              >
                                {def.label}
                                {def.required ? " *" : ""}
                              </label>
                              <CustomFieldInput
                                id={`drawer-cf-${def.key}`}
                                definition={def}
                                value={customFieldsDraft[def.key] ?? ""}
                                className="h-8 bg-background text-xs"
                                onChange={(nextVal) => {
                                  setCustomFieldsDraft((prev) => ({
                                    ...prev,
                                    [def.key]: nextVal,
                                  }));
                                  if (def.type === "select") {
                                    void commitCustomField(def, nextVal);
                                  }
                                }}
                                onBlur={
                                  def.type === "select"
                                    ? undefined
                                    : () =>
                                        void commitCustomField(
                                          def,
                                          customFieldsDraft[def.key] ?? "",
                                        )
                                }
                                onKeyDown={
                                  def.type === "select"
                                    ? undefined
                                    : (e) => {
                                        if (e.key === "Enter") {
                                          e.preventDefault();
                                          e.currentTarget.blur();
                                        }
                                      }
                                }
                              />
                            </div>
                          ))}
                        </div>
                      )}
                      {extraCustomFieldEntries.length > 0 && (
                        <div
                          className={cn(
                            "space-y-1.5",
                            fieldDefs.length > 0 && "border-t border-border/60 pt-2.5",
                          )}
                        >
                          <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                            Captured Form Fields
                          </p>
                          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                            {extraCustomFieldEntries.map(([key, val]) => (
                              <div
                                key={key}
                                className="rounded-lg border border-border/60 bg-background/60 px-2.5 py-1.5 text-xs"
                              >
                                <p className="truncate font-mono text-[10px] text-muted-foreground">
                                  {key}
                                </p>
                                <p className="break-words text-foreground">{val}</p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Card 2: Tags + Tag Manager Access */}
                  <div className="space-y-2.5 rounded-xl border bg-card/40 p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        <Tag className="size-3" />
                        <span>Tags</span>
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setTagManagerOpen(true)}
                        className="h-6 cursor-pointer gap-1 px-2 text-[11px] text-muted-foreground hover:text-foreground"
                      >
                        <Settings2 className="size-3" />
                        <span>Manage Tags</span>
                      </Button>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {data.contact.tags.map((tag) => (
                        <TagBadge
                          key={tag}
                          name={tag}
                          colorByTagLower={tagColorMap}
                          onRemove={() =>
                            void toggleContactTag({
                              workspaceId,
                              contactId: data.contact._id,
                              tag,
                            })
                          }
                        />
                      ))}
                      <TagPickerPopover
                        workspaceId={workspaceId}
                        selectedTags={data.contact.tags}
                        onToggleTag={async (tag) => {
                          await toggleContactTag({
                            workspaceId,
                            contactId: data.contact._id,
                            tag,
                          });
                        }}
                        onOpenManager={() => setTagManagerOpen(true)}
                      />
                    </div>
                  </div>

                  {/* Card 3: Notes */}
                  <div className="space-y-2 rounded-xl border bg-card/40 p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Notes
                      </span>
                      <span className="text-[10px] text-muted-foreground">
                        Saves automatically
                      </span>
                    </div>
                    <Textarea
                      rows={4}
                      value={notesDraft}
                      onChange={(e) => setNotesDraft(e.target.value)}
                      onBlur={() => {
                        if (notesDraft !== (data.contact.notes ?? "")) {
                          void handlePatchContact({ notes: notesDraft }, "Notes saved");
                        }
                      }}
                      placeholder="Add context, pain points, budget, or call summary..."
                      className="bg-background text-xs leading-relaxed"
                    />
                  </div>

                  {(data.contact.utmSource ||
                    data.contact.utmMedium ||
                    data.contact.utmCampaign) && (
                    <div className="rounded-xl border bg-muted/25 p-3">
                      <p className="mb-1.5 text-[11px] font-medium text-muted-foreground">
                        Attribution
                      </p>
                      <div className="flex flex-wrap gap-1.5 text-[11px]">
                        {data.contact.utmSource && (
                          <Badge variant="outline">source: {data.contact.utmSource}</Badge>
                        )}
                        {data.contact.utmMedium && (
                          <Badge variant="outline">medium: {data.contact.utmMedium}</Badge>
                        )}
                        {data.contact.utmCampaign && (
                          <Badge variant="outline">campaign: {data.contact.utmCampaign}</Badge>
                        )}
                      </div>
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="chat" className="mt-0 flex flex-col gap-3">
                  {!data.conversation ? (
                    <div className="space-y-3 rounded-xl border border-dashed py-10 text-center text-xs text-muted-foreground">
                      <MessageSquare className="mx-auto size-7 opacity-40" />
                      <p>No WhatsApp conversation yet for this contact.</p>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                          onSelectContactId(null);
                          onOpenInInbox(data.contact._id);
                        }}
                        className="cursor-pointer gap-1.5 text-xs"
                      >
                        <MessageSquare className="size-3.5" />
                        Start Conversation in Inbox
                      </Button>
                    </div>
                  ) : (
                    <>
                      <div className="space-y-2 rounded-xl border bg-muted/20 p-3">
                        {data.messages.length === 0 ? (
                          <p className="py-6 text-center text-xs text-muted-foreground">
                            No messages yet.
                          </p>
                        ) : (
                          data.messages.map((m) => {
                            const isWhisper = m.direction === "whisper";
                            const isInbound = m.direction === "inbound";
                            return (
                              <div
                                key={m._id}
                                className={`flex flex-col ${
                                  isWhisper
                                    ? "items-center"
                                    : isInbound
                                      ? "items-start"
                                      : "items-end"
                                }`}
                              >
                                <div
                                  className={`max-w-[85%] rounded-lg px-3 py-2 text-xs leading-relaxed ${
                                    isWhisper
                                      ? "border border-amber-500/35 bg-amber-500/10 text-amber-900 dark:text-amber-200"
                                      : isInbound
                                        ? "border bg-background text-foreground"
                                        : "bg-primary text-primary-foreground"
                                  }`}
                                >
                                  {isWhisper && (
                                    <span className="mb-0.5 flex items-center gap-1 text-[10px] font-semibold uppercase opacity-80">
                                      <Lock className="size-2.5" /> Team Note
                                    </span>
                                  )}
                                  <p className="whitespace-pre-wrap">{m.content}</p>
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>

                      <div className="space-y-2 rounded-xl border bg-background p-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="inline-flex rounded-md border p-0.5 text-[11px]">
                            <button
                              type="button"
                              onClick={() => setQuickChatMode("reply")}
                              className={`cursor-pointer rounded px-2 py-0.5 font-medium ${
                                quickChatMode === "reply"
                                  ? "bg-primary text-primary-foreground"
                                  : "text-muted-foreground"
                              }`}
                            >
                              Reply
                            </button>
                            <button
                              type="button"
                              onClick={() => setQuickChatMode("whisper")}
                              className={`cursor-pointer rounded px-2 py-0.5 font-medium ${
                                quickChatMode === "whisper"
                                  ? "bg-amber-600 text-white"
                                  : "text-muted-foreground"
                              }`}
                            >
                              Whisper Note
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              onSelectContactId(null);
                              onOpenInInbox(data.contact._id);
                            }}
                            className="cursor-pointer text-[11px] font-medium text-primary hover:underline"
                          >
                            Open Full Thread →
                          </button>
                        </div>
                        <div className="flex items-end gap-2">
                          <Textarea
                            rows={2}
                            value={quickChatText}
                            onChange={(e) => setQuickChatText(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" && !e.shiftKey) {
                                e.preventDefault();
                                void handleSendQuickChat();
                              }
                            }}
                            placeholder={
                              quickChatMode === "whisper"
                                ? "Internal team note..."
                                : "Quick WhatsApp reply..."
                            }
                            className="min-h-[54px] text-xs"
                          />
                          <Button
                            type="button"
                            size="sm"
                            disabled={sendingChat || !quickChatText.trim()}
                            onClick={() => void handleSendQuickChat()}
                            className="cursor-pointer gap-1"
                          >
                            {sendingChat ? (
                              <Spinner className="size-3.5" />
                            ) : (
                              <Send className="size-3.5" />
                            )}
                            Send
                          </Button>
                        </div>
                      </div>
                    </>
                  )}
                </TabsContent>

                <TabsContent value="tasks" className="mt-0 space-y-3">
                  <form onSubmit={(e) => void handleCreateTask(e)} className="flex flex-wrap gap-2">
                    <Input
                      value={newTaskTitle}
                      onChange={(e) => setNewTaskTitle(e.target.value)}
                      placeholder="Follow-up task title..."
                      className="h-8 min-w-[140px] flex-1 text-xs"
                    />
                    <Input
                      type="date"
                      value={newTaskDue}
                      onChange={(e) => setNewTaskDue(e.target.value)}
                      className="h-8 w-36 text-xs"
                    />
                    <Button
                      type="submit"
                      size="sm"
                      disabled={savingTask || !newTaskTitle.trim()}
                      className="h-8 cursor-pointer gap-1 text-xs"
                    >
                      <Plus className="size-3.5" />
                      Add
                    </Button>
                  </form>

                  <div className="space-y-1.5">
                    {data.tasks.length === 0 ? (
                      <div className="rounded-lg border border-dashed py-8 text-center text-xs text-muted-foreground">
                        <CheckSquare className="mx-auto mb-1.5 size-6 opacity-40" />
                        No tasks for {data.contact.name} yet.
                      </div>
                    ) : (
                      data.tasks.map((task) => {
                        const overdue = !task.completed && isTaskOverdue(task.dueAt);
                        return (
                          <div
                            key={task._id}
                            className="flex items-center justify-between gap-2 rounded-lg border bg-background px-3 py-2"
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              <Checkbox
                                checked={task.completed}
                                onCheckedChange={(checked) =>
                                  void toggleTask({
                                    taskId: task._id,
                                    workspaceId,
                                    completed: Boolean(checked),
                                  })
                                }
                              />
                              <span
                                className={`truncate text-xs ${
                                  task.completed
                                    ? "line-through text-muted-foreground"
                                    : "font-medium text-foreground"
                                }`}
                              >
                                {task.title}
                              </span>
                            </div>
                            {task.dueAt && (
                              <span
                                className={`shrink-0 text-[11px] tabular-nums ${
                                  overdue ? "font-semibold text-rose-600" : "text-muted-foreground"
                                }`}
                              >
                                {task.dueAt}
                              </span>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </TabsContent>

                <TabsContent value="tickets" className="mt-0 space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-medium text-muted-foreground">
                      Support Tickets ({(data.tickets ?? []).length})
                    </p>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => setCreateTicketOpen(true)}
                      className="h-7 cursor-pointer gap-1 text-xs"
                    >
                      <Plus className="size-3.5" />
                      <span>New Ticket</span>
                    </Button>
                  </div>

                  {(data.tickets ?? []).length === 0 ? (
                    <div className="rounded-lg border border-dashed py-8 text-center text-xs text-muted-foreground">
                      <LifeBuoy className="mx-auto mb-1.5 size-6 opacity-40" />
                      No support tickets for {data.contact.name} yet.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {(data.tickets ?? []).map((t) => (
                        <button
                          key={t._id}
                          type="button"
                          onClick={() => onOpenTicket?.(t._id)}
                          className="flex w-full cursor-pointer flex-col gap-1.5 rounded-lg border bg-background p-3 text-left transition-colors hover:border-primary/40"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[10px] font-semibold text-muted-foreground">
                              {t.ticketNumber}
                            </span>
                            <TicketSlaBadge
                              slaDueAt={t.slaDueAt}
                              resolvedAt={t.resolvedAt}
                              compact
                            />
                          </div>
                          <p className="text-xs font-medium">{t.title}</p>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <TicketStagePill stage={t.stage} compact />
                            <TicketPriorityBadge priority={t.priority} compact />
                            {t.requiresHumanReview && t.stage !== "resolved" && (
                              <Badge
                                variant="outline"
                                className="border-amber-500/40 bg-amber-500/15 px-1.5 py-0 text-[10px] text-amber-700 dark:text-amber-300"
                              >
                                Human Review
                              </Badge>
                            )}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  <CreateTicketDialog
                    workspaceId={workspaceId}
                    open={createTicketOpen}
                    onOpenChange={setCreateTicketOpen}
                    defaultContactId={data.contact._id}
                    defaultConversationId={data.conversation?._id}
                    lockContact
                    onCreated={(id) => onOpenTicket?.(id)}
                  />
                </TabsContent>

                <TabsContent value="activity" className="mt-0 space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                        <Calendar className="size-3.5 text-primary" />
                        Bookings ({data.bookings.length})
                      </p>
                      {onScheduleBooking && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            onSelectContactId(null);
                            onScheduleBooking({
                              contactId: data.contact._id,
                              name: data.contact.name,
                              phone: data.contact.phone,
                              email: data.contact.email,
                            });
                          }}
                          className="h-6 cursor-pointer gap-1 px-2 text-[11px]"
                        >
                          <Plus className="size-3" />
                          <span>Schedule</span>
                        </Button>
                      )}
                    </div>
                    {data.bookings.length === 0 ? (
                      <p className="rounded-lg border border-dashed py-6 text-center text-xs text-muted-foreground">
                        No bookings linked to this contact.
                      </p>
                    ) : (
                      data.bookings.map((b) => (
                        <div
                          key={b._id}
                          className="flex items-center justify-between rounded-lg border bg-background px-3 py-2 text-xs"
                        >
                          <div>
                            <p className="font-medium">{b.bookingPageName ?? "Appointment"}</p>
                            <p className="text-[11px] text-muted-foreground">
                              {new Date(b.startAt).toLocaleString()}
                              {b.locationLabel ? ` · ${b.locationLabel}` : ""}
                            </p>
                          </div>
                          <Badge variant="outline" className="text-[10px] capitalize">
                            {b.status}
                          </Badge>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="space-y-1.5 rounded-xl border bg-muted/25 p-3 text-xs">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Deal Value</span>
                      <span className="font-medium tabular-nums">
                        {formatDealMoney(data.contact.dealValue, data.contact.currency) || "—"}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Created</span>
                      <span className="tabular-nums">
                        {new Date(data.contact.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Last Updated</span>
                      <span className="tabular-nums">
                        {new Date(data.contact.updatedAt).toLocaleString()}
                      </span>
                    </div>
                    {data.contact.wonAt && (
                      <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                        <span>Won At</span>
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Check className="size-3" />
                          {new Date(data.contact.wonAt).toLocaleString()}
                        </span>
                      </div>
                    )}
                  </div>
                </TabsContent>
              </div>
            </Tabs>

            <TagManagerDialog
              workspaceId={workspaceId}
              open={tagManagerOpen}
              onOpenChange={setTagManagerOpen}
            />

            <ConfirmDeleteDialog
              open={deleteContactOpen}
              onOpenChange={setDeleteContactOpen}
              title={`Delete contact "${data.contact.name}"?`}
              description="This permanently removes this contact, their tasks, and their WhatsApp thread."
              onConfirm={async () => {
                await deleteContact({
                  contactId: data.contact._id,
                  workspaceId,
                });
                toast.success(`Deleted "${data.contact.name}"`);
                onSelectContactId(null);
              }}
            />
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
