import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Link } from "react-router-dom";
import {
  addDays,
  addMonths,
  addWeeks,
  endOfWeek,
  format,
  isSameDay,
  startOfWeek,
  subMonths,
  subWeeks,
} from "date-fns";
import {
  Ban,
  Calendar as CalendarIcon,
  CalendarCheck2,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Columns3,
  Copy,
  ExternalLink,
  Link2,
  ListTodo,
  MapPin,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Send,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  User,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Doc, Id } from "@/convex/_generated/dataModel.d.ts";
import {
  ConfirmDeleteButton,
  ConfirmDeleteDialog,
} from "@/components/confirm-delete.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover.tsx";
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
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { Switch } from "@/components/ui/switch.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";
import BookingCalendarGrid, {
  type CalendarLayerFilter,
  type CalendarViewMode,
  type QuickCreateRequest,
  getBookingDateBounds,
  getSlotDateBounds,
} from "./booking-calendar-grid.tsx";
import BookingInspectDrawer, {
  type InspectSlotPayload,
} from "./bookings/booking-inspect-drawer.tsx";
import { formatDealMoney } from "./crm-shared-ui.tsx";
import SlotsProgramsDialog from "./slots-programs-dialog.tsx";
import { useOptionalWorkspaceEditorBridge } from "../../_lib/workspace-editor-bridge-core.ts";

const WEEKDAYS = [
  { day: 1, label: "Mon" },
  { day: 2, label: "Tue" },
  { day: 3, label: "Wed" },
  { day: 4, label: "Thu" },
  { day: 5, label: "Fri" },
  { day: 6, label: "Sat" },
  { day: 0, label: "Sun" },
];

const ACCENT_PRESETS = ["#10b981", "#6366f1", "#0ea5e9", "#f59e0b", "#ec4899"];

const CALM_PILL_TAB_BASE =
  "inline-flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring @[680px]:px-2.5";
const CALM_PILL_TAB_ACTIVE =
  "bg-sidebar-accent font-semibold text-sidebar-accent-foreground shadow-[inset_2.5px_0_0_var(--primary)]";
const CALM_PILL_TAB_INACTIVE =
  "font-medium text-muted-foreground hover:bg-foreground/5 hover:text-foreground";

const VIEW_TABS: Array<{
  id: CalendarViewMode;
  label: string;
  icon: typeof CalendarDays;
}> = [
  { id: "month", label: "Month", icon: CalendarDays },
  { id: "week", label: "Week", icon: Columns3 },
  { id: "day", label: "Day", icon: Clock },
];

type AgendaFilter = "upcoming" | "selected_day" | "completed" | "all";
type BookingFlowKind = "appointment" | "program";

export type PrefillBookingContact = {
  id: string;
  contactId: Id<"crmContacts">;
  name: string;
  phone?: string;
  email?: string;
};

