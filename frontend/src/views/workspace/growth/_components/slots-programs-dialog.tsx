import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import {
  Ban,
  CalendarDays,
  Clock,
  Pencil,
  Plus,
  Repeat,
  Sparkles,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Doc, Id } from "@/convex/_generated/dataModel.d.ts";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import { Switch } from "@/components/ui/switch.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";
import { SLOT_COLOR_STYLES, getSlotColorStyle } from "./booking-calendar-grid.tsx";

const WEEKDAYS = [
  { day: 1, label: "Mon" },
  { day: 2, label: "Tue" },
  { day: 3, label: "Wed" },
  { day: 4, label: "Thu" },
  { day: 5, label: "Fri" },
  { day: 6, label: "Sat" },
  { day: 0, label: "Sun" },
];

type SlotKind = "open_slot" | "class_program" | "blocked";
type SlotRecurrence = "single" | "weekly";

export default function SlotsProgramsDialog({
  workspaceId,
  open,
  onOpenChange,
  slots,
  bookingPages,
  initialEditSlot,
  defaultDateKey,
  defaultKind,
  defaultStartTime,
  onAskGia,
}: {
  workspaceId: Id<"workspaces">;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  slots: Doc<"crmCalendarSlots">[];
  bookingPages: Doc<"crmBookingPages">[];
  initialEditSlot?: Doc<"crmCalendarSlots"> | null;
  defaultDateKey?: string;
  defaultKind?: SlotKind;
  defaultStartTime?: string;
  onAskGia?: (focusedLabel: string) => void;
}) {
  const saveCalendarSlot = useMutation(api.crm_bookings.saveCalendarSlot);
  const deleteCalendarSlot = useMutation(api.crm_bookings.deleteCalendarSlot);
  const catalogItems = useQuery(
    api.crm.listCatalogItems,
    open ? { workspaceId } : "skip",
  );
  const pipelines = useQuery(
    api.crm.listPipelines,
    open ? { workspaceId } : "skip",
  );
  const defaultStages = useMemo(() => {
    const p = pipelines?.find((x) => x.isDefault) ?? pipelines?.[0];
    return p ? p.stages.slice().sort((a, b) => a.order - b.order) : [];
  }, [pipelines]);

  const [listFilter, setListFilter] = useState<"all" | SlotKind>("all");
  const [editingSlot, setEditingSlot] = useState<Doc<"crmCalendarSlots"> | null>(null);
  const [formOpen, setFormOpen] = useState(false);

  const [kind, setKind] = useState<SlotKind>("open_slot");
  const [title, setTitle] = useState("");
  const [recurrence, setRecurrence] = useState<SlotRecurrence>("weekly");
  const [dateStr, setDateStr] = useState(defaultDateKey ?? "");
  const [endDateStr, setEndDateStr] = useState(defaultDateKey ?? "");
  const [allDay, setAllDay] = useState(false);
  const [daysOfWeek, setDaysOfWeek] = useState<number[]>([1, 2, 3, 4, 5]);
  const [untilDate, setUntilDate] = useState("");
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("12:00");
  const [capacity, setCapacity] = useState("10");
  const [bookingPageId, setBookingPageId] = useState<string>("none");
  const [catalogItemId, setCatalogItemId] = useState<string>("none");
  const [priceDraft, setPriceDraft] = useState("");
  const [autoTag, setAutoTag] = useState("");
  const [moveToStageId, setMoveToStageId] = useState<string>("none");
  const [hostName, setHostName] = useState("");
  const [locationLabel, setLocationLabel] = useState("");
  const [color, setColor] = useState("emerald");
  const [saving, setSaving] = useState(false);

  const loadSlotForEdit = (slot: Doc<"crmCalendarSlots">) => {
    setEditingSlot(slot);
    setKind(slot.kind);
    setTitle(slot.title);
    setRecurrence(slot.recurrence);
    const baseDate = slot.date ?? defaultDateKey ?? new Date().toISOString().slice(0, 10);
    setDateStr(baseDate);
    setEndDateStr(slot.endDate && slot.endDate >= baseDate ? slot.endDate : baseDate);
    setAllDay(Boolean(slot.allDay));
    setDaysOfWeek(
      slot.daysOfWeek && slot.daysOfWeek.length > 0
        ? slot.daysOfWeek
        : [1, 2, 3, 4, 5],
    );
    setUntilDate(slot.untilDate ?? "");
    setStartTime(slot.startTime);
    setEndTime(slot.endTime);
    setCapacity(String(slot.capacity ?? 10));
    setBookingPageId(slot.bookingPageId ? String(slot.bookingPageId) : "none");
    setCatalogItemId(slot.catalogItemId ? String(slot.catalogItemId) : "none");
    setPriceDraft(slot.price !== undefined ? String(slot.price) : "");
    setAutoTag(slot.autoTag ?? "");
    setMoveToStageId(slot.moveToStageId ?? "none");
    setHostName(slot.hostName ?? "");
    setLocationLabel(slot.locationLabel ?? "");
    setColor(slot.color ?? (slot.kind === "class_program" ? "violet" : slot.kind === "blocked" ? "rose" : "emerald"));
    setFormOpen(true);
  };

  const resetForCreate = (presetKind?: SlotKind) => {
    const chosenKind = presetKind ?? defaultKind ?? "open_slot";
    setEditingSlot(null);
    setKind(chosenKind);
    setTitle("");
    setRecurrence(defaultDateKey ? "single" : "weekly");
    const baseDate = defaultDateKey ?? new Date().toISOString().slice(0, 10);
    setDateStr(baseDate);
    setEndDateStr(baseDate);
    setAllDay(false);
    setDaysOfWeek([1, 2, 3, 4, 5]);
    setUntilDate("");
    setStartTime(defaultStartTime ?? "09:00");
    setEndTime(
      defaultStartTime
        ? `${String(Math.min(23, (Number(defaultStartTime.split(":")[0]) || 9) + 1)).padStart(2, "0")}:00`
        : chosenKind === "class_program"
          ? "10:00"
          : "17:00",
    );
    setCapacity("10");
    setBookingPageId("none");
    setCatalogItemId("none");
    setPriceDraft("");
    setAutoTag("");
    setMoveToStageId("none");
    setHostName("");
    setLocationLabel("");
    setColor(
      chosenKind === "class_program"
        ? "violet"
        : chosenKind === "blocked"
          ? "rose"
          : "emerald",
    );
    setFormOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    if (initialEditSlot) {
      loadSlotForEdit(initialEditSlot);
    } else if (slots.length === 0) {
      resetForCreate();
    } else {
      setFormOpen(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialEditSlot?._id]);

  const filteredSlots = useMemo(
    () =>
      listFilter === "all"
        ? slots
        : slots.filter((s) => s.kind === listFilter),
    [slots, listFilter],
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      await saveCalendarSlot({
        workspaceId,
        slotId: editingSlot?._id,
        kind,
        title:
          title.trim() ||
          (kind === "class_program"
            ? "Class / Program"
            : kind === "blocked"
              ? "Blocked Time"
              : "Open Booking Slot"),
        recurrence,
        date: recurrence === "single" ? dateStr : undefined,
        endDate:
          recurrence === "single" && endDateStr && endDateStr > dateStr
            ? endDateStr
            : undefined,
        allDay,
        daysOfWeek: recurrence === "weekly" ? daysOfWeek : undefined,
        untilDate: recurrence === "weekly" && untilDate ? untilDate : undefined,
        startTime: allDay ? "00:00" : startTime,
        endTime: allDay ? "23:59" : endTime,
        capacity: kind === "class_program" ? Number(capacity) || 10 : undefined,
        bookingPageId:
          bookingPageId !== "none"
            ? (bookingPageId as Id<"crmBookingPages">)
            : undefined,
        catalogItemId:
          kind !== "blocked" && catalogItemId !== "none"
            ? (catalogItemId as Id<"crmCatalogItems">)
            : undefined,
        price:
          kind !== "blocked" && priceDraft.trim() && Number.isFinite(Number(priceDraft))
            ? Number(priceDraft)
            : undefined,
        autoTag: kind !== "blocked" && autoTag.trim() ? autoTag.trim() : undefined,
        moveToStageId:
          kind !== "blocked" && moveToStageId !== "none" ? moveToStageId : undefined,
        hostName: hostName.trim() || undefined,
        locationLabel: locationLabel.trim() || undefined,
        color,
      });
      toast.success(editingSlot ? "Slot / program updated" : "Slot / program saved to calendar");
      setEditingSlot(null);
      setFormOpen(false);
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not save slot/program"));
    } finally {
      setSaving(false);
    }
  };

  const formatRecurrenceLabel = (s: Doc<"crmCalendarSlots">) => {
    if (s.recurrence === "single") {
      if (!s.date) return "Single date";
      if (s.endDate && s.endDate > s.date) {
        const diffDays =
          Math.round(
            (Date.parse(`${s.endDate}T00:00:00Z`) - Date.parse(`${s.date}T00:00:00Z`)) /
              86_400_000,
          ) + 1;
        return `${s.date} → ${s.endDate} (${diffDays}d)`;
      }
      return s.date;
    }
    const dayMap = new Map(WEEKDAYS.map((w) => [w.day, w.label]));
    const labels = (s.daysOfWeek ?? []).map((d) => dayMap.get(d) ?? String(d));
    return labels.length === 7
      ? "Every day"
      : labels.length > 0
        ? `Every ${labels.join(", ")}`
        : "Weekly";
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto bg-card">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <Clock className="size-4 text-primary" />
            <span>Open Slots, Classes &amp; Blocked Time</span>
          </DialogTitle>
          <DialogDescription className="text-xs">
            Mark open booking windows, recurring classes or group programs, and blocked
            hours directly on your Booking Calendar.
          </DialogDescription>
        </DialogHeader>

        {!formOpen && onAskGia && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/25 bg-primary/[0.06] px-3 py-2">
            <p className="text-[11px] text-muted-foreground">
              Prefer not to fill forms? Tell GIA (e.g. &ldquo;Block Dec 24–26&rdquo; or &ldquo;Add Sat 10:00 yoga class&rdquo;).
            </p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 shrink-0 cursor-pointer gap-1.5 bg-background text-xs"
              onClick={() => {
                onOpenChange(false);
                onAskGia("Booking Calendar schedule rules");
              }}
            >
              <Sparkles className="size-3 text-primary" />
              Ask GIA
            </Button>
          </div>
        )}

        {formOpen ? (
          <form onSubmit={handleSave} className="space-y-4 rounded-xl border bg-muted/20 p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {editingSlot ? `Edit "${editingSlot.title}"` : "New Slot or Program"}
              </p>
              {slots.length > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setEditingSlot(null);
                    setFormOpen(false);
                  }}
                  className="h-7 cursor-pointer text-xs"
                >
                  Back to list
                </Button>
              )}
            </div>

            {/* Kind Picker */}
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  {
                    value: "open_slot",
                    label: "Open Slot",
                    sub: "1-on-1 availability",
                    icon: Clock,
                    defaultColor: "emerald",
                  },
                  {
                    value: "class_program",
                    label: "Class / Program",
                    sub: "Multi-seat group",
                    icon: Users,
                    defaultColor: "violet",
                  },
                  {
                    value: "blocked",
                    label: "Block Time",
                    sub: "Breaks / Unavailable",
                    icon: Ban,
                    defaultColor: "rose",
                  },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const active = kind === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      setKind(opt.value);
                      if (!editingSlot) setColor(opt.defaultColor);
                    }}
                    className={cn(
                      "flex cursor-pointer flex-col items-start gap-0.5 rounded-xl border p-2.5 text-left transition",
                      active
                        ? "border-primary bg-primary/10 text-foreground"
                        : "bg-background text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <span className="flex items-center gap-1.5 text-xs font-semibold">
                      <Icon className="size-3.5 text-primary" />
                      {opt.label}
                    </span>
                    <span className="text-[10px] opacity-80">{opt.sub}</span>
                  </button>
                );
              })}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="slot-title" className="text-xs">
                  Name / Label
                </Label>
                <Input
                  id="slot-title"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={
                    kind === "class_program"
                      ? "e.g. Pilates Beginner / Workshop"
                      : kind === "blocked"
                        ? "e.g. Lunch Break / Team Sync"
                        : "e.g. Morning Discovery Calls"
                  }
                  className="h-8 bg-background text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Repeat Schedule</Label>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setRecurrence("weekly")}
                    className={cn(
                      "flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-md border text-xs font-medium",
                      recurrence === "weekly"
                        ? "border-primary bg-primary text-primary-foreground"
                        : "bg-background text-muted-foreground",
                    )}
                  >
                    <Repeat className="size-3" />
                    Weekly
                  </button>
                  <button
                    type="button"
                    onClick={() => setRecurrence("single")}
                    className={cn(
                      "flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-md border text-xs font-medium",
                      recurrence === "single"
                        ? "border-primary bg-primary text-primary-foreground"
                        : "bg-background text-muted-foreground",
                    )}
                  >
                    <CalendarDays className="size-3" />
                    Date / Range
                  </button>
                </div>
              </div>
            </div>

            {recurrence === "weekly" ? (
              <div className="grid gap-3 sm:grid-cols-[1fr_150px]">
                <div className="space-y-1">
                  <Label className="text-xs">Days of Week</Label>
                  <div className="flex flex-wrap gap-1">
                    {WEEKDAYS.map((w) => {
                      const active = daysOfWeek.includes(w.day);
                      return (
                        <button
                          key={w.day}
                          type="button"
                          onClick={() =>
                            setDaysOfWeek((prev) =>
                              prev.includes(w.day)
                                ? prev.filter((d) => d !== w.day)
                                : [...prev, w.day],
                            )
                          }
                          className={cn(
                            "cursor-pointer rounded-md border px-2 py-1 text-[11px] font-medium transition",
                            active
                              ? "border-primary bg-primary text-primary-foreground"
                              : "bg-background text-muted-foreground hover:text-foreground",
                          )}
                        >
                          {w.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="slot-until" className="text-xs">
                    End Date (optional)
                  </Label>
                  <Input
                    id="slot-until"
                    type="date"
                    value={untilDate}
                    onChange={(e) => setUntilDate(e.target.value)}
                    className="h-8 bg-background text-xs"
                  />
                </div>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="slot-date" className="text-xs">
                    Start Date
                  </Label>
                  <Input
                    id="slot-date"
                    type="date"
                    required
                    value={dateStr}
                    onChange={(e) => {
                      const next = e.target.value;
                      setDateStr(next);
                      if (!endDateStr || endDateStr < next) {
                        setEndDateStr(next);
                      }
                    }}
                    className="h-8 bg-background text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="slot-end-date" className="text-xs">
                      End Date
                    </Label>
                    {dateStr && endDateStr && endDateStr > dateStr && (
                      <Badge variant="secondary" className="h-4 px-1.5 text-[10px]">
                        {Math.round(
                          (Date.parse(`${endDateStr}T00:00:00Z`) -
                            Date.parse(`${dateStr}T00:00:00Z`)) /
                            86_400_000,
                        ) + 1}{" "}
                        days
                      </Badge>
                    )}
                  </div>
                  <Input
                    id="slot-end-date"
                    type="date"
                    required
                    min={dateStr}
                    value={endDateStr}
                    onChange={(e) => setEndDateStr(e.target.value)}
                    className="h-8 bg-background text-xs"
                  />
                </div>
              </div>
            )}

            <div className="flex items-center justify-between rounded-lg border bg-background/70 px-3 py-2">
              <div>
                <p className="text-xs font-medium">All-Day Event</p>
                <p className="text-[10px] text-muted-foreground">
                  {allDay
                    ? "Covers full day(s) without specific hours"
                    : "Applies specific Start & End hours on each day"}
                </p>
              </div>
              <Switch
                checked={allDay}
                aria-label="All-day slot toggle"
                onCheckedChange={setAllDay}
                className="cursor-pointer"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              {!allDay && (
                <>
                  <div className="space-y-1">
                    <Label htmlFor="slot-start" className="text-xs">
                      Start Time
                    </Label>
                    <Input
                      id="slot-start"
                      type="time"
                      required
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      className="h-8 bg-background text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="slot-end" className="text-xs">
                      End Time
                    </Label>
                    <Input
                      id="slot-end"
                      type="time"
                      required
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      className="h-8 bg-background text-xs"
                    />
                  </div>
                </>
              )}
              {kind === "class_program" ? (
                <div className="space-y-1">
                  <Label htmlFor="slot-cap" className="text-xs">
                    Seat Capacity
                  </Label>
                  <Input
                    id="slot-cap"
                    type="number"
                    min={1}
                    max={500}
                    value={capacity}
                    onChange={(e) => setCapacity(e.target.value)}
                    className="h-8 bg-background text-xs"
                  />
                </div>
              ) : (
                <div className="space-y-1">
                  <Label className="text-xs">Color</Label>
                  <div className="flex h-8 items-center gap-1.5">
                    {Object.entries(SLOT_COLOR_STYLES).map(([key, meta]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setColor(key)}
                        aria-label={`Color ${meta.label}`}
                        className={cn(
                          "flex size-5 cursor-pointer items-center justify-center rounded-full border",
                          color === key
                            ? "border-foreground ring-2 ring-primary/40"
                            : "border-transparent",
                        )}
                      >
                        <span className={cn("size-3.5 rounded-full", meta.dot)} />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {kind !== "blocked" && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label className="text-xs">Link to Booking Page (optional)</Label>
                  <Select value={bookingPageId} onValueChange={setBookingPageId}>
                    <SelectTrigger className="h-8 bg-background text-xs">
                      <SelectValue placeholder="None (Internal calendar only)" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none" className="text-xs">
                        Internal calendar only
                      </SelectItem>
                      {bookingPages.map((p) => (
                        <SelectItem key={p._id} value={p._id} className="text-xs">
                          {p.pageType === "program" ? "[Program] " : "[1-on-1] "}
                          {p.name} (/book/{p.slug})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="slot-host" className="text-xs">
                    {kind === "class_program" ? "Instructor / Host (optional)" : "Room / Note (optional)"}
                  </Label>
                  <Input
                    id="slot-host"
                    value={hostName}
                    onChange={(e) => setHostName(e.target.value)}
                    placeholder={
                      kind === "class_program" ? "e.g. Coach Maya" : "e.g. Room B / Zoom"
                    }
                    className="h-8 bg-background text-xs"
                  />
                </div>
              </div>
            )}

            {kind !== "blocked" && (
              <div className="space-y-3 rounded-lg border bg-background/60 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  CRM &amp; Package Link (Optional)
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label className="text-xs">Package / Catalog Item</Label>
                    <Select
                      value={catalogItemId}
                      onValueChange={(val) => {
                        setCatalogItemId(val);
                        const match = catalogItems?.find((c) => c._id === val);
                        if (match) setPriceDraft(String(match.price));
                      }}
                    >
                      <SelectTrigger className="h-8 bg-background text-xs">
                        <SelectValue placeholder="None" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none" className="text-xs">
                          None (Free / Custom)
                        </SelectItem>
                        {(catalogItems ?? [])
                          .filter((c) => c.active)
                          .map((c) => (
                            <SelectItem key={c._id} value={c._id} className="text-xs">
                              {c.name} ({c.currency} {c.price.toLocaleString()})
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="slot-price" className="text-xs">
                      Price / Deal Value (optional)
                    </Label>
                    <Input
                      id="slot-price"
                      type="number"
                      min={0}
                      value={priceDraft}
                      onChange={(e) => setPriceDraft(e.target.value)}
                      placeholder="e.g. 1500"
                      className="h-8 bg-background text-xs tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="slot-autotag" className="text-xs">
                      Auto-Tag Contact when Booked
                    </Label>
                    <Input
                      id="slot-autotag"
                      value={autoTag}
                      onChange={(e) => setAutoTag(e.target.value)}
                      placeholder="e.g. Retreat Dec, Workshop"
                      className="h-8 bg-background text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Move Contact to Pipeline Stage</Label>
                    <Select value={moveToStageId} onValueChange={setMoveToStageId}>
                      <SelectTrigger className="h-8 bg-background text-xs">
                        <SelectValue placeholder="Keep current stage" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none" className="text-xs">
                          Keep current stage
                        </SelectItem>
                        {defaultStages.map((s) => (
                          <SelectItem key={s.id} value={s.id} className="text-xs">
                            {s.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>
            )}

            {kind === "class_program" && (
              <div className="flex items-center gap-2">
                <Label className="text-xs">Badge Color</Label>
                <div className="flex items-center gap-1.5">
                  {Object.entries(SLOT_COLOR_STYLES).map(([key, meta]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setColor(key)}
                      aria-label={`Color ${meta.label}`}
                      className={cn(
                        "flex size-5 cursor-pointer items-center justify-center rounded-full border",
                        color === key
                          ? "border-foreground ring-2 ring-primary/40"
                          : "border-transparent",
                      )}
                    >
                      <span className={cn("size-3.5 rounded-full", meta.dot)} />
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              {slots.length > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setEditingSlot(null);
                    setFormOpen(false);
                  }}
                  className="h-8 cursor-pointer text-xs"
                >
                  Cancel
                </Button>
              )}
              <Button
                type="submit"
                disabled={saving}
                className="h-8 cursor-pointer gap-1.5 text-xs"
              >
                <Plus className="size-3.5" />
                <span>{saving ? "Saving..." : editingSlot ? "Update Slot" : "Save to Calendar"}</span>
              </Button>
            </div>
          </form>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center rounded-lg border bg-muted/40 p-0.5 text-[11px]">
                {(
                  [
                    { key: "all", label: `All (${slots.length})` },
                    { key: "open_slot", label: "Open Slots" },
                    { key: "class_program", label: "Classes & Programs" },
                    { key: "blocked", label: "Blocked" },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setListFilter(t.key)}
                    className={cn(
                      "cursor-pointer rounded-md px-2.5 py-1 font-medium transition-colors",
                      listFilter === t.key
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <Button
                type="button"
                size="sm"
                onClick={() => resetForCreate()}
                className="h-8 cursor-pointer gap-1.5 text-xs"
              >
                <Plus className="size-3.5" />
                <span>Add Slot / Program</span>
              </Button>
            </div>

            {filteredSlots.length === 0 ? (
              <div className="rounded-xl border border-dashed py-10 text-center text-xs text-muted-foreground">
                No slots or programs configured yet. Click &ldquo;Add Slot / Program&rdquo;
                above to mark open windows, group classes, or breaks on the calendar.
              </div>
            ) : (
              <div className="max-h-80 space-y-2 overflow-y-auto pr-0.5">
                {filteredSlots.map((slot) => {
                  const style = getSlotColorStyle(slot.color, slot.kind);
                  return (
                    <div
                      key={slot._id}
                      className="flex items-center justify-between gap-3 rounded-xl border bg-background p-3 text-xs"
                    >
                      <div className="flex min-w-0 items-start gap-2.5">
                        <span
                          className={cn(
                            "mt-1 size-2.5 shrink-0 rounded-full",
                            style.dot,
                          )}
                        />
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-foreground">
                              {slot.title}
                            </span>
                            <Badge variant="outline" className="h-4 px-1.5 text-[10px]">
                              {slot.kind === "class_program"
                                ? `Class · ${slot.capacity ?? 10} seats`
                                : slot.kind === "blocked"
                                  ? "Blocked"
                                  : "Open Slot"}
                            </Badge>
                            {slot.status === "paused" && (
                              <Badge variant="secondary" className="h-4 px-1.5 text-[10px]">
                                Paused
                              </Badge>
                            )}
                          </div>
                          <p className="text-[11px] text-muted-foreground tabular-nums">
                            {formatRecurrenceLabel(slot)} ·{" "}
                            {slot.allDay ? "All Day" : `${slot.startTime}–${slot.endTime}`}
                            {slot.hostName ? ` · ${slot.hostName}` : ""}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <Switch
                          checked={slot.status === "active"}
                          aria-label={`Toggle ${slot.title}`}
                          onCheckedChange={async (checked) => {
                            await saveCalendarSlot({
                              workspaceId,
                              slotId: slot._id,
                              kind: slot.kind,
                              title: slot.title,
                              recurrence: slot.recurrence,
                              date: slot.date,
                              endDate: slot.endDate,
                              allDay: slot.allDay,
                              daysOfWeek: slot.daysOfWeek,
                              untilDate: slot.untilDate,
                              startTime: slot.startTime,
                              endTime: slot.endTime,
                              capacity: slot.capacity,
                              bookingPageId: slot.bookingPageId,
                              catalogItemId: slot.catalogItemId,
                              price: slot.price,
                              currency: slot.currency,
                              autoTag: slot.autoTag,
                              moveToStageId: slot.moveToStageId,
                              hostName: slot.hostName,
                              locationLabel: slot.locationLabel,
                              notes: slot.notes,
                              color: slot.color,
                              status: checked ? "active" : "paused",
                            });
                          }}
                          className="cursor-pointer"
                        />
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          aria-label={`Edit ${slot.title}`}
                          onClick={() => loadSlotForEdit(slot)}
                          className="size-7 cursor-pointer text-muted-foreground hover:text-foreground"
                        >
                          <Pencil className="size-3.5" />
                        </Button>
                        <ConfirmDeleteButton
                          itemType="slot or program"
                          itemName={slot.title}
                          size="icon"
                          className="size-7 cursor-pointer text-muted-foreground hover:text-destructive"
                          onConfirm={() =>
                            deleteCalendarSlot({
                              workspaceId,
                              slotId: slot._id,
                            })
                          }
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
