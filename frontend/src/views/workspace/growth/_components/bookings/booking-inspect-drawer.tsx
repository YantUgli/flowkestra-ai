import { useState } from "react";
import { format, isSameDay } from "date-fns";
import {
  ArrowUpRight,
  Calendar as CalendarIcon,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Link2,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  Plus,
  Repeat,
  Send,
  Tag,
  User,
  Users,
  XCircle,
} from "lucide-react";
import type { Doc, Id } from "@/convex/_generated/dataModel.d.ts";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet.tsx";
import { cn } from "@/lib/utils.ts";
import { getSlotColorStyle } from "../booking-calendar-grid.tsx";
import { formatDealMoney } from "../crm-shared-ui.tsx";

const WEEKDAY_NAMES: Record<number, string> = {
  0: "Sun",
  1: "Mon",
  2: "Tue",
  3: "Wed",
  4: "Thu",
  5: "Fri",
  6: "Sat",
};

export type InspectSlotPayload = {
  slot: Doc<"crmCalendarSlots">;
  dateKey: string;
  bookedCount: number;
};

type BookingInspectDrawerProps = {
  booking: Doc<"crmBookings"> | null;
  linkedSlot?: Doc<"crmCalendarSlots"> | null;
  slotInfo: InspectSlotPayload | null;
  slotAttendees: Doc<"crmBookings">[];
  linkedBookingPage?: Doc<"crmBookingPages"> | null;
  onClose: () => void;
  onOpenContact360?: (contactId: Id<"crmContacts">) => void;
  onOpenChat?: (contactId: Id<"crmContacts">) => void;
  onOpenChatWithDraft?: (
    contactId: Id<"crmContacts">,
    draftReply: string,
  ) => void;
  onSendWhatsAppConfirmation: (booking: Doc<"crmBookings">) => Promise<void>;
  onCopyConfirmation: (booking: Doc<"crmBookings">) => Promise<void>;
  onToggleCheckIn: (booking: Doc<"crmBookings">) => Promise<void>;
  onReschedule: (
    bookingId: Id<"crmBookings">,
    isoStartAt: string,
  ) => Promise<void>;
  onUpdateStatus: (
    bookingId: Id<"crmBookings">,
    status: Doc<"crmBookings">["status"],
  ) => Promise<void>;
  onDeleteBooking: (booking: Doc<"crmBookings">) => Promise<void>;
  onEditSlot: (slot: Doc<"crmCalendarSlots">) => void;
  onRegisterOrBookSlot: (slot: Doc<"crmCalendarSlots">, dateKey: string) => void;
  onCreateRegistrationLink: (slot: Doc<"crmCalendarSlots">) => void;
  onCopyBookingLink: (slug: string) => Promise<void>;
  onDeleteSlot: (slot: Doc<"crmCalendarSlots">) => Promise<void>;
};

function formatBookingWhen(booking: Doc<"crmBookings">): string {
  const start = new Date(booking.startAt);
  const end = new Date(booking.endAt);
  if (!isSameDay(start, end)) {
    return booking.allDay
      ? `${format(start, "EEE, MMM d, yyyy")} → ${format(end, "EEE, MMM d, yyyy")} · All Day`
      : `${format(start, "MMM d, HH:mm")} → ${format(end, "MMM d, yyyy HH:mm")}`;
  }
  return booking.allDay
    ? `${format(start, "EEEE, MMM d, yyyy")} · All Day`
    : `${format(start, "EEEE, MMM d, yyyy")} · ${format(start, "HH:mm")} – ${format(end, "HH:mm")}`;
}

function getBookingStatusBadgeClass(status: Doc<"crmBookings">["status"]) {
  if (status === "completed") {
    return "border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300";
  }
  if (status === "cancelled") {
    return "border-border bg-muted/60 text-muted-foreground";
  }
  return "border-primary/40 bg-primary/12 text-primary";
}