export default function BookingsTab({
  workspaceId,
  prefillBooking,
  onOpenContact360,
  onOpenChat,
  onOpenChatWithDraft,
  onStudioContextChange,
  onGreetGia,
}: {
  workspaceId: Id<"workspaces">;
  prefillBooking?: PrefillBookingContact | null;
  onOpenContact360?: (contactId: Id<"crmContacts">) => void;
  onOpenChat?: (contactId: Id<"crmContacts">) => void;
  onOpenChatWithDraft?: (contactId: Id<"crmContacts">, draftReply: string) => void;
  onStudioContextChange?: (contextText: string) => void;
  onGreetGia?: (focusedLabel: string) => void;
}) {
  const bridge = useOptionalWorkspaceEditorBridge();
  const containerRef = useRef<HTMLDivElement>(null);
  const [isRailInline, setIsRailInline] = useState(true);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const syncWidth = () => {
      setIsRailInline(el.getBoundingClientRect().width >= 960);
    };
    syncWidth();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(syncWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const pagesData = useQuery(api.crm_bookings.listBookingPages, { workspaceId });
  const bookingsData = useQuery(api.crm_bookings.listBookings, { workspaceId });
  const slotsData = useQuery(api.crm_bookings.listCalendarSlots, { workspaceId });
  const contacts = useQuery(api.crm.listContacts, { workspaceId });
  const catalogItems = useQuery(api.crm.listCatalogItems, { workspaceId });
  const pipelines = useQuery(api.crm.listPipelines, { workspaceId });

  const saveBookingPage = useMutation(api.crm_bookings.saveBookingPage);
  const deleteBookingPage = useMutation(api.crm_bookings.deleteBookingPage);
  const toggleBlockedDate = useMutation(api.crm_bookings.toggleBlockedDate);
  const createManualBooking = useMutation(api.crm_bookings.createManualBooking);
  const updateBookingStatus = useMutation(api.crm_bookings.updateBookingStatus);
  const deleteBooking = useMutation(api.crm_bookings.deleteBooking);
  const rescheduleBooking = useMutation(api.crm_bookings.rescheduleBooking);
  const toggleBookingCheckIn = useMutation(api.crm_bookings.toggleBookingCheckIn);
  const deleteCalendarSlot = useMutation(api.crm_bookings.deleteCalendarSlot);

  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date());
  const [viewMode, setViewMode] = useState<CalendarViewMode>("month");
  const [layerFilter, setLayerFilter] = useState<CalendarLayerFilter>("all");
  const [showRepeatingSlots, setShowRepeatingSlots] = useState(false);
  const [agendaFilter, setAgendaFilter] = useState<AgendaFilter>("upcoming");
  const [railOpen, setRailOpen] = useState(true);
  const [mobileRailOpen, setMobileRailOpen] = useState(false);
  const [agendaSearchOpen, setAgendaSearchOpen] = useState(false);
  const [agendaSearchQuery, setAgendaSearchQuery] = useState("");
  const [newMenuOpen, setNewMenuOpen] = useState(false);
  const [overviewCardExpanded, setOverviewCardExpanded] = useState(false);
  const [linkMoreOptionsOpen, setLinkMoreOptionsOpen] = useState(false);
  const [deleteLinkTarget, setDeleteLinkTarget] =
    useState<Doc<"crmBookingPages"> | null>(null);
  const pendingMenuTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (pendingMenuTimerRef.current !== null) {
        window.clearTimeout(pendingMenuTimerRef.current);
      }
    };
  }, []);

  // Booking Page Dialog
  const [pageDialogOpen, setPageDialogOpen] = useState(false);
  const [editingPage, setEditingPage] = useState<Doc<"crmBookingPages"> | null>(null);
  const [pageType, setPageType] = useState<"appointment" | "program">("appointment");
  const [linkedSlotIds, setLinkedSlotIds] = useState<Id<"crmCalendarSlots">[]>([]);
  const [pageName, setPageName] = useState("");
  const [pageSlug, setPageSlug] = useState("");
  const [pageTitle, setPageTitle] = useState("");
  const [pageDesc, setPageDesc] = useState("");
  const [durationMinutes, setDurationMinutes] = useState("30");
  const [bufferMinutes, setBufferMinutes] = useState("10");
  const [workingDays, setWorkingDays] = useState<number[]>([1, 2, 3, 4, 5, 6]);
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("17:00");
  const [locationType, setLocationType] = useState<
    "in_person" | "google_meet" | "whatsapp_call"
  >("google_meet");
  const [locationLabel, setLocationLabel] = useState("");
  const [syncGoogleCalendar, setSyncGoogleCalendar] = useState(true);
  const [accentColor, setAccentColor] = useState("#10b981");
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [savingPage, setSavingPage] = useState(false);

  // Slots & Programs Manager Dialog
  const [slotsManagerOpen, setSlotsManagerOpen] = useState(false);
  const [slotsEditTarget, setSlotsEditTarget] = useState<Doc<"crmCalendarSlots"> | null>(
    null,
  );

  // Booking Flows Dialog (Tailored Appointment vs Program Registration)
  const [quickOpen, setQuickOpen] = useState(false);
  const [bookingFlow, setBookingFlow] = useState<BookingFlowKind>("appointment");
  const [allowFlowSwitch, setAllowFlowSwitch] = useState(false);
  const [quickLinkedSlotId, setQuickLinkedSlotId] = useState<
    Id<"crmCalendarSlots"> | undefined
  >(undefined);
  const [programSessionDate, setProgramSessionDate] = useState(() =>
    format(new Date(), "yyyy-MM-dd"),
  );
  // Appointment fields
  const [selectedContactId, setSelectedContactId] = useState<
    Id<"crmContacts"> | undefined
  >(undefined);
  const [contactPickerQuery, setContactPickerQuery] = useState("");
  const [contactPickerOpen, setContactPickerOpen] = useState(false);
  const contactPickerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!contactPickerOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (
        contactPickerRef.current &&
        !contactPickerRef.current.contains(e.target as Node)
      ) {
        setContactPickerOpen(false);
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [contactPickerOpen]);
  const [createCrmContact, setCreateCrmContact] = useState(true);
  const [custName, setCustName] = useState("");
  const [custPhone, setCustPhone] = useState("");
  const [custEmail, setCustEmail] = useState("");
  const [manualStartAt, setManualStartAt] = useState("");
  const [manualEndAt, setManualEndAt] = useState("");
  const [manualAllDay, setManualAllDay] = useState(false);
  const [manualStartDate, setManualStartDate] = useState(() =>
    format(new Date(), "yyyy-MM-dd"),
  );
  const [manualEndDate, setManualEndDate] = useState(() =>
    format(new Date(), "yyyy-MM-dd"),
  );
  const [manualDuration, setManualDuration] = useState("30");
  const [manualLocation, setManualLocation] = useState("Google Meet");
  const [manualNotes, setManualNotes] = useState("");
  const [savingQuick, setSavingQuick] = useState(false);

  // Slide-out Event Inspector Drawer State
  const [inspectBooking, setInspectBooking] = useState<Doc<"crmBookings"> | null>(null);
  const [inspectSlot, setInspectSlot] = useState<InspectSlotPayload | null>(null);

  const pages = useMemo(() => pagesData?.pages ?? [], [pagesData?.pages]);
  const bookings = useMemo(() => bookingsData?.bookings ?? [], [bookingsData?.bookings]);
  const calendarSlots = useMemo(() => slotsData?.slots ?? [], [slotsData?.slots]);
  const googleConnected = Boolean(
    bookingsData?.googleConnected ?? pagesData?.googleConnected,
  );
  const googleEmail = bookingsData?.googleEmail ?? pagesData?.googleEmail;

  const selectedDateKey = format(selectedDate, "yyyy-MM-dd");
  const isSelectedDayBlocked = useMemo(
    () =>
      pages.some((p) => (p.blockedDates ?? []).includes(selectedDateKey)),
    [pages, selectedDateKey],
  );

  const calendarTitleFull = useMemo(() => {
    if (viewMode === "month") return format(selectedDate, "MMMM yyyy");
    if (viewMode === "week") {
      const ws = startOfWeek(selectedDate, { weekStartsOn: 1 });
      const we = endOfWeek(selectedDate, { weekStartsOn: 1 });
      return ws.getMonth() === we.getMonth()
        ? `${format(ws, "MMM d")} – ${format(we, "d, yyyy")}`
        : `${format(ws, "MMM d")} – ${format(we, "MMM d, yyyy")}`;
    }
    return format(selectedDate, "EEE, MMM d, yyyy");
  }, [selectedDate, viewMode]);

  const calendarTitleShort = useMemo(() => {
    if (viewMode === "month") return format(selectedDate, "MMM yyyy");
    if (viewMode === "week") {
      const ws = startOfWeek(selectedDate, { weekStartsOn: 1 });
      return `Wk ${format(ws, "MMM d")}`;
    }
    return format(selectedDate, "MMM d");
  }, [selectedDate, viewMode]);

  const navigateCalendarStep = (direction: -1 | 1) => {
    if (viewMode === "month") {
      setSelectedDate(
        direction < 0 ? subMonths(selectedDate, 1) : addMonths(selectedDate, 1),
      );
    } else if (viewMode === "week") {
      setSelectedDate(
        direction < 0 ? subWeeks(selectedDate, 1) : addWeeks(selectedDate, 1),
      );
    } else {
      setSelectedDate(addDays(selectedDate, direction));
    }
  };

  const scheduleAfterMenuClose = (fn: () => void) => {
    setNewMenuOpen(false);
    if (pendingMenuTimerRef.current !== null) {
      window.clearTimeout(pendingMenuTimerRef.current);
    }
    pendingMenuTimerRef.current = window.setTimeout(() => {
      pendingMenuTimerRef.current = null;
      fn();
    }, 0);
  };

  const blockedDateSet = useMemo(() => {
    const set = new Set<string>();
    for (const p of pages) {
      for (const d of p.blockedDates ?? []) set.add(d);
    }
    return set;
  }, [pages]);

  const sortedBlockedDates = useMemo(
    () => [...blockedDateSet].sort(),
    [blockedDateSet],
  );

  const agendaBookings = useMemo(() => {
    if (agendaFilter === "selected_day") {
      const selKey = format(selectedDate, "yyyy-MM-dd");
      return bookings.filter((b) => {
        if (b.status === "cancelled") return false;
        const sk = format(new Date(b.startAt), "yyyy-MM-dd");
        const ek = format(new Date(b.endAt), "yyyy-MM-dd");
        return selKey >= sk && selKey <= (ek >= sk ? ek : sk);
      });
    }
    if (agendaFilter === "completed") {
      return bookings.filter((b) => b.status === "completed").slice().reverse();
    }
    if (agendaFilter === "all") {
      return bookings.filter((b) => b.status !== "cancelled");
    }
    return bookings.filter((b) => b.status === "confirmed");
  }, [bookings, agendaFilter, selectedDate]);

  const visibleAgendaBookings = useMemo(() => {
    const q = agendaSearchQuery.trim().toLowerCase();
    if (!q) return agendaBookings;
    return agendaBookings.filter((b) => {
      const hay = `${b.customerName} ${b.customerPhone ?? ""} ${b.customerEmail ?? ""} ${b.bookingPageName ?? ""} ${b.locationLabel ?? ""}`.toLowerCase();
      return hay.includes(q);
    });
  }, [agendaBookings, agendaSearchQuery]);

  const stats = useMemo(() => {
    const now = new Date();
    const confirmed = bookings.filter((b) => b.status === "confirmed");
    const todayCount = confirmed.filter((b) => isSameDay(new Date(b.startAt), now)).length;
    const completedCount = bookings.filter((b) => b.status === "completed").length;
    const activePrograms = calendarSlots.filter((s) => s.status === "active").length;
    return {
      upcoming: confirmed.length,
      today: todayCount,
      completed: completedCount,
      slots: activePrograms,
    };
  }, [bookings, calendarSlots]);

  const openSlotsList = useMemo(
    () => calendarSlots.filter((s) => s.status === "active" && s.kind === "open_slot"),
    [calendarSlots],
  );

  const classProgramsList = useMemo(
    () =>
      calendarSlots.filter((s) => s.status === "active" && s.kind === "class_program"),
    [calendarSlots],
  );

  const countBookingsForSlot = (
    slot: Doc<"crmCalendarSlots">,
    fallbackDateKey?: string,
  ) => {
    const slotBounds = getSlotDateBounds(slot);
    return bookings.filter((b) => {
      if (b.status !== "confirmed" || b.calendarSlotId !== slot._id) return false;
      if (!slotBounds) {
        if (!fallbackDateKey) return true;
        const bBounds = getBookingDateBounds(b);
        return fallbackDateKey >= bBounds.startKey && fallbackDateKey <= bBounds.endKey;
      }
      const bBounds = getBookingDateBounds(b);
      return (
        bBounds.startKey <= slotBounds.endKey && bBounds.endKey >= slotBounds.startKey
      );
    }).length;
  };

  const applySlotToAppointment = (
    slot: Doc<"crmCalendarSlots">,
    fallbackDateKey: string,
  ) => {
    setQuickLinkedSlotId(slot._id);
    const sDate =
      slot.recurrence === "single" && slot.date ? slot.date : fallbackDateKey;
    const eDate =
      slot.recurrence === "single" && slot.endDate && slot.endDate >= sDate
        ? slot.endDate
        : sDate;
    const isAllDay = Boolean(slot.allDay);
    const isMultiDay = eDate > sDate;
    setManualAllDay(isAllDay);
    setManualStartDate(sDate);
    setManualEndDate(eDate);
    setManualStartAt(`${sDate}T${isAllDay ? "09:00" : slot.startTime}`);
    setManualEndAt(`${eDate}T${isAllDay ? "17:00" : slot.endTime}`);
    if (!isAllDay) {
      if (isMultiDay) {
        setManualDuration("custom");
      } else {
        const [sh, sm] = slot.startTime.split(":").map(Number);
        const [eh, em] = slot.endTime.split(":").map(Number);
        const diff = eh * 60 + em - (sh * 60 + sm);
        if (["15", "30", "45", "60", "90"].includes(String(diff))) {
          setManualDuration(String(diff));
        } else {
          setManualDuration("custom");
        }
      }
    }
    if (slot.locationLabel) {
      setManualLocation(slot.locationLabel);
    } else if (slot.hostName) {
      setManualLocation(`With ${slot.hostName}`);
    }
  };

  const filteredCrmContacts = useMemo(() => {
    const list = contacts ?? [];
    const q = contactPickerQuery.trim().toLowerCase();
    if (!q) return list.slice(0, 8);
    return list
      .filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          (c.phone ?? "").includes(q) ||
          (c.email ?? "").toLowerCase().includes(q) ||
          (c.company ?? "").toLowerCase().includes(q),
      )
      .slice(0, 8);
  }, [contacts, contactPickerQuery]);

  const openQuickSchedule = (
    req?: QuickCreateRequest & { allowSwitch?: boolean },
  ) => {
    const dateKey = req?.dateKey ?? format(selectedDate, "yyyy-MM-dd");
    const timeStr = req?.time ?? "09:00";
    const startHour = Number(timeStr.split(":")[0]) || 9;
    const endHour = Math.min(23, startHour + 1);
    const endStr = `${String(endHour).padStart(2, "0")}:${timeStr.split(":")[1] ?? "00"}`;

    const matchedSlot = req?.calendarSlotId
      ? calendarSlots.find((s) => s._id === req.calendarSlotId)
      : undefined;
    const flow: BookingFlowKind =
      req?.flow ??
      (matchedSlot?.kind === "class_program" ? "program" : "appointment");

    setBookingFlow(flow);
    setAllowFlowSwitch(Boolean(req?.allowSwitch));
    setSelectedContactId(undefined);
    setContactPickerQuery("");
    setContactPickerOpen(false);
    setCreateCrmContact(true);
    setManualStartAt(`${dateKey}T${timeStr}`);
    setManualEndAt(`${dateKey}T${endStr}`);
    setManualAllDay(false);
    setManualStartDate(dateKey);
    setManualEndDate(dateKey);
    setProgramSessionDate(dateKey);
    setCustName("");
    setCustPhone("");
    setCustEmail("");
    setManualDuration("30");
    setManualLocation("Google Meet");
    setManualNotes("");

    if (matchedSlot) {
      applySlotToAppointment(matchedSlot, dateKey);
      if (matchedSlot.recurrence === "single" && matchedSlot.date) {
        setProgramSessionDate(matchedSlot.date);
      }
    } else if (flow === "program" && classProgramsList.length === 1) {
      const onlyProg = classProgramsList[0]!;
      applySlotToAppointment(onlyProg, dateKey);
      if (onlyProg.recurrence === "single" && onlyProg.date) {
        setProgramSessionDate(onlyProg.date);
      }
    } else {
      setQuickLinkedSlotId(undefined);
    }

    setQuickOpen(true);
  };

  const lastPrefillIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!prefillBooking || prefillBooking.id === lastPrefillIdRef.current) return;
    lastPrefillIdRef.current = prefillBooking.id;
    openQuickSchedule({
      dateKey: format(selectedDate, "yyyy-MM-dd"),
      flow: "appointment",
      allowSwitch: true,
    });
    setSelectedContactId(prefillBooking.contactId);
    setCustName(prefillBooking.name);
    setCustPhone(prefillBooking.phone ?? "");
    setCustEmail(prefillBooking.email ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefillBooking?.id]);

  const openCreatePage = (
    kind: "appointment" | "program" = "appointment",
    preselectSlot?: Doc<"crmCalendarSlots">,
  ) => {
    setEditingPage(null);
    setPageType(kind);
    if (kind === "program" && preselectSlot) {
      const autoSlug = preselectSlot.title
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
      setPageName(preselectSlot.title);
      setPageSlug(autoSlug);
      setPageTitle(preselectSlot.title);
      setPageDesc(preselectSlot.notes ?? "");
      setLinkedSlotIds([preselectSlot._id]);
      setLocationLabel(preselectSlot.locationLabel ?? "");
      setAccentColor("#8b5cf6");
    } else {
      setPageName("");
      setPageSlug("");
      setPageTitle("");
      setPageDesc("");
      setLinkedSlotIds([]);
      setLocationLabel("");
      setAccentColor(kind === "program" ? "#8b5cf6" : "#10b981");
    }
    setDurationMinutes("30");
    setBufferMinutes("10");
    setWorkingDays(kind === "program" ? [] : [1, 2, 3, 4, 5, 6]);
    setStartTime("09:00");
    setEndTime("17:00");
    setLocationType("google_meet");
    setSyncGoogleCalendar(true);
    setWhatsappNumber("");
    setLinkMoreOptionsOpen(false);
    setPageDialogOpen(true);
  };

  const applyBridgeRef = useRef<
    (patch: Record<string, unknown>) => (() => void) | void
  >(() => {});
  useEffect(() => {
    applyBridgeRef.current = (rawPatch) => {
      const prevDate = selectedDate;
      const prevView = viewMode;
      const prevLayer = layerFilter;

      if (
        typeof rawPatch.selectedDate === "string" &&
        /^\d{4}-\d{2}-\d{2}$/.test(rawPatch.selectedDate)
      ) {
        setSelectedDate(new Date(`${rawPatch.selectedDate}T12:00:00`));
      }
      if (
        rawPatch.viewMode === "month" ||
        rawPatch.viewMode === "week" ||
        rawPatch.viewMode === "day"
      ) {
        setViewMode(rawPatch.viewMode);
      }
      if (
        rawPatch.layerFilter === "all" ||
        rawPatch.layerFilter === "appointments" ||
        rawPatch.layerFilter === "slots"
      ) {
        setLayerFilter(rawPatch.layerFilter);
      }
      const openModal =
        typeof rawPatch.openModal === "string" ? rawPatch.openModal : undefined;
      if (openModal === "new_appointment") {
        openQuickSchedule({
          dateKey:
            typeof rawPatch.selectedDate === "string"
              ? rawPatch.selectedDate
              : format(selectedDate, "yyyy-MM-dd"),
          flow: "appointment",
        });
      } else if (openModal === "new_program_registration") {
        openQuickSchedule({
          dateKey:
            typeof rawPatch.selectedDate === "string"
              ? rawPatch.selectedDate
              : format(selectedDate, "yyyy-MM-dd"),
          flow: "program",
        });
      } else if (openModal === "slots_manager") {
        setSlotsEditTarget(null);
        setSlotsManagerOpen(true);
      } else if (openModal === "new_appointment_link") {
        openCreatePage("appointment");
      } else if (openModal === "new_program_link") {
        openCreatePage("program");
      }

      return () => {
        setSelectedDate(prevDate);
        setViewMode(prevView);
        setLayerFilter(prevLayer);
      };
    };
  });

  useEffect(() => {
    if (!bridge) return;
    return bridge.registerBuildTarget({
      id: `crm-bookings-${workspaceId}`,
      tab: "crm-bookings",
      label: "Booking Calendar",
      applyPatch: (patch) => applyBridgeRef.current(patch),
    });
  }, [bridge, workspaceId]);

  useEffect(() => {
    if (!onStudioContextChange) return;
    const openDialogName = slotsManagerOpen
      ? "Open Slots, Classes & Blocked Time modal (Set Slots & Programs)"
      : quickOpen
        ? bookingFlow === "program"
          ? "New Program Registration modal"
          : "New Appointment modal"
        : pageDialogOpen
          ? pageType === "program"
            ? "Program Registration Link modal"
            : "Appointment Link modal"
          : inspectSlot
            ? `Inspecting Slot/Program: ${inspectSlot.slot.title}`
            : inspectBooking
              ? `Inspecting Booking: ${inspectBooking.customerName}`
              : "None (Main Booking Calendar view)";

    const slotsSummary = calendarSlots
      .map((s) => {
        const booked =
          s.kind === "class_program"
            ? bookings.filter(
                (b) => b.status === "confirmed" && b.calendarSlotId === s._id,
              ).length
            : 0;
        const when =
          s.recurrence === "weekly"
            ? `Weekly days=${JSON.stringify(s.daysOfWeek ?? [])}${s.untilDate ? ` until=${s.untilDate}` : ""}`
            : `${s.date ?? ""}${s.endDate ? `->${s.endDate}` : ""}`;
        return `- [${s.kind}] "${s.title}" (id=${s._id}, status=${s.status}, ${when}, ${s.allDay ? "All Day" : `${s.startTime}-${s.endTime}`}${s.kind === "class_program" ? `, seats=${booked}/${s.capacity ?? 10}` : ""}${s.price !== undefined ? `, price=${s.price} ${s.currency ?? "IDR"}` : ""}${s.catalogItemId ? `, catalogItemId=${s.catalogItemId}` : ""}${s.bookingPageId ? `, bookingPageId=${s.bookingPageId}` : ""}${s.moveToStageId ? `, moveToStageId=${s.moveToStageId}` : ""}${s.autoTag ? `, autoTag=${s.autoTag}` : ""}${s.locationLabel ? `, location=${s.locationLabel}` : ""})`;
      })
      .join("\n");

    const linksSummary = pages
      .map((p) => {
        const resolvedType = p.pageType === "program" ? "program" : "appointment";
        return `- [${resolvedType}] "${p.name}" (id=${p._id}, slug=${p.slug}, url=/book/${p.slug}, duration=${p.durationMinutes}m, buffer=${p.bufferMinutes}m, workingDays=${JSON.stringify(p.workingDays)}, hours=${p.startTime}-${p.endTime}, locationType=${p.locationType}${p.whatsappNumber ? `, whatsapp=${p.whatsappNumber}` : ""}, bookingsCount=${p.bookingsCount})`;
      })
      .join("\n");

    const upcomingBookings = bookings.filter((b) => b.status === "confirmed");
    const recentOtherBookings = bookings
      .filter((b) => b.status !== "confirmed")
      .slice(-15)
      .reverse();
    const bookingsSummary = [...upcomingBookings, ...recentOtherBookings]
      .slice(0, 40)
      .map(
        (b) =>
          `- [${b.status}] "${b.customerName}"${b.customerPhone ? ` (+${b.customerPhone})` : ""} -> ${b.bookingPageName ?? "Appointment"} | ${b.startAt} to ${b.endAt}${b.allDay ? " [All Day]" : ""}${b.checkedIn ? " [Checked In]" : ""}${b.calendarSlotId ? ` slotId=${b.calendarSlotId}` : ""} (id=${b._id})`,
      )
      .join("\n");

    const catalogSummary = (catalogItems ?? [])
      .map(
        (item) =>
          `- "${item.name}" (id=${item._id}, price=${item.price} ${item.currency})`,
      )
      .join("\n");

    const pipelineStagesSummary = (pipelines ?? [])
      .flatMap((pipeline) =>
        pipeline.stages
          .slice()
          .sort((a, b) => a.order - b.order)
          .map(
            (st) =>
              `- pipeline="${pipeline.name}" stageId="${st.id}" stageName="${st.name}"`,
          ),
      )
      .join("\n");

    onStudioContextChange(
      [
        `Active Screen: Sales & Operations -> Booking Calendar`,
        `Selected Date: ${format(selectedDate, "yyyy-MM-dd")} | View: ${viewMode} | Layer Filter: ${layerFilter}`,
        `Open Dialog: ${openDialogName}`,
        `Stats: ${stats.upcoming} Upcoming confirmed, ${stats.today} Today, ${stats.completed} Completed, ${stats.slots} Active Slots/Programs`,
        `Blocked Dates: ${sortedBlockedDates.length > 0 ? sortedBlockedDates.join(", ") : "(none)"}`,
        ``,
        `### Slots, Classes / Programs & Blocked Windows`,
        slotsSummary || "(none)",
        ``,
        `### Appointment Links & Program Registration Links`,
        linksSummary || "(none)",
        ``,
        `### Bookings (Upcoming Confirmed + Recent Completed/Cancelled)`,
        bookingsSummary || "(none)",
        ``,
        `### Available Catalog Items`,
        catalogSummary || "(none)",
        ``,
        `### Available Pipeline Stages`,
        pipelineStagesSummary || "(none)",
      ].join("\n"),
    );
  }, [
    onStudioContextChange,
    selectedDate,
    viewMode,
    layerFilter,
    slotsManagerOpen,
    quickOpen,
    bookingFlow,
    pageDialogOpen,
    pageType,
    inspectSlot,
    inspectBooking,
    calendarSlots,
    bookings,
    pages,
    stats,
    sortedBlockedDates,
    catalogItems,
    pipelines,
  ]);

  const openInspectBooking = (b: Doc<"crmBookings">) => {
    setInspectSlot(null);
    setInspectBooking(b);
  };

  const openEditPage = (p: Doc<"crmBookingPages">) => {
    const resolvedType = p.pageType ?? "appointment";
    setEditingPage(p);
    setPageType(resolvedType);
    setLinkedSlotIds(
      calendarSlots
        .filter((s) => s.bookingPageId === p._id && s.kind === "class_program")
        .map((s) => s._id),
    );
    setPageName(p.name);
    setPageSlug(p.slug);
    setPageTitle(p.title ?? p.name);
    setPageDesc(p.description ?? "");
    setDurationMinutes(String(p.durationMinutes));
    setBufferMinutes(String(p.bufferMinutes));
    setWorkingDays(p.workingDays);
    setStartTime(p.startTime);
    setEndTime(p.endTime);
    setLocationType(p.locationType);
    setLocationLabel(p.locationLabel ?? "");
    setSyncGoogleCalendar(p.syncGoogleCalendar);
    setAccentColor(
      p.accentColor ?? (resolvedType === "program" ? "#8b5cf6" : "#10b981"),
    );
    setWhatsappNumber(p.whatsappNumber ?? "");
    setLinkMoreOptionsOpen(false);
    setPageDialogOpen(true);
  };

  const handleSavePage = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = pageName.trim();
    const cleanSlug =
      pageSlug.trim() ||
      cleanName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
    if (!cleanName || !cleanSlug) return;
    setSavingPage(true);
    try {
      await saveBookingPage({
        workspaceId,
        pageId: editingPage?._id,
        pageType,
        ...(pageType === "program" ? { linkedSlotIds } : {}),
        name: cleanName,
        slug: cleanSlug,
        title: pageTitle.trim() || undefined,
        description: pageDesc.trim() || undefined,
        ...(pageType === "appointment"
          ? {
              durationMinutes: Number(durationMinutes) || 30,
              bufferMinutes: Number(bufferMinutes) || 0,
              workingDays,
              startTime,
              endTime,
            }
          : {
              workingDays: [],
            }),
        locationType,
        locationLabel: locationLabel.trim() || undefined,
        syncGoogleCalendar,
        accentColor,
        whatsappNumber: whatsappNumber.trim() || undefined,
      });
      toast.success(
        editingPage
          ? pageType === "program"
            ? "Program registration link updated"
            : "Appointment link updated"
          : pageType === "program"
            ? "Program registration link created"
            : "Appointment link created",
      );
      if (!editingPage) setOverviewCardExpanded(true);
      setPageDialogOpen(false);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not save booking link"));
    } finally {
      setSavingPage(false);
    }
  };

  const handleSaveQuick = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingQuick || !custName.trim()) return;
    setSavingQuick(true);
    try {
      if (bookingFlow === "program") {
        const chosenProg = classProgramsList.find((s) => s._id === quickLinkedSlotId);
        if (!chosenProg) {
          toast.error("Please select a Class / Program first");
          return;
        }
        const sDate =
          chosenProg.recurrence === "single" && chosenProg.date
            ? chosenProg.date
            : programSessionDate;
        const eDate =
          chosenProg.recurrence === "single" &&
          chosenProg.endDate &&
          chosenProg.endDate >= sDate
            ? chosenProg.endDate
            : sDate;
        const isAllDay = Boolean(chosenProg.allDay);
        const startIso = new Date(
          `${sDate}T${isAllDay ? "00:00:00" : `${chosenProg.startTime}:00`}`,
        ).toISOString();
        const endIso = new Date(
          `${eDate}T${isAllDay ? "23:59:59" : `${chosenProg.endTime}:00`}`,
        ).toISOString();

        await createManualBooking({
          workspaceId,
          calendarSlotId: chosenProg._id,
          ...(selectedContactId ? { contactId: selectedContactId } : {}),
          createCrmContact,
          customerName: custName.trim(),
          customerPhone: custPhone.trim() || undefined,
          customerEmail: custEmail.trim() || undefined,
          startAt: startIso,
          endAt: endIso,
          ...(isAllDay ? { allDay: true } : {}),
          timezoneOffsetMinutes: -new Date().getTimezoneOffset(),
          locationLabel: chosenProg.locationLabel || manualLocation.trim() || undefined,
          notes: manualNotes.trim() || undefined,
          syncGoogleCalendar: googleConnected,
        });
        toast.success(`Registered ${custName.trim()} into ${chosenProg.title}`);
      } else {
        let startIso: string;
        let endIso: string | undefined;
        let dur: number | undefined;
        if (manualAllDay) {
          if (!manualStartDate) return;
          const endDay =
            manualEndDate && manualEndDate >= manualStartDate
              ? manualEndDate
              : manualStartDate;
          startIso = new Date(`${manualStartDate}T00:00:00`).toISOString();
          endIso = new Date(`${endDay}T23:59:59`).toISOString();
        } else if (manualDuration === "custom") {
          if (!manualStartAt || !manualEndAt) return;
          startIso = new Date(manualStartAt).toISOString();
          endIso = new Date(manualEndAt).toISOString();
        } else {
          if (!manualStartAt) return;
          startIso = new Date(manualStartAt).toISOString();
          dur = Number(manualDuration) || 30;
        }
        await createManualBooking({
          workspaceId,
          calendarSlotId: quickLinkedSlotId,
          ...(selectedContactId ? { contactId: selectedContactId } : {}),
          createCrmContact,
          customerName: custName.trim(),
          customerPhone: custPhone.trim() || undefined,
          customerEmail: custEmail.trim() || undefined,
          startAt: startIso,
          ...(endIso ? { endAt: endIso } : {}),
          ...(dur ? { durationMinutes: dur } : {}),
          ...(manualAllDay ? { allDay: true } : {}),
          timezoneOffsetMinutes: -new Date().getTimezoneOffset(),
          locationLabel: manualLocation.trim() || undefined,
          notes: manualNotes.trim() || undefined,
          syncGoogleCalendar: googleConnected,
        });
        toast.success("Appointment scheduled");
      }
      setQuickOpen(false);
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not save item"));
    } finally {
      setSavingQuick(false);
    }
  };

  const handleToggleBlockDay = async (dateKey: string) => {
    try {
      const res = await toggleBlockedDate({ workspaceId, date: dateKey });
      toast.success(
        res.blocked
          ? `Blocked ${dateKey} (no public bookings allowed)`
          : `Unblocked ${dateKey}`,
      );
    } catch (err) {
      toast.error(
        getErrorMessage(
          err,
          "Could not toggle block — create a Booking Link first or add a Block Time slot.",
        ),
      );
    }
  };

  const copyBookingLink = async (slug: string) => {
    const url = `${window.location.origin}/book/${slug}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Booking link copied");
    } catch {
      toast.error("Could not copy link");
    }
  };

  const copyWhatsappInvite = async (p: Doc<"crmBookingPages">) => {
    const url = `${window.location.origin}/book/${p.slug}`;
    const msg = `Hi! You can pick a convenient time for "${p.title ?? p.name}" (${p.durationMinutes} min, ${p.startTime}–${p.endTime}) here:\n${url}`;
    try {
      await navigator.clipboard.writeText(msg);
      toast.success("WhatsApp invite with link copied");
    } catch {
      toast.error("Could not copy invite");
    }
  };

  const buildConfirmationMessage = (booking: Doc<"crmBookings">) => {
    const start = new Date(booking.startAt);
    const end = new Date(booking.endAt);
    const dateDesc = !isSameDay(start, end)
      ? `${format(start, "MMM d")} → ${format(end, "MMM d, yyyy")}`
      : booking.allDay
        ? `${format(start, "EEE, MMM d, yyyy")} (All Day)`
        : `${format(start, "EEE, MMM d, yyyy")} at ${format(start, "HH:mm")}–${format(end, "HH:mm")}`;
    const session = booking.bookingPageName || "your appointment";
    const loc = booking.locationLabel ? ` (${booking.locationLabel})` : "";
    return `Hi ${booking.customerName}! Your booking for "${session}" on ${dateDesc}${loc} is confirmed. Please let us know if you need any changes!`;
  };

  const handleCopyBookingConfirmation = async (booking: Doc<"crmBookings">) => {
    const msg = buildConfirmationMessage(booking);
    try {
      await navigator.clipboard.writeText(msg);
      toast.success("Confirmation message copied for WhatsApp");
    } catch {
      toast.error("Could not copy confirmation");
    }
  };

  const handleSendWhatsAppConfirmation = async (booking: Doc<"crmBookings">) => {
    const msg = buildConfirmationMessage(booking);
    if (booking.contactId && onOpenChatWithDraft) {
      setInspectBooking(null);
      setInspectSlot(null);
      onOpenChatWithDraft(booking.contactId, msg);
      toast.success("Parked WhatsApp confirmation draft in Inbox");
      return;
    }
    await handleCopyBookingConfirmation(booking);
  };

  const inspectSlotAttendees = useMemo(() => {
    if (!inspectSlot) return [];
    const slot = inspectSlot.slot;
    const slotBounds = getSlotDateBounds(slot);
    return bookings.filter((b) => {
      if (b.status !== "confirmed" || b.calendarSlotId !== slot._id) return false;
      const bBounds = getBookingDateBounds(b);
      if (slotBounds) {
        return (
          bBounds.startKey <= slotBounds.endKey && bBounds.endKey >= slotBounds.startKey
        );
      }
      return (
        inspectSlot.dateKey >= bBounds.startKey && inspectSlot.dateKey <= bBounds.endKey
      );
    });
  }, [bookings, inspectSlot]);

  const inspectBookingLinkedSlot = useMemo(() => {
    if (!inspectBooking?.calendarSlotId) return null;
    return calendarSlots.find((s) => s._id === inspectBooking.calendarSlotId) ?? null;
  }, [inspectBooking, calendarSlots]);

  const inspectSlotLinkedPage = useMemo(() => {
    if (!inspectSlot?.slot.bookingPageId) return null;
    return pages.find((p) => p._id === inspectSlot.slot.bookingPageId) ?? null;
  }, [inspectSlot, pages]);

  const appointmentPages = useMemo(
    () => pages.filter((p) => (p.pageType ?? "appointment") !== "program"),
    [pages],
  );
  const programPages = useMemo(
    () => pages.filter((p) => p.pageType === "program"),
    [pages],
  );

  const railButtonActive = isRailInline ? railOpen : mobileRailOpen;
  const hasActiveFilters = layerFilter !== "all";

  if (pagesData === undefined || bookingsData === undefined || slotsData === undefined) {
    return (
      <div className="flex h-full items-center justify-center">
        <Spinner className="size-6 text-primary" />
      </div>
    );
  }

  const renderLinkRow = (
    p: Doc<"crmBookingPages">,
    isProgram: boolean,
    inSheet: boolean,
  ) => {
    const accent = p.accentColor ?? (isProgram ? "#8b5cf6" : "#10b981");
    const sublabel = isProgram ? "Program" : `${p.durationMinutes}m`;
    return (
      <div
        key={p._id}
        className="group flex items-center justify-between gap-1.5 rounded-lg border border-transparent px-2 py-1.5 text-xs transition-colors hover:border-border/70 hover:bg-background"
      >
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="size-2 shrink-0 rounded-full"
            style={{ backgroundColor: accent }}
          />
          <span className="truncate font-medium text-foreground">{p.name}</span>
          <span className="shrink-0 text-[10px] text-muted-foreground tabular-nums">
            {sublabel}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <Button
            type="button"
            size="icon"
            variant="ghost"
            title={`Copy /book/${p.slug}`}
            aria-label={`Copy link for ${p.name}`}
            onClick={() => void copyBookingLink(p.slug)}
            className="size-6 cursor-pointer text-muted-foreground hover:text-foreground"
          >
            <Copy className="size-3" />
          </Button>
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                aria-label={`More actions for ${p.name}`}
                className="size-6 cursor-pointer text-muted-foreground hover:text-foreground"
              >
                <MoreHorizontal className="size-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-40 bg-card">
              <DropdownMenuItem
                className="cursor-pointer text-xs"
                onSelect={() => void copyWhatsappInvite(p)}
              >
                <Send className="mr-2 size-3.5 text-emerald-500" />
                WA Invite
              </DropdownMenuItem>
              <DropdownMenuItem asChild className="cursor-pointer text-xs">
                <a
                  href={`/book/${p.slug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <ExternalLink className="mr-2 size-3.5" />
                  Preview Page
                </a>
              </DropdownMenuItem>
              <DropdownMenuItem
                className="cursor-pointer text-xs"
                onSelect={() => {
                  if (inSheet) setMobileRailOpen(false);
                  scheduleAfterMenuClose(() => openEditPage(p));
                }}
              >
                <Pencil className="mr-2 size-3.5" />
                Edit Link
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="destructive"
                className="cursor-pointer text-xs"
                onSelect={() => {
                  scheduleAfterMenuClose(() => setDeleteLinkTarget(p));
                }}
              >
                <Trash2 className="mr-2 size-3.5" />
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    );
  };

  const renderRailContent = (inSheet: boolean) => {
    const totalLinks = pages.length;
    return (
      <>
        {/* Card #1: Combined Collapsible Booking Pulse + Booking Links */}
        <div className="rounded-xl border border-border/80 bg-sidebar-accent shadow-[inset_2.5px_0_0_var(--primary)]">
          <button
            type="button"
            aria-expanded={overviewCardExpanded}
            onClick={() => setOverviewCardExpanded((v) => !v)}
            className="flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2.5 text-left"
          >
            <div className="flex min-w-0 items-center gap-2">
              <span
                className={cn(
                  "size-2 shrink-0 rounded-full",
                  googleConnected ? "bg-emerald-500" : "bg-primary",
                )}
              />
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-sidebar-accent-foreground">
                  Pulse &amp; Links
                </p>
                <p className="truncate text-[10px] text-muted-foreground tabular-nums">
                  {stats.upcoming} upcoming · {stats.today} today · {totalLinks}{" "}
                  {totalLinks === 1 ? "link" : "links"}
                </p>
              </div>
            </div>
            {overviewCardExpanded ? (
              <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
            ) : (
              <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
            )}
          </button>

          {overviewCardExpanded && (
            <div className="space-y-3 border-t border-border/60 px-3 pt-2.5 pb-3">
              {/* Quiet Stats */}
              <div className="grid grid-cols-3 gap-1.5 text-center">
                <div className="rounded-lg bg-foreground/[0.04] px-2 py-1.5">
                  <p className="text-sm font-semibold tabular-nums leading-tight text-sidebar-accent-foreground">
                    {stats.upcoming}
                  </p>
                  <p className="text-[10px] text-muted-foreground">Upcoming</p>
                </div>
                <div className="rounded-lg bg-foreground/[0.04] px-2 py-1.5">
                  <p className="text-sm font-semibold tabular-nums leading-tight text-sidebar-accent-foreground">
                    {stats.today}
                  </p>
                  <p className="text-[10px] text-muted-foreground">Today</p>
                </div>
                <div className="rounded-lg bg-foreground/[0.04] px-2 py-1.5">
                  <p className="text-sm font-semibold tabular-nums leading-tight text-sidebar-accent-foreground">
                    {stats.completed}
                  </p>
                  <p className="text-[10px] text-muted-foreground">Done</p>
                </div>
              </div>

              {/* Google Sync Status */}
              <div className="flex items-center justify-between text-[10px]">
                <span className="text-muted-foreground">Google Calendar</span>
                {googleConnected ? (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span className="inline-flex cursor-default items-center gap-1 rounded-full bg-emerald-500/12 px-2 py-0.5 font-medium text-emerald-700 dark:text-emerald-300">
                        <span className="size-1.5 rounded-full bg-emerald-500" />
                        Synced
                      </span>
                    </TooltipTrigger>
                    <TooltipContent side="bottom">
                      {googleEmail
                        ? `Synced with ${googleEmail}`
                        : "Google Calendar connected"}
                    </TooltipContent>
                  </Tooltip>
                ) : (
                  <Link
                    to={`/w/${workspaceId}/settings?tab=integrations`}
                    className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                  >
                    Connect
                  </Link>
                )}
              </div>

              {/* Quick GIA Shortcuts */}
              <div className="space-y-1.5 border-t border-border/60 pt-2.5">
                <p className="flex items-center gap-1 text-[10px] font-medium text-muted-foreground">
                  <Sparkles className="size-2.5 text-primary" />
                  Quick ask GIA
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    {
                      label: "Block holidays",
                      topic: "blocking holidays on Booking Calendar",
                    },
                    {
                      label: "Create link",
                      topic: "creating a new booking link",
                    },
                    {
                      label: "Add class",
                      topic: "adding a recurring class or program",
                    },
                  ].map((chip) => (
                    <button
                      key={chip.label}
                      type="button"
                      onClick={() => {
                        if (inSheet) setMobileRailOpen(false);
                        onGreetGia?.(chip.topic);
                      }}
                      className="cursor-pointer rounded-full border border-border/70 bg-background/70 px-2 py-0.5 text-[10px] font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:bg-background hover:text-foreground"
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Compact 1-line Booking Links */}
              <div className="space-y-1.5 border-t border-border/60 pt-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-medium text-muted-foreground">
                    Booking Links ({totalLinks})
                  </span>
                </div>
                {totalLinks === 0 ? (
                  <p className="rounded-lg border border-dashed border-border/70 px-2.5 py-2 text-center text-[11px] text-muted-foreground">
                    No links yet. Use + New or ask GIA.
                  </p>
                ) : (
                  <div className="space-y-0.5">
                    {appointmentPages.map((p) => renderLinkRow(p, false, inSheet))}
                    {programPages.map((p) => renderLinkRow(p, true, inSheet))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Divider + Freely Scrolling Agenda (at bottom, fills rail height) */}
        <div className="flex min-h-0 flex-1 flex-col gap-2 border-t border-border/60 pt-2.5">
          <div className="flex shrink-0 items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <h3 className="truncate text-[11px] font-semibold text-muted-foreground">
                Agenda
              </h3>
              <span className="rounded-full bg-foreground/10 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums leading-none text-foreground">
                {visibleAgendaBookings.length}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-0.5">
              <Button
                type="button"
                size="icon"
                variant={agendaSearchOpen ? "secondary" : "ghost"}
                className="size-6 cursor-pointer text-muted-foreground"
                aria-label="Search bookings"
                onClick={() => {
                  setAgendaSearchOpen((open) => {
                    if (open) setAgendaSearchQuery("");
                    return !open;
                  });
                }}
              >
                <Search className="size-3" />
              </Button>
              {!inSheet && (
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="size-6 cursor-pointer text-muted-foreground"
                  aria-label="Hide agenda rail"
                  onClick={() => setRailOpen(false)}
                >
                  <X className="size-3.5" />
                </Button>
              )}
            </div>
          </div>

          {agendaSearchOpen && (
            <div className="relative shrink-0">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={agendaSearchQuery}
                onChange={(e) => setAgendaSearchQuery(e.target.value)}
                placeholder="Filter agenda…"
                className="h-7 bg-background pr-7 pl-7 text-xs"
              />
              {agendaSearchQuery && (
                <button
                  type="button"
                  aria-label="Clear agenda search"
                  onClick={() => setAgendaSearchQuery("")}
                  className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer text-muted-foreground hover:text-foreground"
                >
                  <X className="size-3" />
                </button>
              )}
            </div>
          )}

          {/* Calm Agenda Filter Pills */}
          <div className="grid shrink-0 grid-cols-4 gap-1">
            {(
              [
                { key: "upcoming", label: "Upcoming" },
                { key: "selected_day", label: format(selectedDate, "MMM d") },
                { key: "completed", label: "Done" },
                { key: "all", label: "All" },
              ] as const
            ).map((f) => {
              const active = agendaFilter === f.key;
              return (
                <button
                  key={f.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setAgendaFilter(f.key)}
                  className={cn(
                    "h-6 cursor-pointer truncate rounded-md px-1 text-[10px] transition-colors",
                    active
                      ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground shadow-[inset_2px_0_0_var(--primary)]"
                      : "font-medium text-muted-foreground hover:bg-foreground/5 hover:text-foreground",
                  )}
                >
                  {f.label}
                </button>
              );
            })}
          </div>

          <div className="min-h-0 flex-1 space-y-2 pb-2">
            {visibleAgendaBookings.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-border/70 px-3 py-6 text-center text-muted-foreground">
                <CalendarIcon className="size-5 opacity-40" />
                <p className="text-xs font-medium text-foreground">
                  {agendaSearchQuery.trim()
                    ? "No matching bookings"
                    : "No appointments"}
                </p>
                <p className="text-[11px] leading-snug">
                  {agendaSearchQuery.trim()
                    ? "Try another name or clear your search."
                    : "Click any date or + New to schedule."}
                </p>
                {agendaSearchQuery.trim() && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="mt-1 h-7 cursor-pointer gap-1 text-[11px]"
                    onClick={() => setAgendaSearchQuery("")}
                  >
                    <X className="size-3" />
                    Clear search
                  </Button>
                )}
              </div>
            ) : (
              visibleAgendaBookings.map((b) => {
                const start = new Date(b.startAt);
                const end = new Date(b.endAt);
                return (
                  <div
                    key={b._id}
                    onClick={() => {
                      if (inSheet) setMobileRailOpen(false);
                      openInspectBooking(b);
                    }}
                    className="group flex cursor-pointer items-start justify-between gap-2 rounded-xl border border-border/70 bg-background p-2.5 text-xs transition-colors hover:border-primary/45 hover:bg-foreground/[0.02]"
                  >
                    <div className="flex min-w-0 items-start gap-2">
                      <div className="flex shrink-0 flex-col items-center rounded-md border border-border/60 bg-muted/40 px-2 py-1 text-center">
                        <span className="text-[9px] font-medium uppercase text-muted-foreground">
                          {format(start, "MMM")}
                        </span>
                        <span className="text-xs font-bold leading-none tabular-nums">
                          {format(start, "d")}
                        </span>
                      </div>
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate font-semibold text-foreground">
                            {b.customerName}
                          </span>
                          {b.status === "completed" && (
                            <Badge variant="secondary" className="h-4 px-1 text-[9px]">
                              Done
                            </Badge>
                          )}
                        </div>
                        <p className="flex items-center gap-1 text-[11px] text-muted-foreground tabular-nums">
                          <Clock className="size-2.5 shrink-0" />
                          <span className="truncate">
                            {!isSameDay(start, end)
                              ? `${format(start, "MMM d")} → ${format(end, "MMM d")}`
                              : b.allDay
                                ? "All Day"
                                : `${format(start, "HH:mm")}–${format(end, "HH:mm")}`}
                            {b.bookingPageName ? ` · ${b.bookingPageName}` : ""}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div
                      className="flex shrink-0 items-center gap-0.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {b.status === "confirmed" && (
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          title="Mark Completed"
                          aria-label="Mark completed"
                          onClick={() =>
                            void updateBookingStatus({
                              workspaceId,
                              bookingId: b._id,
                              status: "completed",
                            }).then(() => toast.success("Marked completed"))
                          }
                          className="size-6 cursor-pointer text-emerald-600 opacity-0 transition-opacity hover:bg-emerald-500/10 group-focus-within:opacity-100 group-hover:opacity-100"
                        >
                          <Check className="size-3" />
                        </Button>
                      )}
                      <ConfirmDeleteButton
                        itemType="booking"
                        itemName={b.customerName}
                        size="icon"
                        className="size-6 cursor-pointer text-muted-foreground opacity-0 transition-opacity hover:text-destructive group-focus-within:opacity-100 group-hover:opacity-100"
                        onConfirm={() =>
                          deleteBooking({ workspaceId, bookingId: b._id })
                        }
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </>
    );
  };

  return (
    <div
      ref={containerRef}
      className="@container flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-background"
    >
      {/* ONE Calm Single-Row Top Header */}
      <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border/70 bg-background px-2.5 sm:px-4">
        <div className="flex min-w-0 items-center gap-1.5">
          <div className="flex shrink-0 items-center gap-0.5">
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="size-7 cursor-pointer"
              aria-label="Previous period"
              onClick={() => navigateCalendarStep(-1)}
            >
              <ChevronLeft className="size-4" />
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 cursor-pointer px-2 text-xs"
              onClick={() => setSelectedDate(new Date())}
            >
              Today
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="size-7 cursor-pointer"
              aria-label="Next period"
              onClick={() => navigateCalendarStep(1)}
            >
              <ChevronRight className="size-4" />
            </Button>
          </div>

          <h2 className="truncate text-xs font-semibold text-foreground @[720px]:text-sm">
            <span className="hidden @[860px]:inline">{calendarTitleFull}</span>
            <span className="@[860px]:hidden">{calendarTitleShort}</span>
          </h2>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <div
            role="group"
            aria-label="Calendar view mode"
            className="inline-flex items-center gap-0.5 rounded-lg border border-border/60 bg-muted/30 p-0.5"
          >
            {VIEW_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = viewMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={active}
                  title={tab.label}
                  onClick={() => setViewMode(tab.id)}
                  className={cn(
                    CALM_PILL_TAB_BASE,
                    "h-6 whitespace-nowrap px-2",
                    active ? CALM_PILL_TAB_ACTIVE : CALM_PILL_TAB_INACTIVE,
                  )}
                >
                  <Icon className="size-3 shrink-0" />
                  <span className="hidden @[820px]:inline">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Filters Popover (Layer + Weekly Open Slots + Block Day + Manage Slots) */}
          <Popover>
            <PopoverTrigger asChild>
              <Button
                type="button"
                size="sm"
                variant="outline"
                aria-label="Filters"
                title="Filters & Schedule Options"
                className="relative h-7 cursor-pointer gap-1.5 rounded-lg px-2 text-xs"
              >
                <SlidersHorizontal className="size-3.5" />
                <span className="hidden @[980px]:inline">Filters</span>
                {hasActiveFilters && (
                  <span
                    className="size-1.5 rounded-full bg-primary"
                    aria-label="Filters active"
                  />
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent
              align="end"
              className="w-72 space-y-3 border-border bg-card p-3 shadow-xl"
            >
              <div className="space-y-1.5">
                <p className="text-[11px] font-medium text-muted-foreground">
                  Calendar Layer
                </p>
                <div className="grid grid-cols-1 gap-1">
                  {(
                    [
                      { key: "all", label: "All items" },
                      { key: "appointments", label: "Appointments only" },
                      { key: "slots", label: "Slots & Programs only" },
                    ] as const
                  ).map((opt) => {
                    const active = layerFilter === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setLayerFilter(opt.key)}
                        className={cn(
                          "flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors",
                          active
                            ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground shadow-[inset_2px_0_0_var(--primary)]"
                            : "text-muted-foreground hover:bg-foreground/5 hover:text-foreground",
                        )}
                      >
                        <span>{opt.label}</span>
                        {active && <Check className="size-3.5 text-primary" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-border/60 pt-2.5">
                <div>
                  <p className="text-xs font-medium text-foreground">
                    Show weekly open slots
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    Display repeating hours on Month view
                  </p>
                </div>
                <Switch
                  checked={showRepeatingSlots}
                  onCheckedChange={setShowRepeatingSlots}
                  aria-label="Show weekly open slots on Month view"
                  className="cursor-pointer"
                />
              </div>

              <div className="space-y-1.5 border-t border-border/60 pt-2.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-medium text-muted-foreground">
                    Blocked dates
                  </span>
                  <span className="font-semibold tabular-nums text-foreground">
                    {sortedBlockedDates.length}
                  </span>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant={isSelectedDayBlocked ? "destructive" : "outline"}
                  className="h-7 w-full cursor-pointer justify-start gap-1.5 text-xs"
                  onClick={() => void handleToggleBlockDay(selectedDateKey)}
                >
                  <Ban className="size-3" />
                  <span>
                    {isSelectedDayBlocked
                      ? `Unblock ${format(selectedDate, "MMM d")}`
                      : `Block ${format(selectedDate, "MMM d")}`}
                  </span>
                </Button>
                {sortedBlockedDates.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {sortedBlockedDates.slice(0, 8).map((d) => (
                      <Badge
                        key={d}
                        variant="outline"
                        className="h-5 border-rose-500/35 bg-rose-500/10 px-1.5 text-[10px] font-normal tabular-nums text-rose-700 dark:text-rose-300"
                      >
                        {d}
                      </Badge>
                    ))}
                    {sortedBlockedDates.length > 8 && (
                      <Badge variant="outline" className="h-5 px-1.5 text-[10px]">
                        +{sortedBlockedDates.length - 8}
                      </Badge>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-1 border-t border-border/60 pt-2.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 w-full cursor-pointer justify-start gap-1.5 text-xs"
                  onClick={() => {
                    setSlotsEditTarget(null);
                    setSlotsManagerOpen(true);
                  }}
                >
                  <Clock className="size-3.5 text-primary" />
                  <span>Manage Slots &amp; Rules</span>
                </Button>
                {hasActiveFilters && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 w-full cursor-pointer gap-1 text-xs text-muted-foreground"
                    onClick={() => setLayerFilter("all")}
                  >
                    <X className="size-3.5" />
                    Show all layers
                  </Button>
                )}
              </div>
            </PopoverContent>
          </Popover>

          {/* Agenda Rail Toggle */}
          <Button
            type="button"
            size="sm"
            variant={railButtonActive ? "secondary" : "outline"}
            aria-label="Booking Agenda"
            title="Booking Agenda"
            className="h-7 cursor-pointer gap-1.5 rounded-lg px-2 text-xs"
            onClick={() => {
              if (isRailInline) setRailOpen((v) => !v);
              else setMobileRailOpen((v) => !v);
            }}
          >
            <ListTodo className="size-3.5" />
            <span className="hidden @[980px]:inline">Agenda</span>
            <span className="rounded-full bg-foreground/10 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums leading-none">
              {stats.upcoming}
            </span>
          </Button>

          {/* Ask GIA Button */}
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 cursor-pointer gap-1.5 rounded-lg px-2 text-xs"
            onClick={() => onGreetGia?.("Booking Calendar")}
          >
            <Sparkles className="size-3.5 text-primary" />
            <span className="hidden @[720px]:inline">Ask GIA</span>
          </Button>

          {/* Single + New Dropdown */}
          <DropdownMenu
            modal={false}
            open={newMenuOpen}
            onOpenChange={setNewMenuOpen}
          >
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                size="sm"
                aria-label="Create new booking, link, or slot"
                className="h-7 cursor-pointer gap-1 rounded-lg px-2.5 text-xs font-medium"
              >
                <Plus className="size-3.5" />
                <span>New</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52 bg-card">
              <DropdownMenuItem
                className="cursor-pointer text-xs"
                onSelect={() => {
                  const dateKey = format(selectedDate, "yyyy-MM-dd");
                  scheduleAfterMenuClose(() =>
                    openQuickSchedule({ dateKey, flow: "appointment" }),
                  );
                }}
              >
                <CalendarCheck2 className="mr-2 size-3.5" />
                <span>New Appointment</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                className="cursor-pointer text-xs"
                onSelect={() => {
                  const dateKey = format(selectedDate, "yyyy-MM-dd");
                  scheduleAfterMenuClose(() =>
                    openQuickSchedule({ dateKey, flow: "program" }),
                  );
                }}
              >
                <Users className="mr-2 size-3.5" />
                <span>Register for Program</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="cursor-pointer text-xs"
                onSelect={() => {
                  scheduleAfterMenuClose(() => openCreatePage("appointment"));
                }}
              >
                <Link2 className="mr-2 size-3.5" />
                <span>New Appointment Link</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                className="cursor-pointer text-xs"
                onSelect={() => {
                  scheduleAfterMenuClose(() => openCreatePage("program"));
                }}
              >
                <Link2 className="mr-2 size-3.5 text-violet-500" />
                <span>New Program Link</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="cursor-pointer text-xs"
                onSelect={() => {
                  scheduleAfterMenuClose(() => {
                    setSlotsEditTarget(null);
                    setSlotsManagerOpen(true);
                  });
                }}
              >
                <Clock className="mr-2 size-3.5 text-emerald-500" />
                <span>Slots &amp; Block Days</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Two-Column Body: Left Shaded Rail + Main Calendar Stage */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden @[480px]:flex-row">
        {railOpen && (
          <aside className="hidden shrink-0 flex-col gap-3 overflow-y-auto border-r border-border/70 bg-muted/25 p-3 @[960px]:flex @[960px]:w-[296px] @[1120px]:w-[320px]">
            {renderRailContent(false)}
          </aside>
        )}

        {/* Right Calm Stage */}
        <div className="min-w-0 flex-1 overflow-auto p-4">
          <BookingCalendarGrid
            bookings={bookings}
            calendarSlots={calendarSlots}
            blockedDates={blockedDateSet}
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
            viewMode={viewMode}
            onViewModeChange={setViewMode}
            layerFilter={layerFilter}
            showRepeatingSlots={showRepeatingSlots}
            onQuickCreate={(req) =>
              openQuickSchedule({
                ...req,
                flow: req.flow ?? "appointment",
                allowSwitch: true,
              })
            }
            onSelectBooking={openInspectBooking}
            onSelectSlot={(slot, dateKey, bookedCount) => {
              setInspectBooking(null);
              setInspectSlot({ slot, dateKey, bookedCount });
            }}
          />
        </div>
      </div>

      {/* Mobile / Narrow Left Rail Sheet (< 960px) */}
      <Sheet open={mobileRailOpen} onOpenChange={setMobileRailOpen}>
        <SheetContent
          side="right"
          className="flex w-80 flex-col gap-0 border-l bg-card p-0"
        >
          <SheetHeader className="border-b border-border/60 px-4 py-3 pr-10 text-left">
            <SheetTitle className="text-sm">Booking Agenda &amp; Links</SheetTitle>
            <SheetDescription className="text-xs">
              Review upcoming bookings, slots, and shareable links.
            </SheetDescription>
          </SheetHeader>
          <div className="flex flex-1 flex-col gap-3 overflow-y-auto bg-muted/20 p-3">
            {renderRailContent(true)}
          </div>
        </SheetContent>
      </Sheet>

      {/* Slide-out Event Inspection Drawer */}
      <BookingInspectDrawer
        booking={inspectBooking}
        linkedSlot={inspectBookingLinkedSlot}
        slotInfo={inspectSlot}
        slotAttendees={inspectSlotAttendees}
        linkedBookingPage={inspectSlotLinkedPage}
        onClose={() => {
          setInspectBooking(null);
          setInspectSlot(null);
        }}
        onOpenContact360={onOpenContact360}
        onOpenChat={onOpenChat}
        onOpenChatWithDraft={onOpenChatWithDraft}
        onSendWhatsAppConfirmation={handleSendWhatsAppConfirmation}
        onCopyConfirmation={handleCopyBookingConfirmation}
        onToggleCheckIn={async (booking) => {
          const res = await toggleBookingCheckIn({
            workspaceId,
            bookingId: booking._id,
          });
          if (inspectBooking && inspectBooking._id === booking._id) {
            setInspectBooking({
              ...inspectBooking,
              checkedIn: res.checkedIn,
            });
          }
          toast.success(
            res.checkedIn ? `${booking.customerName} checked in` : "Check-in removed",
          );
        }}
        onReschedule={async (bookingId, isoStartAt) => {
          try {
            await rescheduleBooking({
              workspaceId,
              bookingId,
              startAt: isoStartAt,
            });
            toast.success("Booking rescheduled");
            setInspectBooking(null);
          } catch (err) {
            toast.error(getErrorMessage(err, "Could not reschedule"));
          }
        }}
        onUpdateStatus={async (bookingId, status) => {
          try {
            await updateBookingStatus({
              workspaceId,
              bookingId,
              status,
            });
            if (status === "completed") {
              toast.success("Marked completed");
            } else if (status === "cancelled") {
              toast.info("Booking cancelled");
            } else {
              toast.success("Booking confirmed");
            }
            setInspectBooking(null);
          } catch (err) {
            toast.error(getErrorMessage(err, "Could not update status"));
          }
        }}
        onDeleteBooking={async (booking) => {
          await deleteBooking({
            workspaceId,
            bookingId: booking._id,
          });
          toast.success("Booking deleted");
          setInspectBooking(null);
        }}
        onEditSlot={(slot) => {
          setInspectSlot(null);
          setSlotsEditTarget(slot);
          setSlotsManagerOpen(true);
        }}
        onRegisterOrBookSlot={(slot, dateKey) => {
          setInspectSlot(null);
          openQuickSchedule({
            dateKey,
            time: slot.startTime,
            flow: slot.kind === "class_program" ? "program" : "appointment",
            calendarSlotId: slot._id,
          });
        }}
        onCreateRegistrationLink={(slot) => {
          setInspectSlot(null);
          openCreatePage("program", slot);
        }}
        onCopyBookingLink={copyBookingLink}
        onDeleteSlot={async (slot) => {
          await deleteCalendarSlot({
            workspaceId,
            slotId: slot._id,
          });
          toast.success("Slot removed from calendar");
          setInspectSlot(null);
        }}
      />

      {/* Slots & Programs Manager Modal */}
      <SlotsProgramsDialog
        workspaceId={workspaceId}
        open={slotsManagerOpen}
        onOpenChange={setSlotsManagerOpen}
        slots={calendarSlots}
        bookingPages={pages}
        initialEditSlot={slotsEditTarget}
        defaultDateKey={format(selectedDate, "yyyy-MM-dd")}
        onAskGia={onGreetGia}
      />

      {/* Confirm Delete Booking Link Dialog (from compact ⋯ menu) */}
      <ConfirmDeleteDialog
        open={Boolean(deleteLinkTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteLinkTarget(null);
        }}
        title={`Delete ${deleteLinkTarget?.pageType === "program" ? "program registration link" : "appointment link"}?`}
        description={
          deleteLinkTarget
            ? `Are you sure you want to delete "${deleteLinkTarget.name}"? Customers will no longer be able to book using /book/${deleteLinkTarget.slug}.`
            : "This action cannot be undone."
        }
        onConfirm={async () => {
          if (!deleteLinkTarget) return;
          await deleteBookingPage({
            workspaceId,
            pageId: deleteLinkTarget._id,
          });
          toast.success("Booking link deleted");
        }}
      />

      {/* Tailored Appointment & Program Registration Dialog */}
      <Dialog open={quickOpen} onOpenChange={setQuickOpen}>
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto bg-card">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              {bookingFlow === "program" ? (
                <>
                  <Users className="size-4 text-violet-500" />
                  <span>New Program Registration</span>
                </>
              ) : (
                <>
                  <User className="size-4 text-primary" />
                  <span>New Appointment</span>
                </>
              )}
            </DialogTitle>
            <DialogDescription className="text-xs">
              {bookingFlow === "program"
                ? "Enroll a customer into an upcoming Class, Workshop, or Retreat."
                : "Schedule a 1-on-1 appointment or reserve an open availability slot."}
            </DialogDescription>
            {allowFlowSwitch && classProgramsList.length > 0 && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => {
                    const nextFlow: BookingFlowKind =
                      bookingFlow === "appointment" ? "program" : "appointment";
                    setBookingFlow(nextFlow);
                    setQuickLinkedSlotId(
                      nextFlow === "program" && classProgramsList.length === 1
                        ? classProgramsList[0]!._id
                        : undefined,
                    );
                  }}
                  className="cursor-pointer text-[11px] font-medium text-primary hover:underline"
                >
                  {bookingFlow === "appointment"
                    ? "Registering for a Class or Retreat instead? Switch to Program Registration"
                    : "Booking a 1-on-1 meeting instead? Switch to Appointment"}
                </button>
              </div>
            )}
          </DialogHeader>

          <form onSubmit={handleSaveQuick} className="space-y-3">
            {bookingFlow === "program" ? (
              <div className="space-y-2">
                <Label className="text-xs">Class / Program</Label>
                {classProgramsList.length === 0 ? (
                  <div className="rounded-lg border border-dashed p-3 text-center">
                    <p className="text-xs text-muted-foreground">
                      No active Classes or Programs set up yet.
                    </p>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setQuickOpen(false);
                        setSlotsEditTarget(null);
                        setSlotsManagerOpen(true);
                      }}
                      className="mt-2 h-7 cursor-pointer gap-1 text-xs"
                    >
                      <SlidersHorizontal className="size-3 text-primary" />
                      <span>Open Set Slots &amp; Programs</span>
                    </Button>
                  </div>
                ) : (
                  <Select
                    value={quickLinkedSlotId ? String(quickLinkedSlotId) : ""}
                    onValueChange={(val) => {
                      const matched = classProgramsList.find((s) => s._id === val);
                      if (matched) {
                        applySlotToAppointment(matched, programSessionDate);
                        if (matched.recurrence === "single" && matched.date) {
                          setProgramSessionDate(matched.date);
                        }
                      }
                    }}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder="Choose a Class / Program..." />
                    </SelectTrigger>
                    <SelectContent className="bg-card">
                      {classProgramsList.map((prog) => {
                        const booked = countBookingsForSlot(prog);
                        const cap = prog.capacity ?? 10;
                        return (
                          <SelectItem key={prog._id} value={prog._id} className="text-xs">
                            {prog.title} ({booked}/{cap} seats)
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                )}

                {(() => {
                  const chosen = classProgramsList.find((s) => s._id === quickLinkedSlotId);
                  if (!chosen) return null;
                  const evalDate =
                    chosen.recurrence === "weekly" ? programSessionDate : chosen.date;
                  const booked = countBookingsForSlot(chosen, evalDate);
                  const cap = chosen.capacity ?? 10;
                  const spotsLeft = Math.max(0, cap - booked);
                  const scheduleLabel =
                    chosen.recurrence === "weekly"
                      ? `Weekly (${(chosen.daysOfWeek ?? [])
                          .map((d) => WEEKDAYS.find((w) => w.day === d)?.label ?? "")
                          .filter(Boolean)
                          .join(", ")})`
                      : chosen.endDate && chosen.date && chosen.endDate > chosen.date
                        ? `${chosen.date} -> ${chosen.endDate}`
                        : chosen.date ?? "";
                  return (
                    <div className="space-y-2 rounded-lg border border-violet-500/35 bg-violet-500/8 p-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-foreground">{chosen.title}</span>
                        <Badge
                          variant={spotsLeft === 0 ? "destructive" : "secondary"}
                          className="h-5 text-[10px] tabular-nums"
                        >
                          {booked}/{cap} booked · {spotsLeft} left
                        </Badge>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                        {scheduleLabel && (
                          <span className="inline-flex items-center gap-1">
                            <CalendarIcon className="size-3 text-violet-500" />
                            {scheduleLabel}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1">
                          <Clock className="size-3" />
                          {chosen.allDay ? "All Day" : `${chosen.startTime}–${chosen.endTime}`}
                        </span>
                        {chosen.locationLabel && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="size-3" />
                            {chosen.locationLabel}
                          </span>
                        )}
                        {chosen.price !== undefined && (
                          <span className="font-medium text-foreground">
                            {formatDealMoney(chosen.price, chosen.currency)}
                          </span>
                        )}
                      </div>
                      {chosen.recurrence === "weekly" && (
                        <div className="space-y-1 pt-1">
                          <Label htmlFor="prog-sess-date" className="text-[11px]">
                            Session Date
                          </Label>
                          <Input
                            id="prog-sess-date"
                            type="date"
                            required
                            value={programSessionDate}
                            onChange={(e) => setProgramSessionDate(e.target.value)}
                            className="h-8 bg-background text-xs"
                          />
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            ) : (
              openSlotsList.length > 0 && (
                <div className="space-y-1">
                  <Label className="text-xs">Open Slot Window (optional)</Label>
                  <Select
                    value={
                      quickLinkedSlotId &&
                      openSlotsList.some((s) => s._id === quickLinkedSlotId)
                        ? String(quickLinkedSlotId)
                        : "ordinary"
                    }
                    onValueChange={(val) => {
                      if (val === "ordinary") {
                        setQuickLinkedSlotId(undefined);
                        return;
                      }
                      const matched = openSlotsList.find((s) => s._id === val);
                      if (matched) {
                        applySlotToAppointment(matched, manualStartDate);
                      }
                    }}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder="Custom Time / Any Availability" />
                    </SelectTrigger>
                    <SelectContent className="bg-card">
                      <SelectItem value="ordinary" className="text-xs">
                        Custom Time (1-on-1 Appointment)
                      </SelectItem>
                      {openSlotsList.map((slot) => (
                        <SelectItem key={slot._id} value={slot._id} className="text-xs">
                          {slot.title} (
                          {slot.allDay ? "All Day" : `${slot.startTime}–${slot.endTime}`})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )
            )}

            {/* Searchable CRM Contact Picker */}
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <Label className="text-xs">CRM Contact (optional)</Label>
                {selectedContactId && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedContactId(undefined);
                      setContactPickerQuery("");
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground"
                  >
                    <X className="size-3" />
                    Switch / New contact
                  </button>
                )}
              </div>
              {selectedContactId ? (
                <div className="flex items-center justify-between rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1.5 text-xs">
                  <span className="flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="size-3.5" />
                    Linked to CRM Contact: {custName}
                  </span>
                </div>
              ) : (
                <div ref={contactPickerRef} className="relative z-[60]">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={contactPickerQuery}
                    onFocus={() => setContactPickerOpen(true)}
                    onKeyDown={(e) => {
                      if (e.key === "Escape" && contactPickerOpen) {
                        e.stopPropagation();
                        setContactPickerOpen(false);
                      }
                    }}
                    onChange={(e) => {
                      setContactPickerQuery(e.target.value);
                      setContactPickerOpen(true);
                    }}
                    placeholder="Search existing CRM contacts by name, phone, or company..."
                    className="h-8 pr-8 pl-8 text-xs"
                  />
                  {contactPickerOpen && (
                    <button
                      type="button"
                      aria-label="Close CRM contacts list"
                      onClick={() => setContactPickerOpen(false)}
                      className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer rounded p-0.5 text-muted-foreground hover:text-foreground"
                    >
                      <X className="size-3.5" />
                    </button>
                  )}
                  {contactPickerOpen && (
                    <div className="absolute z-[70] mt-1 max-h-44 w-full overflow-y-auto rounded-lg border border-border bg-card p-1 shadow-xl [transform:translateZ(0)]">
                      {filteredCrmContacts.length === 0 ? (
                        <p className="px-2.5 py-2 text-[11px] text-muted-foreground">
                          No matching contacts. Type details below to create one.
                        </p>
                      ) : (
                        filteredCrmContacts.map((c) => (
                          <button
                            key={c._id}
                            type="button"
                            onClick={() => {
                              setSelectedContactId(c._id);
                              setCustName(c.name);
                              setCustPhone(c.phone ?? "");
                              setCustEmail(c.email ?? "");
                              setContactPickerOpen(false);
                            }}
                            className="flex w-full cursor-pointer items-center justify-between rounded-md px-2 py-1.5 text-left text-xs hover:bg-accent"
                          >
                            <span className="truncate font-medium">{c.name}</span>
                            <span className="shrink-0 text-[10px] text-muted-foreground">
                              {c.phone ? `+${c.phone}` : c.company ?? c.email ?? ""}
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-1">
              <Label htmlFor="mb-name">
                {bookingFlow === "program" ? "Participant Name" : "Customer Name"}
              </Label>
              <Input
                id="mb-name"
                required
                placeholder="e.g. Pak Anton"
                value={custName}
                onChange={(e) => setCustName(e.target.value)}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="mb-phone">WhatsApp / Phone</Label>
                <Input
                  id="mb-phone"
                  placeholder="0812..."
                  value={custPhone}
                  onChange={(e) => setCustPhone(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="mb-email">Email (optional)</Label>
                <Input
                  id="mb-email"
                  type="email"
                  value={custEmail}
                  onChange={(e) => setCustEmail(e.target.value)}
                />
              </div>
            </div>
            {bookingFlow === "appointment" && (
              <>
                <div className="flex items-center justify-between rounded-lg border bg-muted/20 px-3 py-2">
                  <div>
                    <p className="text-xs font-medium">All-Day / Multi-Day Range</p>
                    <p className="text-[10px] text-muted-foreground">
                      Turn on for retreats, rentals, or full-day events
                    </p>
                  </div>
                  <Switch
                    checked={manualAllDay}
                    aria-label="All-day appointment toggle"
                    onCheckedChange={setManualAllDay}
                    className="cursor-pointer"
                  />
                </div>

                {manualAllDay ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label htmlFor="mb-sdate">Start Date</Label>
                      <Input
                        id="mb-sdate"
                        type="date"
                        required
                        value={manualStartDate}
                        onChange={(e) => {
                          const next = e.target.value;
                          setManualStartDate(next);
                          if (!manualEndDate || manualEndDate < next) {
                            setManualEndDate(next);
                          }
                        }}
                      />
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <Label htmlFor="mb-edate">End Date</Label>
                        {manualStartDate &&
                          manualEndDate &&
                          manualEndDate > manualStartDate && (
                            <Badge variant="secondary" className="h-4 px-1.5 text-[10px]">
                              {Math.round(
                                (Date.parse(`${manualEndDate}T00:00:00Z`) -
                                  Date.parse(`${manualStartDate}T00:00:00Z`)) /
                                  86_400_000,
                              ) + 1}{" "}
                              days
                            </Badge>
                          )}
                      </div>
                      <Input
                        id="mb-edate"
                        type="date"
                        required
                        min={manualStartDate}
                        value={manualEndDate}
                        onChange={(e) => setManualEndDate(e.target.value)}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <Label htmlFor="mb-start">Start Date &amp; Time</Label>
                        <Input
                          id="mb-start"
                          type="datetime-local"
                          required
                          value={manualStartAt}
                          onChange={(e) => setManualStartAt(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label>Duration</Label>
                        <Select value={manualDuration} onValueChange={setManualDuration}>
                          <SelectTrigger className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent className="bg-card">
                            <SelectItem value="15">15 min</SelectItem>
                            <SelectItem value="30">30 min</SelectItem>
                            <SelectItem value="45">45 min</SelectItem>
                            <SelectItem value="60">60 min</SelectItem>
                            <SelectItem value="90">90 min</SelectItem>
                            <SelectItem value="custom">Multi-Day / Custom End</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    {manualDuration === "custom" && (
                      <div className="space-y-1">
                        <Label htmlFor="mb-end">End Date &amp; Time</Label>
                        <Input
                          id="mb-end"
                          type="datetime-local"
                          required
                          min={manualStartAt}
                          value={manualEndAt}
                          onChange={(e) => setManualEndAt(e.target.value)}
                        />
                      </div>
                    )}
                  </div>
                )}
                <div className="space-y-1">
                  <Label htmlFor="mb-loc">Location / Meeting Link</Label>
                  <Input
                    id="mb-loc"
                    value={manualLocation}
                    onChange={(e) => setManualLocation(e.target.value)}
                  />
                </div>
              </>
            )}
            <div className="space-y-1">
              <Label htmlFor="mb-notes">
                {bookingFlow === "program"
                  ? "Special Requests / Notes (optional)"
                  : "Notes (optional)"}
              </Label>
              <Textarea
                id="mb-notes"
                rows={2}
                value={manualNotes}
                onChange={(e) => setManualNotes(e.target.value)}
              />
            </div>
            {!selectedContactId && (
              <div className="flex items-center justify-between rounded-lg border bg-muted/20 px-3 py-2">
                <div>
                  <p className="text-xs font-medium">
                    Save to CRM Contacts &amp; Add Task
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    Creates a CRM contact &amp; follow-up task automatically
                  </p>
                </div>
                <Switch
                  checked={createCrmContact}
                  onCheckedChange={setCreateCrmContact}
                  className="cursor-pointer"
                />
              </div>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setQuickOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={(() => {
                  if (savingQuick || !custName.trim()) return true;
                  if (bookingFlow === "program") {
                    const prog = classProgramsList.find(
                      (s) => s._id === quickLinkedSlotId,
                    );
                    if (!prog) return true;
                    const cap = prog.capacity ?? 10;
                    const booked = countBookingsForSlot(
                      prog,
                      prog.recurrence === "weekly" ? programSessionDate : prog.date,
                    );
                    if (booked >= cap) return true;
                    if (prog.recurrence === "weekly" && !programSessionDate) return true;
                    return false;
                  }
                  return manualAllDay
                    ? !manualStartDate
                    : !manualStartAt || (manualDuration === "custom" && !manualEndAt);
                })()}
              >
                {savingQuick
                  ? "Saving..."
                  : bookingFlow === "program"
                    ? "Confirm Registration"
                    : "Confirm Appointment"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Create / Edit Appointment or Program Booking Link Dialog */}
      <Dialog open={pageDialogOpen} onOpenChange={setPageDialogOpen}>
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto bg-card">
          <DialogHeader>
            <DialogTitle>
              {pageType === "program"
                ? editingPage
                  ? "Edit Program Registration Link"
                  : "New Program Registration Link"
                : editingPage
                  ? "Edit Appointment Link"
                  : "New Appointment Link"}
            </DialogTitle>
            <DialogDescription>
              {pageType === "program"
                ? "Choose which Classes, Workshops, or Retreats customers can register for on this link."
                : "Set your available days, hours, and 1-on-1 meeting format for customers to book directly."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSavePage} className="space-y-4">
            {/* GIA Shortcut Strip */}
            {onGreetGia && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/25 bg-primary/[0.06] px-3 py-2">
                <p className="text-[11px] text-muted-foreground">
                  Want GIA to build this link for you?
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 shrink-0 cursor-pointer gap-1.5 bg-background text-xs"
                  onClick={() => {
                    setPageDialogOpen(false);
                    onGreetGia(
                      pageType === "program"
                        ? "creating a program registration link"
                        : "creating a new appointment booking link",
                    );
                  }}
                >
                  <Sparkles className="size-3 text-primary" />
                  Ask GIA
                </Button>
              </div>
            )}

            {/* Basics (3 essentials up front) */}
            <div className="space-y-1">
              <Label htmlFor="bp-name">
                {pageType === "program"
                  ? "Registration Link Name"
                  : "Appointment Link Name"}
              </Label>
              <Input
                id="bp-name"
                required
                placeholder={
                  pageType === "program"
                    ? "e.g. Executive Wellness Retreat"
                    : "e.g. Free 30-Min Consultation"
                }
                value={pageName}
                onChange={(e) => {
                  setPageName(e.target.value);
                  if (!editingPage && !pageSlug) {
                    setPageSlug(
                      e.target.value
                        .trim()
                        .toLowerCase()
                        .replace(/[^a-z0-9]+/g, "-")
                        .replace(/^-+|-+$/g, ""),
                    );
                  }
                }}
              />
            </div>

            {pageType === "program" ? (
              <div className="space-y-2 rounded-xl border bg-muted/20 p-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold">
                      Select Classes / Programs to Publish
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Only selected Programs (their dates, seats &amp; price) will show on
                      this link.
                    </p>
                  </div>
                  <Badge variant="secondary" className="h-5 text-[10px] tabular-nums">
                    {linkedSlotIds.length} selected
                  </Badge>
                </div>
                {(() => {
                  const availablePrograms = calendarSlots.filter(
                    (s) => s.kind === "class_program" && s.status === "active",
                  );
                  if (availablePrograms.length === 0) {
                    return (
                      <div className="rounded-lg border border-dashed p-3 text-center">
                        <p className="text-[11px] text-muted-foreground">
                          No active Classes or Programs found on your calendar yet.
                        </p>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setPageDialogOpen(false);
                            setSlotsEditTarget(null);
                            setSlotsManagerOpen(true);
                          }}
                          className="mt-2 h-7 cursor-pointer gap-1 text-[11px]"
                        >
                          <Plus className="size-3" />
                          <span>Create a Class / Program First</span>
                        </Button>
                      </div>
                    );
                  }
                  return (
                    <div className="max-h-44 space-y-1.5 overflow-y-auto pr-0.5">
                      {availablePrograms.map((prog) => {
                        const checked = linkedSlotIds.includes(prog._id);
                        const booked = countBookingsForSlot(prog);
                        const cap = prog.capacity ?? 10;
                        const scheduleText =
                          prog.recurrence === "weekly"
                            ? `Weekly (${(prog.daysOfWeek ?? [])
                                .map((d) => WEEKDAYS.find((w) => w.day === d)?.label ?? "")
                                .filter(Boolean)
                                .join(", ")})`
                            : prog.endDate && prog.date && prog.endDate > prog.date
                              ? `${prog.date} -> ${prog.endDate}`
                              : prog.date ?? "Scheduled";
                        return (
                          <button
                            key={prog._id}
                            type="button"
                            onClick={() =>
                              setLinkedSlotIds((prev) =>
                                prev.includes(prog._id)
                                  ? prev.filter((id) => id !== prog._id)
                                  : [...prev, prog._id],
                              )
                            }
                            className={cn(
                              "flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition",
                              checked
                                ? "border-primary bg-primary/10"
                                : "border-border bg-background hover:bg-muted/40",
                            )}
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              <div
                                className={cn(
                                  "flex size-4 shrink-0 items-center justify-center rounded border",
                                  checked
                                    ? "border-primary bg-primary text-primary-foreground"
                                    : "border-muted-foreground/40",
                                )}
                              >
                                {checked && <Check className="size-3" />}
                              </div>
                              <div className="min-w-0">
                                <p className="truncate font-medium">{prog.title}</p>
                                <p className="truncate text-[10px] text-muted-foreground">
                                  {scheduleText} ·{" "}
                                  {prog.allDay
                                    ? "All Day"
                                    : `${prog.startTime}–${prog.endTime}`}
                                  {prog.price !== undefined
                                    ? ` · ${formatDealMoney(prog.price, prog.currency)}`
                                    : ""}
                                </p>
                              </div>
                            </div>
                            <Badge
                              variant="outline"
                              className="h-5 shrink-0 text-[10px] tabular-nums"
                            >
                              {booked}/{cap} seats
                            </Badge>
                          </button>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            ) : (
              <>
                <div className="space-y-1.5">
                  <Label>Working Days</Label>
                  <div className="flex flex-wrap gap-1.5">
                    {WEEKDAYS.map((w) => {
                      const active = workingDays.includes(w.day);
                      return (
                        <button
                          key={w.day}
                          type="button"
                          onClick={() =>
                            setWorkingDays((prev) =>
                              prev.includes(w.day)
                                ? prev.filter((d) => d !== w.day)
                                : [...prev, w.day],
                            )
                          }
                          className={cn(
                            "cursor-pointer rounded-md border px-2.5 py-1 text-xs font-medium transition",
                            active
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border bg-muted/30 text-muted-foreground hover:text-foreground",
                          )}
                        >
                          {w.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1">
                    <Label htmlFor="bp-start">Start</Label>
                    <Input
                      id="bp-start"
                      type="time"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="bp-end">End</Label>
                    <Input
                      id="bp-end"
                      type="time"
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Duration</Label>
                    <Select value={durationMinutes} onValueChange={setDurationMinutes}>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="bg-card">
                        <SelectItem value="15">15 min</SelectItem>
                        <SelectItem value="30">30 min</SelectItem>
                        <SelectItem value="45">45 min</SelectItem>
                        <SelectItem value="60">60 min</SelectItem>
                        <SelectItem value="90">90 min</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </>
            )}

            <div className="space-y-1">
              <Label>Meeting Type</Label>
              <Select
                value={locationType}
                onValueChange={(v) =>
                  setLocationType(v as "in_person" | "google_meet" | "whatsapp_call")
                }
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-card">
                  <SelectItem value="google_meet">Google Meet / Online</SelectItem>
                  <SelectItem value="in_person">In-Person / Site Visit</SelectItem>
                  <SelectItem value="whatsapp_call">WhatsApp Call</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Progressive Disclosure: More options */}
            <div className="border-t border-border/60 pt-2">
              <button
                type="button"
                aria-expanded={linkMoreOptionsOpen}
                onClick={() => setLinkMoreOptionsOpen((v) => !v)}
                className="flex cursor-pointer items-center gap-1.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                {linkMoreOptionsOpen ? (
                  <ChevronDown className="size-3.5" />
                ) : (
                  <ChevronRight className="size-3.5" />
                )}
                <span>More options</span>
                <span className="text-[10px] text-muted-foreground/75">
                  (URL, buffer, WhatsApp, color, Google sync)
                </span>
              </button>

              {linkMoreOptionsOpen && (
                <div className="mt-3 space-y-3 rounded-xl border border-border/60 bg-muted/15 p-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label htmlFor="bp-slug">Booking URL (/book/...)</Label>
                      <Input
                        id="bp-slug"
                        placeholder={
                          pageType === "program" ? "retreat-puncan" : "free-consultation"
                        }
                        value={pageSlug}
                        onChange={(e) => setPageSlug(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="bp-title">Public Headline (optional)</Label>
                      <Input
                        id="bp-title"
                        placeholder={
                          pageType === "program"
                            ? "Reserve Your Spot"
                            : "Book a 30-Min Consultation"
                        }
                        value={pageTitle}
                        onChange={(e) => setPageTitle(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="bp-desc">Description (optional)</Label>
                    <Textarea
                      id="bp-desc"
                      rows={2}
                      placeholder={
                        pageType === "program"
                          ? "Share what is included, agenda, or preparation details..."
                          : "What will you cover during this session?"
                      }
                      value={pageDesc}
                      onChange={(e) => setPageDesc(e.target.value)}
                    />
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    {pageType === "appointment" && (
                      <div className="space-y-1">
                        <Label>Buffer Between Meetings</Label>
                        <Select value={bufferMinutes} onValueChange={setBufferMinutes}>
                          <SelectTrigger className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent className="bg-card">
                            <SelectItem value="0">0 min</SelectItem>
                            <SelectItem value="10">10 min</SelectItem>
                            <SelectItem value="15">15 min</SelectItem>
                            <SelectItem value="30">30 min</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    )}
                    <div className="space-y-1">
                      <Label htmlFor="bp-loc">Location / Address Note</Label>
                      <Input
                        id="bp-loc"
                        placeholder="e.g. Kemang Studio"
                        value={locationLabel}
                        onChange={(e) => setLocationLabel(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label htmlFor="bp-wa">WhatsApp # (optional)</Label>
                      <Input
                        id="bp-wa"
                        placeholder="62812..."
                        value={whatsappNumber}
                        onChange={(e) => setWhatsappNumber(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Accent Color</Label>
                      <div className="flex items-center gap-2 pt-1.5">
                        {ACCENT_PRESETS.map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setAccentColor(c)}
                            style={{ backgroundColor: c }}
                            className={cn(
                              "size-6 cursor-pointer rounded-full border-2 transition",
                              accentColor === c
                                ? "scale-110 border-foreground"
                                : "border-transparent",
                            )}
                            aria-label={`Accent ${c}`}
                          />
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 rounded-lg border bg-background px-3 py-2">
                    <div className="space-y-0.5">
                      <p className="text-xs font-medium">Two-Way Google Calendar Sync</p>
                      <p className="text-[11px] text-muted-foreground">
                        {googleConnected
                          ? "Blocks busy Google Calendar times and auto-creates events."
                          : "Connect Google in Settings → Integrations to activate sync."}
                      </p>
                    </div>
                    <Switch
                      checked={syncGoogleCalendar}
                      onCheckedChange={setSyncGoogleCalendar}
                      className="cursor-pointer"
                    />
                  </div>
                </div>
              )}
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setPageDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={savingPage || !pageName.trim()}
              >
                {savingPage
                  ? "Saving..."
                  : editingPage
                    ? "Save Changes"
                    : pageType === "program"
                      ? "Create Registration Link"
                      : "Create Appointment Link"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