function BookingDrawerBody({
  booking,
  linkedSlot,
  onClose,
  onOpenContact360,
  onOpenChat,
  onOpenChatWithDraft,
  onSendWhatsAppConfirmation,
  onCopyConfirmation,
  onToggleCheckIn,
  onReschedule,
  onUpdateStatus,
  onDeleteBooking,
}: {
  booking: Doc<"crmBookings">;
  linkedSlot?: Doc<"crmCalendarSlots"> | null;
  onClose: () => void;
  onOpenContact360?: (contactId: Id<"crmContacts">) => void;
  onOpenChat?: (contactId: Id<"crmContacts">) => void;
  onOpenChatWithDraft?: (
    contactId: Id<"crmContacts">,
    draftReply: string,
  ) => void;
  onSendWhatsAppConfirmation: (booking: Doc<"crmBookings">) => Promise<void>;
  onCopyConfirmation: (booking: Doc<"crmBookings">) => Promise<void>;
  onToggleCheckIn: (booking: Doc<"crmBookings">) => Promise<void>;
  onReschedule: (
    bookingId: Id<"crmBookings">,
    isoStartAt: string,
  ) => Promise<void>;
  onUpdateStatus: (
    bookingId: Id<"crmBookings">,
    status: Doc<"crmBookings">["status"],
  ) => Promise<void>;
  onDeleteBooking: (booking: Doc<"crmBookings">) => Promise<void>;
}) {
  const [rescheduleInput, setRescheduleInput] = useState(() =>
    format(new Date(booking.startAt), "yyyy-MM-dd'T'HH:mm"),
  );
  const [rescheduling, setRescheduling] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);
  const [checkInBusy, setCheckInBusy] = useState(false);

  const isLinkedProgram =
    linkedSlot?.kind === "class_program" || Boolean(booking.checkedIn);
  const hasDraftAction = Boolean(booking.contactId && onOpenChatWithDraft);

  const handleSaveReschedule = async () => {
    if (!rescheduleInput || rescheduling) return;
    setRescheduling(true);
    try {
      await onReschedule(booking._id, new Date(rescheduleInput).toISOString());
    } finally {
      setRescheduling(false);
    }
  };

  const handleStatusChange = async (status: Doc<"crmBookings">["status"]) => {
    if (statusBusy) return;
    setStatusBusy(true);
    try {
      await onUpdateStatus(booking._id, status);
    } finally {
      setStatusBusy(false);
    }
  };

  const handleCheckInToggle = async () => {
    if (checkInBusy) return;
    setCheckInBusy(true);
    try {
      await onToggleCheckIn(booking);
    } finally {
      setCheckInBusy(false);
    }
  };

  return (
    <>
      <SheetHeader className="space-y-2 border-b border-border/70 px-5 py-4 pr-12 text-left">
        <div className="flex flex-wrap items-center gap-2">
          <SheetTitle className="min-w-0 truncate text-base font-semibold">
            {booking.customerName}
          </SheetTitle>
          <Badge
            variant="outline"
            className={cn(
              "h-5 shrink-0 px-2 text-[10px] font-medium capitalize",
              getBookingStatusBadgeClass(booking.status),
            )}
          >
            {booking.status === "confirmed"
              ? "Confirmed"
              : booking.status === "completed"
                ? "Completed"
                : "Cancelled"}
          </Badge>
          {booking.allDay && (
            <Badge variant="secondary" className="h-5 px-2 text-[10px]">
              All Day
            </Badge>
          )}
        </div>
        <SheetDescription className="flex items-center gap-1.5 text-xs">
          <CalendarIcon className="size-3.5 shrink-0 text-primary" />
          <span>{formatBookingWhen(booking)}</span>
        </SheetDescription>
      </SheetHeader>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4 text-xs">
        {/* Session & Contact Details */}
        <div className="space-y-2 rounded-xl border border-border/70 bg-muted/25 p-3.5">
          {booking.bookingPageName && (
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-foreground">
                {booking.bookingPageName}
              </span>
              {booking.dealAmount !== undefined && (
                <span className="font-semibold tabular-nums text-foreground">
                  {formatDealMoney(booking.dealAmount, booking.currency)}
                </span>
              )}
            </div>
          )}
          {booking.customerPhone && (
            <p className="flex items-center gap-2 text-muted-foreground">
              <Phone className="size-3.5 shrink-0" />
              <span>+{booking.customerPhone}</span>
            </p>
          )}
          {booking.customerEmail && (
            <p className="flex items-center gap-2 text-muted-foreground">
              <Mail className="size-3.5 shrink-0" />
              <span className="truncate">{booking.customerEmail}</span>
            </p>
          )}
          {booking.locationLabel && (
            <p className="flex items-center gap-2 text-muted-foreground">
              <MapPin className="size-3.5 shrink-0" />
              <span>{booking.locationLabel}</span>
            </p>
          )}
          {booking.notes && (
            <p className="border-t border-border/50 pt-2 leading-relaxed text-foreground/90">
              {booking.notes}
            </p>
          )}
          {!booking.bookingPageName &&
            !booking.customerPhone &&
            !booking.customerEmail &&
            !booking.locationLabel &&
            !booking.notes && (
              <p className="text-muted-foreground">
                No extra contact notes recorded yet.
              </p>
            )}
        </div>

        {/* Contact 360 & Chat Quick Actions */}
        <div className="flex flex-wrap gap-2">
          {booking.contactId && onOpenContact360 && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                onOpenContact360(booking.contactId!);
                onClose();
              }}
              className="h-8 cursor-pointer gap-1.5 text-xs"
            >
              <User className="size-3.5" />
              <span>Contact 360°</span>
            </Button>
          )}
          {booking.contactId && onOpenChat && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                onOpenChat(booking.contactId!);
                onClose();
              }}
              className="h-8 cursor-pointer gap-1.5 text-xs"
            >
              <MessageSquare className="size-3.5 text-primary" />
              <span>Chat</span>
            </Button>
          )}
          {hasDraftAction && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void onSendWhatsAppConfirmation(booking)}
              className="h-8 cursor-pointer gap-1.5 text-xs"
            >
              <Send className="size-3.5 text-emerald-500" />
              <span>Draft WA Confirm</span>
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => void onCopyConfirmation(booking)}
            className="h-8 cursor-pointer gap-1.5 text-xs"
          >
            <Copy className="size-3.5" />
            <span>Copy Confirm</span>
          </Button>
        </div>

        {/* Program Check-In Toggle (only if linked to a class/program or already checked in) */}
        {isLinkedProgram && booking.status === "confirmed" && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-muted/20 p-3.5">
            <div className="min-w-0">
              <p className="text-xs font-medium text-foreground">
                Program Check-In
              </p>
              <p className="truncate text-[11px] text-muted-foreground">
                {linkedSlot?.title ?? booking.bookingPageName ?? "Class / Program"}
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              disabled={checkInBusy}
              variant={booking.checkedIn ? "secondary" : "outline"}
              onClick={() => void handleCheckInToggle()}
              className="h-8 shrink-0 cursor-pointer gap-1.5 text-xs"
            >
              <CheckCircle2
                className={cn(
                  "size-3.5",
                  booking.checkedIn
                    ? "text-emerald-500"
                    : "text-muted-foreground",
                )}
              />
              <span>{booking.checkedIn ? "Checked In" : "Check In"}</span>
            </Button>
          </div>
        )}

        {/* Quick Reschedule */}
        {booking.status === "confirmed" && (
          <div className="space-y-2 rounded-xl border border-border/70 p-3.5">
            <Label
              htmlFor="drawer-resched-input"
              className="text-xs font-medium text-foreground"
            >
              Reschedule Date &amp; Time
            </Label>
            <div className="flex items-center gap-2">
              <Input
                id="drawer-resched-input"
                type="datetime-local"
                value={rescheduleInput}
                onChange={(e) => setRescheduleInput(e.target.value)}
                className="h-8 bg-background text-xs"
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={rescheduling || !rescheduleInput}
                onClick={() => void handleSaveReschedule()}
                className="h-8 shrink-0 cursor-pointer px-3 text-xs"
              >
                {rescheduling ? "Saving..." : "Save"}
              </Button>
            </div>
          </div>
        )}

        {/* Status Actions */}
        <div className="space-y-2 rounded-xl border border-border/70 bg-muted/15 p-3.5">
          <p className="text-[11px] font-medium text-muted-foreground">
            Update Status
          </p>
          <div className="flex flex-wrap gap-2">
            {booking.status !== "completed" && (
              <Button
                type="button"
                size="sm"
                disabled={statusBusy}
                onClick={() => void handleStatusChange("completed")}
                className="h-8 cursor-pointer gap-1.5 text-xs"
              >
                <Check className="size-3.5" />
                <span>Mark Completed</span>
              </Button>
            )}
            {booking.status !== "confirmed" && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={statusBusy}
                onClick={() => void handleStatusChange("confirmed")}
                className="h-8 cursor-pointer gap-1.5 text-xs"
              >
                <CheckCircle2 className="size-3.5 text-primary" />
                <span>Confirm</span>
              </Button>
            )}
            {booking.status !== "cancelled" && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={statusBusy}
                onClick={() => void handleStatusChange("cancelled")}
                className="h-8 cursor-pointer gap-1.5 text-xs text-amber-600 hover:text-amber-700 dark:text-amber-400"
              >
                <XCircle className="size-3.5" />
                <span>Cancel</span>
              </Button>
            )}
          </div>
        </div>
      </div>

      <div className="mt-auto flex items-center justify-between gap-2 border-t border-border/70 bg-card px-5 py-3">
        <ConfirmDeleteButton
          itemType="booking"
          itemName={booking.customerName}
          size="sm"
          onConfirm={() => onDeleteBooking(booking)}
        />
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={onClose}
          className="h-8 cursor-pointer text-xs"
        >
          Close
        </Button>
      </div>
    </>
  );
}

function SlotDrawerBody({
  slotInfo,
  slotAttendees,
  linkedBookingPage,
  onClose,
  onOpenContact360,
  onSendWhatsAppConfirmation,
  onToggleCheckIn,
  onEditSlot,
  onRegisterOrBookSlot,
  onCreateRegistrationLink,
  onCopyBookingLink,
  onDeleteSlot,
}: {
  slotInfo: InspectSlotPayload;
  slotAttendees: Doc<"crmBookings">[];
  linkedBookingPage?: Doc<"crmBookingPages"> | null;
  onClose: () => void;
  onOpenContact360?: (contactId: Id<"crmContacts">) => void;
  onSendWhatsAppConfirmation: (booking: Doc<"crmBookings">) => Promise<void>;
  onToggleCheckIn: (booking: Doc<"crmBookings">) => Promise<void>;
  onEditSlot: (slot: Doc<"crmCalendarSlots">) => void;
  onRegisterOrBookSlot: (slot: Doc<"crmCalendarSlots">, dateKey: string) => void;
  onCreateRegistrationLink: (slot: Doc<"crmCalendarSlots">) => void;
  onCopyBookingLink: (slug: string) => Promise<void>;
  onDeleteSlot: (slot: Doc<"crmCalendarSlots">) => Promise<void>;
}) {
  const { slot, dateKey } = slotInfo;
  const colorStyle = getSlotColorStyle(slot.color, slot.kind);
  const isClass = slot.kind === "class_program";
  const isBlocked = slot.kind === "blocked";
  const capacity = slot.capacity ?? 10;
  const booked = slotAttendees.length;
  const spotsLeft = Math.max(0, capacity - booked);
  const fillPercent = Math.min(100, Math.round((booked / Math.max(1, capacity)) * 100));

  const dateTileValue =
    slot.recurrence === "single" &&
    slot.date &&
    slot.endDate &&
    slot.endDate > slot.date
      ? `${slot.date} → ${slot.endDate}`
      : slot.recurrence === "single" && slot.date
        ? slot.date
        : dateKey;

  const recurrenceTileValue =
    slot.recurrence === "weekly"
      ? `Weekly (${(slot.daysOfWeek ?? [])
          .map((d) => WEEKDAY_NAMES[d] ?? "")
          .filter(Boolean)
          .join(", ") || "All"})`
      : slot.endDate && slot.date && slot.endDate > slot.date
        ? "Multi-Day Range"
        : "Single Date";

  const timeTileValue = slot.allDay
    ? "All Day"
    : `${slot.startTime} – ${slot.endTime}`;

  return (
    <>
      <SheetHeader className="space-y-2 border-b border-border/70 px-5 py-4 pr-12 text-left">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className={cn("size-2.5 shrink-0 rounded-full", colorStyle.dot)} />
            <SheetTitle className="min-w-0 truncate text-base font-semibold">
              {slot.title}
            </SheetTitle>
            <Badge
              variant="outline"
              className={cn(
                "h-5 shrink-0 px-2 text-[10px] font-medium",
                slot.status === "active"
                  ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : "border-border bg-muted text-muted-foreground",
              )}
            >
              {slot.status === "active" ? "Active" : "Paused"}
            </Badge>
          </div>
          <button
            type="button"
            onClick={() => onEditSlot(slot)}
            className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-full border border-primary/50 bg-primary/10 px-3 text-xs font-medium text-primary transition-colors hover:bg-primary/15"
          >
            <span>Edit</span>
            <ArrowUpRight className="size-3.5" />
          </button>
        </div>
        <SheetDescription className="text-xs">
          {isClass
            ? "Class / Program"
            : isBlocked
              ? "Blocked Time"
              : "Open Availability"}
          {slot.hostName ? ` · Host: ${slot.hostName}` : ""}
        </SheetDescription>
      </SheetHeader>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4 text-xs">
        {/* Date / Recurrence / Time Tiles */}
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl border border-border/70 bg-muted/25 p-2.5">
            <p className="flex items-center gap-1 text-[10px] font-medium text-muted-foreground">
              <CalendarIcon className="size-3" />
              Date
            </p>
            <p className="mt-1 truncate font-medium text-foreground tabular-nums">
              {dateTileValue}
            </p>
          </div>
          <div className="rounded-xl border border-border/70 bg-muted/25 p-2.5">
            <p className="flex items-center gap-1 text-[10px] font-medium text-muted-foreground">
              <Clock className="size-3" />
              Time
            </p>
            <p className="mt-1 truncate font-medium text-foreground tabular-nums">
              {timeTileValue}
            </p>
          </div>
          <div className="col-span-2 rounded-xl border border-border/70 bg-muted/25 p-2.5">
            <p className="flex items-center gap-1 text-[10px] font-medium text-muted-foreground">
              <Repeat className="size-3" />
              Schedule Rule
            </p>
            <p className="mt-1 font-medium text-foreground">
              {recurrenceTileValue}
              {slot.untilDate ? ` · until ${slot.untilDate}` : ""}
            </p>
          </div>
        </div>

        {/* Seat Capacity Bar (Classes / Programs) */}
        {isClass && (
          <div className="space-y-2 rounded-xl border border-border/70 bg-muted/20 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-medium text-foreground">
                <Users className="size-3.5 text-primary" />
                Seat Capacity
              </span>
              <span className="tabular-nums text-muted-foreground">
                <strong className="font-semibold text-foreground">{booked}</strong> / {capacity}{" "}
                booked ·{" "}
                <span
                  className={cn(
                    spotsLeft === 0
                      ? "font-medium text-destructive"
                      : "text-muted-foreground",
                  )}
                >
                  {spotsLeft === 0 ? "Full" : `${spotsLeft} left`}
                </span>
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-foreground/10">
              <div
                className={cn(
                  "h-full rounded-full transition-all",
                  spotsLeft === 0 ? "bg-destructive" : "bg-primary",
                )}
                style={{ width: `${fillPercent}%` }}
              />
            </div>
          </div>
        )}

        {/* Metadata Details */}
        {(slot.price !== undefined ||
          slot.hostName ||
          slot.locationLabel ||
          slot.autoTag ||
          slot.notes) && (
          <div className="space-y-2 rounded-xl border border-border/70 bg-muted/20 p-3.5">
            {slot.price !== undefined && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Price</span>
                <span className="font-semibold tabular-nums text-foreground">
                  {formatDealMoney(slot.price, slot.currency)}
                </span>
              </div>
            )}
            {slot.hostName && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Host</span>
                <span className="font-medium text-foreground">{slot.hostName}</span>
              </div>
            )}
            {slot.locationLabel && (
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1 text-muted-foreground">
                  <MapPin className="size-3" />
                  Location
                </span>
                <span className="truncate font-medium text-foreground">
                  {slot.locationLabel}
                </span>
              </div>
            )}
            {slot.autoTag && (
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1 text-muted-foreground">
                  <Tag className="size-3" />
                  Auto-tag
                </span>
                <Badge variant="secondary" className="h-5 px-2 text-[10px]">
                  {slot.autoTag}
                </Badge>
              </div>
            )}
            {slot.notes && (
              <p className="border-t border-border/50 pt-2 leading-relaxed text-foreground/90">
                {slot.notes}
              </p>
            )}
          </div>
        )}

        {/* Quick Actions */}
        {!isBlocked && (
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => onRegisterOrBookSlot(slot, dateKey)}
              className="h-8 cursor-pointer gap-1.5 text-xs"
            >
              <Plus className="size-3.5" />
              <span>{isClass ? "Register Attendee" : "Book Customer"}</span>
            </Button>
            {isClass && !slot.bookingPageId && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => onCreateRegistrationLink(slot)}
                className="h-8 cursor-pointer gap-1.5 text-xs"
              >
                <Link2 className="size-3.5 text-primary" />
                <span>Create Registration Link</span>
              </Button>
            )}
            {isClass && linkedBookingPage && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void onCopyBookingLink(linkedBookingPage.slug)}
                className="h-8 cursor-pointer gap-1.5 text-xs"
              >
                <Copy className="size-3.5" />
                <span>Copy /book/{linkedBookingPage.slug}</span>
              </Button>
            )}
          </div>
        )}

        {/* Attendee Check-In List */}
        {isClass && (
          <div className="space-y-2 rounded-xl border border-border/70 bg-muted/20 p-3.5">
            <div className="flex items-center justify-between">
              <p className="font-semibold text-foreground">
                Attendees ({booked} / {capacity})
              </p>
            </div>
            {slotAttendees.length === 0 ? (
              <p className="text-[11px] text-muted-foreground">
                No attendees registered yet.
              </p>
            ) : (
              <div className="max-h-60 space-y-1.5 overflow-y-auto pr-0.5">
                {slotAttendees.map((att) => (
                  <div
                    key={att._id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-background px-2.5 py-2"
                  >
                    <div className="min-w-0">
                      {att.contactId && onOpenContact360 ? (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenContact360(att.contactId!);
                          }}
                          className="cursor-pointer truncate text-left font-medium text-primary hover:underline"
                        >
                          {att.customerName}
                        </button>
                      ) : (
                        <span className="block truncate font-medium text-foreground">
                          {att.customerName}
                        </span>
                      )}
                      {att.customerPhone && (
                        <span className="block text-[10px] text-muted-foreground">
                          +{att.customerPhone}
                        </span>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        title="Send WhatsApp confirmation"
                        aria-label={`WhatsApp confirm ${att.customerName}`}
                        onClick={() => void onSendWhatsAppConfirmation(att)}
                        className="size-7 cursor-pointer text-emerald-600 hover:bg-emerald-500/10"
                      >
                        <Send className="size-3.5" />
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={att.checkedIn ? "secondary" : "outline"}
                        onClick={() => void onToggleCheckIn(att)}
                        className="h-7 cursor-pointer gap-1 px-2 text-[10px]"
                      >
                        <CheckCircle2
                          className={cn(
                            "size-3",
                            att.checkedIn
                              ? "text-emerald-500"
                              : "text-muted-foreground",
                          )}
                        />
                        <span>{att.checkedIn ? "Checked In" : "Check In"}</span>
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="mt-auto flex items-center justify-between gap-2 border-t border-border/70 bg-card px-5 py-3">
        <ConfirmDeleteButton
          itemType="slot or program"
          itemName={slot.title}
          size="sm"
          onConfirm={() => onDeleteSlot(slot)}
        />
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={onClose}
          className="h-8 cursor-pointer text-xs"
        >
          Close
        </Button>
      </div>
    </>
  );
}

export default function BookingInspectDrawer({
  booking,
  linkedSlot,
  slotInfo,
  slotAttendees,
  linkedBookingPage,
  onClose,
  onOpenContact360,
  onOpenChat,
  onOpenChatWithDraft,
  onSendWhatsAppConfirmation,
  onCopyConfirmation,
  onToggleCheckIn,
  onReschedule,
  onUpdateStatus,
  onDeleteBooking,
  onEditSlot,
  onRegisterOrBookSlot,
  onCreateRegistrationLink,
  onCopyBookingLink,
  onDeleteSlot,
}: BookingInspectDrawerProps) {
  const open = Boolean(booking || slotInfo);

  return (
    <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 border-l bg-card p-0 sm:max-w-[440px]"
      >
        {booking ? (
          <BookingDrawerBody
            key={`${booking._id}-${booking.startAt}-${booking.status}`}
            booking={booking}
            linkedSlot={linkedSlot}
            onClose={onClose}
            onOpenContact360={onOpenContact360}
            onOpenChat={onOpenChat}
            onOpenChatWithDraft={onOpenChatWithDraft}
            onSendWhatsAppConfirmation={onSendWhatsAppConfirmation}
            onCopyConfirmation={onCopyConfirmation}
            onToggleCheckIn={onToggleCheckIn}
            onReschedule={onReschedule}
            onUpdateStatus={onUpdateStatus}
            onDeleteBooking={onDeleteBooking}
          />
        ) : slotInfo ? (
          <SlotDrawerBody
            key={`${slotInfo.slot._id}-${slotInfo.dateKey}`}
            slotInfo={slotInfo}
            slotAttendees={slotAttendees}
            linkedBookingPage={linkedBookingPage}
            onClose={onClose}
            onOpenContact360={onOpenContact360}
            onSendWhatsAppConfirmation={onSendWhatsAppConfirmation}
            onToggleCheckIn={onToggleCheckIn}
            onEditSlot={onEditSlot}
            onRegisterOrBookSlot={onRegisterOrBookSlot}
            onCreateRegistrationLink={onCreateRegistrationLink}
            onCopyBookingLink={onCopyBookingLink}
            onDeleteSlot={onDeleteSlot}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
