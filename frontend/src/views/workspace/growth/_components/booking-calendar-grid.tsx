import { useEffect, useMemo, useRef } from "react";
import {
  addDays,
  format,
  isSameDay,
  isSameMonth,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { Clock, Plus, Users } from "lucide-react";
import type { Doc, Id } from "@/convex/_generated/dataModel.d.ts";
import { Badge } from "@/components/ui/badge.tsx";
import { cn } from "@/lib/utils.ts";

export type CalendarViewMode = "month" | "week" | "day";
export type CalendarLayerFilter = "all" | "appointments" | "slots";

export const SLOT_COLOR_STYLES: Record<
  string,
  {
    label: string;
    dot: string;
    card: string;
    softCard: string;
    borderLeft: string;
  }
> = {
  emerald: {
    label: "Green",
    dot: "bg-emerald-500",
    card: "border-emerald-500/40 bg-emerald-500/12 text-emerald-800 dark:text-emerald-200",
    softCard: "border-emerald-500/35 bg-emerald-500/[0.08] text-emerald-700 dark:text-emerald-300",
    borderLeft: "border-l-emerald-500",
  },
  sky: {
    label: "Sky",
    dot: "bg-sky-500",
    card: "border-sky-500/40 bg-sky-500/12 text-sky-800 dark:text-sky-200",
    softCard: "border-sky-500/35 bg-sky-500/[0.08] text-sky-700 dark:text-sky-300",
    borderLeft: "border-l-sky-500",
  },
  violet: {
    label: "Violet",
    dot: "bg-violet-500",
    card: "border-violet-500/40 bg-violet-500/12 text-violet-800 dark:text-violet-200",
    softCard: "border-violet-500/35 bg-violet-500/[0.08] text-violet-700 dark:text-violet-300",
    borderLeft: "border-l-violet-500",
  },
  amber: {
    label: "Amber",
    dot: "bg-amber-500",
    card: "border-amber-500/40 bg-amber-500/12 text-amber-800 dark:text-amber-200",
    softCard: "border-amber-500/35 bg-amber-500/[0.08] text-amber-700 dark:text-amber-300",
    borderLeft: "border-l-amber-500",
  },
  rose: {
    label: "Rose",
    dot: "bg-rose-500",
    card: "border-rose-500/40 bg-rose-500/12 text-rose-800 dark:text-rose-200",
    softCard: "border-rose-500/35 bg-rose-500/[0.08] text-rose-700 dark:text-rose-300",
    borderLeft: "border-l-rose-500",
  },
  slate: {
    label: "Slate",
    dot: "bg-slate-500",
    card: "border-slate-500/40 bg-slate-500/12 text-slate-800 dark:text-slate-200",
    softCard: "border-slate-500/35 bg-slate-500/[0.08] text-slate-700 dark:text-slate-300",
    borderLeft: "border-l-slate-500",
  },
};

export function getSlotColorStyle(color?: string, kind?: Doc<"crmCalendarSlots">["kind"]) {
  const fallback =
    kind === "class_program" ? "violet" : kind === "blocked" ? "rose" : "emerald";
  return SLOT_COLOR_STYLES[(color ?? fallback).toLowerCase()] ?? SLOT_COLOR_STYLES[fallback];
}

export function slotOccursOnDate(
  slot: Doc<"crmCalendarSlots">,
  dateKey: string,
  weekday: number,
): boolean {
  if (slot.status !== "active") return false;
  if (slot.recurrence === "single") {
    if (!slot.date) return false;
    const effectiveEnd =
      slot.endDate && slot.endDate >= slot.date ? slot.endDate : slot.date;
    return dateKey >= slot.date && dateKey <= effectiveEnd;
  }
  if (!(slot.daysOfWeek ?? []).includes(weekday)) return false;
  if (slot.untilDate && dateKey > slot.untilDate) return false;
  return true;
}

export function getBookingDateBounds(booking: Doc<"crmBookings">): {
  startKey: string;
  endKey: string;
  isMultiDay: boolean;
} {
  const startKey = format(new Date(booking.startAt), "yyyy-MM-dd");
  const endKey = format(new Date(booking.endAt), "yyyy-MM-dd");
  const normalizedEnd = endKey >= startKey ? endKey : startKey;
  return {
    startKey,
    endKey: normalizedEnd,
    isMultiDay: normalizedEnd > startKey,
  };
}

export function getSlotDateBounds(slot: Doc<"crmCalendarSlots">): {
  startKey: string;
  endKey: string;
  isMultiDay: boolean;
} | null {
  if (slot.recurrence !== "single" || !slot.date) return null;
  const endKey =
    slot.endDate && slot.endDate >= slot.date ? slot.endDate : slot.date;
  return {
    startKey: slot.date,
    endKey,
    isMultiDay: endKey > slot.date,
  };
}

type SpanBarItem =
  | {
      id: string;
      startKey: string;
      endKey: string;
      kind: "booking";
      booking: Doc<"crmBookings">;
    }
  | {
      id: string;
      startKey: string;
      endKey: string;
      kind: "slot";
      slot: Doc<"crmCalendarSlots">;
    };

type PlacedSpanBar = SpanBarItem & {
  startCol: number;
  spanCols: number;
  lane: number;
  continuesLeft: boolean;
  continuesRight: boolean;
};

function packSpanBarsForRow(
  rowDays: Array<{ dateKey: string }>,
  items: SpanBarItem[],
): { placed: PlacedSpanBar[]; laneCount: number } {
  if (rowDays.length === 0 || items.length === 0) {
    return { placed: [], laneCount: 0 };
  }
  const rowStart = rowDays[0]!.dateKey;
  const rowEnd = rowDays[rowDays.length - 1]!.dateKey;
  const keyToCol = new Map(rowDays.map((d, idx) => [d.dateKey, idx]));

  const intersecting = items
    .filter((item) => item.startKey <= rowEnd && item.endKey >= rowStart)
    .map((item) => {
      const clampedStart = item.startKey < rowStart ? rowStart : item.startKey;
      const clampedEnd = item.endKey > rowEnd ? rowEnd : item.endKey;
      const startCol = keyToCol.get(clampedStart) ?? 0;
      const endCol = keyToCol.get(clampedEnd) ?? rowDays.length - 1;
      return {
        ...item,
        startCol,
        spanCols: Math.max(1, endCol - startCol + 1),
        continuesLeft: item.startKey < rowStart,
        continuesRight: item.endKey > rowEnd,
      };
    })
    .sort((a, b) => {
      if (a.startCol !== b.startCol) return a.startCol - b.startCol;
      if (b.spanCols !== a.spanCols) return b.spanCols - a.spanCols;
      return a.kind === "booking" && b.kind !== "booking" ? -1 : 1;
    });

  const laneEnds: number[] = [];
  const placed: PlacedSpanBar[] = [];

  for (const seg of intersecting) {
    const endCol = seg.startCol + seg.spanCols - 1;
    let chosenLane = laneEnds.findIndex((lastEnd) => lastEnd < seg.startCol);
    if (chosenLane === -1) {
      chosenLane = laneEnds.length;
      laneEnds.push(endCol);
    } else {
      laneEnds[chosenLane] = endCol;
    }
    placed.push({ ...seg, lane: chosenLane });
  }

  return { placed, laneCount: laneEnds.length };
}

function parseHmToHours(hm: string): number {
  const [hStr, mStr] = hm.split(":");
  return (Number(hStr) || 0) + (Number(mStr) || 0) / 60;
}

const TIMELINE_START_HOUR = 6;
const TIMELINE_END_HOUR = 22;
const HOUR_HEIGHT_PX = 52;
const TIMELINE_HOURS = Array.from(
  { length: TIMELINE_END_HOUR - TIMELINE_START_HOUR },
  (_, i) => TIMELINE_START_HOUR + i,
);
const WEEKDAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export type QuickCreateRequest = {
  dateKey: string;
  time?: string;
  flow?: "appointment" | "program";
  calendarSlotId?: Id<"crmCalendarSlots">;
};

export default function BookingCalendarGrid({
  bookings,
  calendarSlots,
  blockedDates,
  selectedDate,
  onSelectDate,
  viewMode,
  onViewModeChange,
  layerFilter,
  showRepeatingSlots = false,
  onQuickCreate,
  onSelectBooking,
  onSelectSlot,
}: {
  bookings: Doc<"crmBookings">[];
  calendarSlots: Doc<"crmCalendarSlots">[];
  blockedDates: Set<string>;
  selectedDate: Date;
  onSelectDate: (date: Date) => void;
  viewMode: CalendarViewMode;
  onViewModeChange: (mode: CalendarViewMode) => void;
  layerFilter: CalendarLayerFilter;
  showRepeatingSlots?: boolean;
  onQuickCreate: (req: QuickCreateRequest) => void;
  onSelectBooking: (booking: Doc<"crmBookings">) => void;
  onSelectSlot: (slot: Doc<"crmCalendarSlots">, dateKey: string, bookedCount: number) => void;
}) {
  const timelineScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (viewMode === "week" || viewMode === "day") {
      if (timelineScrollRef.current) {
        // Auto-scroll smoothly to 08:00 on timeline views
        timelineScrollRef.current.scrollTop = (8 - TIMELINE_START_HOUR) * HOUR_HEIGHT_PX;
      }
    }
  }, [viewMode]);

  const activeBookings = useMemo(
    () => bookings.filter((b) => b.status !== "cancelled"),
    [bookings],
  );

  const bookingsByDay = useMemo(() => {
    const map = new Map<string, Doc<"crmBookings">[]>();
    for (const b of activeBookings) {
      const dateKey = format(new Date(b.startAt), "yyyy-MM-dd");
      const list = map.get(dateKey) ?? [];
      list.push(b);
      map.set(dateKey, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt));
    }
    return map;
  }, [activeBookings]);

  const countSlotBookings = (slotId: Id<"crmCalendarSlots">, dateKey: string) => {
    return activeBookings.filter((b) => {
      if (b.status !== "confirmed" || b.calendarSlotId !== slotId) return false;
      const bounds = getBookingDateBounds(b);
      return dateKey >= bounds.startKey && dateKey <= bounds.endKey;
    }).length;
  };

  const countSpanSlotBookings = (
    slotId: Id<"crmCalendarSlots">,
    startKey: string,
    endKey: string,
  ) => {
    return activeBookings.filter((b) => {
      if (b.status !== "confirmed" || b.calendarSlotId !== slotId) return false;
      const bounds = getBookingDateBounds(b);
      return bounds.startKey <= endKey && bounds.endKey >= startKey;
    }).length;
  };

  // Multi-day span items for continuous bars in Month view
  const monthSpanItems = useMemo(() => {
    const items: SpanBarItem[] = [];
    if (layerFilter !== "slots") {
      for (const b of activeBookings) {
        const bounds = getBookingDateBounds(b);
        if (bounds.isMultiDay) {
          items.push({
            id: `bk-${b._id}`,
            startKey: bounds.startKey,
            endKey: bounds.endKey,
            kind: "booking",
            booking: b,
          });
        }
      }
    }
    if (layerFilter !== "appointments") {
      for (const s of calendarSlots) {
        if (s.status !== "active") continue;
        const bounds = getSlotDateBounds(s);
        if (bounds?.isMultiDay) {
          items.push({
            id: `sl-${s._id}`,
            startKey: bounds.startKey,
            endKey: bounds.endKey,
            kind: "slot",
            slot: s,
          });
        }
      }
    }
    return items;
  }, [activeBookings, calendarSlots, layerFilter]);

  // All-day & multi-day items for Week/Day top banner strip
  const timelineBannerItems = useMemo(() => {
    const items: SpanBarItem[] = [];
    if (layerFilter !== "slots") {
      for (const b of activeBookings) {
        const bounds = getBookingDateBounds(b);
        if (bounds.isMultiDay || b.allDay) {
          items.push({
            id: `bk-${b._id}`,
            startKey: bounds.startKey,
            endKey: bounds.endKey,
            kind: "booking",
            booking: b,
          });
        }
      }
    }
    if (layerFilter !== "appointments") {
      for (const s of calendarSlots) {
        if (s.status !== "active") continue;
        const bounds = getSlotDateBounds(s);
        if (bounds && (bounds.isMultiDay || s.allDay)) {
          items.push({
            id: `sl-${s._id}`,
            startKey: bounds.startKey,
            endKey: bounds.endKey,
            kind: "slot",
            slot: s,
          });
        }
      }
    }
    return items;
  }, [activeBookings, calendarSlots, layerFilter]);

  const monthCells = useMemo(() => {
    const monthStart = startOfMonth(selectedDate);
    const gridStart = startOfWeek(monthStart, { weekStartsOn: 1 });
    const daysInMonth = new Date(
      selectedDate.getFullYear(),
      selectedDate.getMonth() + 1,
      0,
    ).getDate();
    const startOffset = (monthStart.getDay() + 6) % 7;
    const totalCells = startOffset + daysInMonth > 35 ? 42 : 35;

    return Array.from({ length: totalCells }, (_, i) => {
      const date = addDays(gridStart, i);
      return {
        date,
        dateKey: format(date, "yyyy-MM-dd"),
        inMonth: isSameMonth(date, selectedDate),
      };
    });
  }, [selectedDate]);

  const monthWeeks = useMemo(() => {
    const weeks: Array<typeof monthCells> = [];
    for (let i = 0; i < monthCells.length; i += 7) {
      weeks.push(monthCells.slice(i, i + 7));
    }
    return weeks;
  }, [monthCells]);

  const weekDays = useMemo(() => {
    const weekStart = startOfWeek(selectedDate, { weekStartsOn: 1 });
    return Array.from({ length: 7 }, (_, i) => {
      const date = addDays(weekStart, i);
      return {
        date,
        dateKey: format(date, "yyyy-MM-dd"),
      };
    });
  }, [selectedDate]);

  const now = new Date();
  const todayKey = format(now, "yyyy-MM-dd");
  const selectedDateKey = format(selectedDate, "yyyy-MM-dd");

  const hasHiddenRepeatingOpenSlots = useMemo(
    () =>
      !showRepeatingSlots &&
      viewMode === "month" &&
      layerFilter !== "appointments" &&
      calendarSlots.some(
        (s) =>
          s.status === "active" &&
          s.kind === "open_slot" &&
          s.recurrence === "weekly",
      ),
    [showRepeatingSlots, viewMode, layerFilter, calendarSlots],
  );

  const nowMinutesFromStart =
    now.getHours() + now.getMinutes() / 60 - TIMELINE_START_HOUR;
  const nowTopPx =
    nowMinutesFromStart >= 0 &&
    nowMinutesFromStart <= TIMELINE_END_HOUR - TIMELINE_START_HOUR
      ? nowMinutesFromStart * HOUR_HEIGHT_PX
      : null;

  const renderSpanBar = (seg: PlacedSpanBar, compact = false) => {
    const roundedClass = cn(
      seg.continuesLeft ? "rounded-l-none border-l-0" : "rounded-l-md",
      seg.continuesRight ? "rounded-r-none border-r-0" : "rounded-r-md",
    );

    if (seg.kind === "booking") {
      const b = seg.booking;
      const isDone = b.status === "completed";
      const timeLabel = b.allDay
        ? "All Day"
        : format(new Date(b.startAt), "HH:mm");
      return (
        <button
          key={`${seg.id}-l${seg.lane}-c${seg.startCol}`}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSelectBooking(b);
          }}
          style={{
            gridColumn: `${seg.startCol + 1} / span ${seg.spanCols}`,
            gridRow: seg.lane + 1,
          }}
          className={cn(
            "pointer-events-auto flex h-5 w-full cursor-pointer items-center gap-1.5 truncate border px-2 text-left text-[10px] font-medium shadow-2xs transition hover:brightness-95",
            roundedClass,
            isDone
              ? "border-emerald-500/40 bg-emerald-500/20 text-emerald-800 dark:text-emerald-200"
              : "border-primary/50 bg-primary text-primary-foreground",
            compact && "h-5",
          )}
        >
          <span className="truncate font-semibold">{b.customerName}</span>
          <span className="shrink-0 text-[9px] opacity-85 tabular-nums">
            {seg.continuesLeft ? "← " : ""}
            {timeLabel}
            {seg.continuesRight ? " →" : ""}
          </span>
        </button>
      );
    }

    const s = seg.slot;
    const style = getSlotColorStyle(s.color, s.kind);
    const isBlocked = s.kind === "blocked";
    const isClass = s.kind === "class_program";
    const bookedCount = countSpanSlotBookings(s._id, seg.startKey, seg.endKey);
    return (
      <button
        key={`${seg.id}-l${seg.lane}-c${seg.startCol}`}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onSelectSlot(s, seg.startKey, bookedCount);
        }}
        style={{
          gridColumn: `${seg.startCol + 1} / span ${seg.spanCols}`,
          gridRow: seg.lane + 1,
        }}
        className={cn(
          "pointer-events-auto flex h-5 w-full cursor-pointer items-center justify-between gap-1.5 truncate border px-2 text-left text-[10px] font-medium transition hover:brightness-95",
          roundedClass,
          isBlocked
            ? "border-dashed border-rose-500/50 bg-rose-500/15 text-rose-700 dark:text-rose-200"
            : s.kind === "open_slot"
              ? cn("border-dashed", style.softCard)
              : style.card,
        )}
      >
        <span className="truncate font-semibold">
          {seg.continuesLeft ? "← " : ""}
          {isBlocked ? `Blocked: ${s.title}` : s.title}
        </span>
        <span className="flex shrink-0 items-center gap-1.5 text-[9px] opacity-85 tabular-nums">
          <span>
            {s.allDay ? "All Day" : `${s.startTime}–${s.endTime}`}
          </span>
          {isClass && (
            <span className="inline-flex items-center gap-0.5 rounded bg-background/80 px-1 py-0 font-semibold">
              <Users className="size-2.5" />
              {bookedCount}/{s.capacity ?? 10}
            </span>
          )}
          {seg.continuesRight && <span>→</span>}
        </span>
      </button>
    );
  };

  const renderTimelineColumns = (daysList: Array<{ date: Date; dateKey: string }>) => {
    const showSlots = layerFilter !== "appointments";
    const showAppointments = layerFilter !== "slots";
    const bannerPacked = packSpanBarsForRow(daysList, timelineBannerItems);

    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {/* Sticky Day Header */}
        <div
          className={cn(
            "grid border-b bg-muted/25",
            daysList.length === 1
              ? "grid-cols-[56px_1fr]"
              : "grid-cols-[56px_repeat(7,minmax(0,1fr))]",
          )}
        >
          <div className="border-r px-2 py-2.5 text-center text-[10px] font-medium text-muted-foreground">
            GMT{now.getTimezoneOffset() <= 0 ? `+${Math.round(-now.getTimezoneOffset() / 60)}` : `-${Math.round(now.getTimezoneOffset() / 60)}`}
          </div>
          {daysList.map((d) => {
            const isToday = d.dateKey === todayKey;
            const isBlocked = blockedDates.has(d.dateKey);
            const dayBookingCount = (bookingsByDay.get(d.dateKey) ?? []).length;
            const daySlotsCount = calendarSlots.filter((s) =>
              slotOccursOnDate(s, d.dateKey, d.date.getDay()),
            ).length;

            return (
              <div
                key={d.dateKey}
                className={cn(
                  "flex items-center justify-between gap-1.5 border-r px-2.5 py-2 last:border-r-0",
                  isToday && "bg-primary/[0.06]",
                  isBlocked && "bg-rose-500/[0.06]",
                )}
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelectDate(d.date);
                    if (daysList.length > 1) onViewModeChange("day");
                  }}
                  className="flex min-w-0 cursor-pointer items-center gap-1.5 text-left"
                >
                  <span className="text-[11px] font-medium text-muted-foreground">
                    {format(d.date, "EEE")}
                  </span>
                  <span
                    className={cn(
                      "inline-flex size-6 items-center justify-center rounded-full text-xs font-semibold tabular-nums",
                      isToday
                        ? "bg-primary text-primary-foreground"
                        : "text-foreground",
                    )}
                  >
                    {format(d.date, "d")}
                  </span>
                </button>

                <div className="flex items-center gap-1">
                  {isBlocked && (
                    <Badge
                      variant="outline"
                      className="border-rose-500/40 bg-rose-500/10 px-1.5 py-0 text-[9px] text-rose-600 dark:text-rose-400"
                    >
                      Off
                    </Badge>
                  )}
                  {daysList.length === 1 && (
                    <span className="text-[11px] text-muted-foreground">
                      {dayBookingCount} booked · {daySlotsCount} slots/programs
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* All-Day / Multi-Day Strip (for Multi-Day Bookings, Programs & Blocks) */}
        {bannerPacked.laneCount > 0 && (
          <div
            className={cn(
              "grid border-b bg-muted/15 py-1.5",
              daysList.length === 1
                ? "grid-cols-[56px_1fr]"
                : "grid-cols-[56px_repeat(7,minmax(0,1fr))]",
            )}
          >
            <div className="flex items-center justify-end border-r pr-2 text-[9px] font-medium uppercase tracking-wider text-muted-foreground">
              All-day
            </div>
            <div
              className={cn(
                "grid gap-1 px-1",
                daysList.length === 1 ? "grid-cols-1" : "grid-cols-7",
              )}
              style={{
                gridColumn: daysList.length === 1 ? "2 / span 1" : "2 / span 7",
              }}
            >
              {bannerPacked.placed.map((seg) => renderSpanBar(seg, true))}
            </div>
          </div>
        )}

        {/* Scrollable Hourly Body */}
        <div
          ref={timelineScrollRef}
          className="min-h-0 max-h-[580px] flex-1 overflow-y-auto"
        >
          <div
            className={cn(
              "relative grid",
              daysList.length === 1
                ? "grid-cols-[56px_1fr]"
                : "grid-cols-[56px_repeat(7,minmax(0,1fr))]",
            )}
            style={{ height: TIMELINE_HOURS.length * HOUR_HEIGHT_PX }}
          >
            {/* Left Hour Axis */}
            <div className="border-r bg-muted/10">
              {TIMELINE_HOURS.map((hr) => (
                <div
                  key={hr}
                  className="relative border-b border-border/50 pr-2 text-right"
                  style={{ height: HOUR_HEIGHT_PX }}
                >
                  <span className="relative -top-2 text-[10px] font-medium text-muted-foreground tabular-nums">
                    {String(hr).padStart(2, "0")}:00
                  </span>
                </div>
              ))}
            </div>

            {/* Day Columns */}
            {daysList.map((d) => {
              const weekday = d.date.getDay();
              const isToday = d.dateKey === todayKey;
              const isDayBlocked = blockedDates.has(d.dateKey);
              const daySlots = showSlots
                ? calendarSlots.filter(
                    (s) =>
                      !s.allDay && slotOccursOnDate(s, d.dateKey, weekday),
                  )
                : [];
              const dayBookings = showAppointments
                ? (bookingsByDay.get(d.dateKey) ?? []).filter((b) => {
                    const bounds = getBookingDateBounds(b);
                    return !bounds.isMultiDay && !b.allDay;
                  })
                : [];

              return (
                <div
                  key={d.dateKey}
                  className={cn(
                    "relative border-r last:border-r-0",
                    isToday && "bg-primary/[0.025]",
                    isDayBlocked && "bg-rose-500/[0.03]",
                  )}
                >
                  {/* Clickable Hour Grid Slots */}
                  {TIMELINE_HOURS.map((hr) => {
                    const timeStr = `${String(hr).padStart(2, "0")}:00`;
                    return (
                      <button
                        key={hr}
                        type="button"
                        onClick={() =>
                          onQuickCreate({
                            dateKey: d.dateKey,
                            time: timeStr,
                          })
                        }
                        title={`Add booking or slot on ${d.dateKey} at ${timeStr}`}
                        className="group block w-full cursor-pointer border-b border-border/40 text-left transition-colors hover:bg-primary/[0.06]"
                        style={{ height: HOUR_HEIGHT_PX }}
                      >
                        <span className="m-1 hidden items-center gap-0.5 rounded bg-primary/15 px-1.5 py-0.5 text-[10px] font-medium text-primary group-hover:inline-flex">
                          <Plus className="size-2.5" />
                          {timeStr}
                        </span>
                      </button>
                    );
                  })}

                  {/* Background Slots & Class Programs */}
                  {daySlots.map((slot) => {
                    const startHr = Math.max(
                      TIMELINE_START_HOUR,
                      parseHmToHours(slot.startTime),
                    );
                    const endHr = Math.min(
                      TIMELINE_END_HOUR,
                      parseHmToHours(slot.endTime),
                    );
                    if (endHr <= startHr) return null;

                    const topPx = (startHr - TIMELINE_START_HOUR) * HOUR_HEIGHT_PX + 2;
                    const heightPx = Math.max(
                      24,
                      (endHr - startHr) * HOUR_HEIGHT_PX - 4,
                    );
                    const style = getSlotColorStyle(slot.color, slot.kind);
                    const bookedCount = countSlotBookings(slot._id, d.dateKey);
                    const isClass = slot.kind === "class_program";
                    const isBlocked = slot.kind === "blocked";

                    return (
                      <button
                        key={slot._id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectSlot(slot, d.dateKey, bookedCount);
                        }}
                        style={{ top: topPx, height: heightPx }}
                        className={cn(
                          "absolute z-10 cursor-pointer overflow-hidden rounded-lg border px-2 py-1 text-left transition hover:brightness-95",
                          daysList.length === 1
                            ? showAppointments
                              ? "right-[52%] left-1.5"
                              : "right-2 left-2"
                            : "right-1 left-1",
                          isBlocked
                            ? "border-dashed border-rose-500/45 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                            : slot.kind === "open_slot"
                              ? cn("border-dashed", style.softCard)
                              : style.card,
                        )}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate text-[10px] font-semibold">
                            {isBlocked ? `Blocked: ${slot.title}` : slot.title}
                          </span>
                          {isClass && (
                            <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-background/80 px-1 py-0 text-[9px] font-semibold tabular-nums">
                              <Users className="size-2.5" />
                              {bookedCount}/{slot.capacity ?? 10}
                            </span>
                          )}
                        </div>
                        {heightPx >= 40 && (
                          <p className="truncate text-[9px] opacity-80 tabular-nums">
                            {slot.startTime}–{slot.endTime}
                            {slot.hostName ? ` · ${slot.hostName}` : ""}
                          </p>
                        )}
                      </button>
                    );
                  })}

                  {/* Foreground Appointments */}
                  {dayBookings.map((booking, idx) => {
                    const start = new Date(booking.startAt);
                    const end = new Date(booking.endAt);
                    const startHr = Math.max(
                      TIMELINE_START_HOUR,
                      start.getHours() + start.getMinutes() / 60,
                    );
                    const endHr = Math.min(
                      TIMELINE_END_HOUR,
                      Math.max(startHr + 0.4, end.getHours() + end.getMinutes() / 60),
                    );
                    const topPx = (startHr - TIMELINE_START_HOUR) * HOUR_HEIGHT_PX + 2;
                    const heightPx = Math.max(
                      26,
                      (endHr - startHr) * HOUR_HEIGHT_PX - 4,
                    );
                    const isCompleted = booking.status === "completed";

                    // Simple overlap lane shift in single/week view
                    const hasPriorOverlap = dayBookings.slice(0, idx).some((prev) => {
                      const ps = Date.parse(prev.startAt);
                      const pe = Date.parse(prev.endAt);
                      const cs = Date.parse(booking.startAt);
                      const ce = Date.parse(booking.endAt);
                      return cs < pe && ce > ps;
                    });

                    return (
                      <button
                        key={booking._id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectBooking(booking);
                        }}
                        style={{ top: topPx, height: heightPx }}
                        className={cn(
                          "absolute z-20 cursor-pointer overflow-hidden rounded-lg border border-l-[3px] px-2 py-1 text-left shadow-xs transition hover:shadow-md",
                          daysList.length === 1
                            ? showSlots && daySlots.length > 0
                              ? hasPriorOverlap
                                ? "right-2 left-[52%]"
                                : "right-2 left-[50%]"
                              : hasPriorOverlap
                                ? "right-2 left-[40%]"
                                : "right-2 left-2"
                            : hasPriorOverlap
                              ? "right-1 left-6"
                              : "right-1.5 left-1.5",
                          isCompleted
                            ? "border-emerald-500/35 border-l-emerald-500 bg-emerald-500/15 text-foreground"
                            : "border-primary/40 border-l-primary bg-background/95 text-foreground",
                        )}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate text-[11px] font-semibold">
                            {booking.customerName}
                          </span>
                          <span className="shrink-0 text-[9px] text-muted-foreground tabular-nums">
                            {format(start, "HH:mm")}
                          </span>
                        </div>
                        {heightPx >= 42 && (
                          <p className="truncate text-[10px] text-muted-foreground">
                            {booking.bookingPageName ?? booking.locationLabel ?? "Confirmed"}
                          </p>
                        )}
                      </button>
                    );
                  })}

                  {/* Live Current-Time Line */}
                  {isToday && nowTopPx !== null && (
                    <div
                      className="pointer-events-none absolute right-0 left-0 z-30 flex items-center"
                      style={{ top: nowTopPx }}
                    >
                      <span className="-ml-1 size-2 rounded-full bg-rose-500" />
                      <div className="h-[1.5px] flex-1 bg-rose-500" />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="flex min-w-0 flex-col overflow-hidden rounded-2xl border bg-card">
      {/* BODY: MONTH VIEW */}
      {viewMode === "month" && (
        <div>
          <div className="grid grid-cols-7 border-b bg-muted/25 text-center text-[11px] font-medium text-muted-foreground">
            {WEEKDAY_LABELS.map((day) => (
              <div key={day} className="py-2">
                {day}
              </div>
            ))}
          </div>

          <div>
            {monthWeeks.map((weekRow, weekIdx) => {
              const packed = packSpanBarsForRow(weekRow, monthSpanItems);
              const visibleSpanLanes = Math.min(3, packed.laneCount);
              const visibleBars = packed.placed.filter(
                (bar) => bar.lane < visibleSpanLanes,
              );

              return (
                <div key={weekRow[0]?.dateKey ?? weekIdx} className="relative">
                  {/* Continuous Multi-Day Spanning Overlay */}
                  {visibleSpanLanes > 0 && (
                    <div
                      className="pointer-events-none absolute inset-x-0 top-[28px] z-10 grid grid-cols-7 gap-x-1 gap-y-1 px-1"
                    >
                      {visibleBars.map((seg) => renderSpanBar(seg))}
                    </div>
                  )}

                  <div className="grid grid-cols-7">
                    {weekRow.map((cell) => {
                      const weekday = cell.date.getDay();
                      const isToday = cell.dateKey === todayKey;
                      const isSelected = isSameDay(cell.date, selectedDate);
                      const isBlocked = blockedDates.has(cell.dateKey);

                      const daySlots =
                        layerFilter !== "appointments"
                          ? calendarSlots.filter((s) => {
                              if (
                                !showRepeatingSlots &&
                                s.kind === "open_slot" &&
                                s.recurrence === "weekly"
                              ) {
                                return false;
                              }
                              const bounds = getSlotDateBounds(s);
                              if (bounds?.isMultiDay) return false;
                              return slotOccursOnDate(s, cell.dateKey, weekday);
                            })
                          : [];
                      const dayBookings =
                        layerFilter !== "slots"
                          ? (bookingsByDay.get(cell.dateKey) ?? []).filter((b) => {
                              const bounds = getBookingDateBounds(b);
                              return !bounds.isMultiDay;
                            })
                          : [];

                      type CellItem =
                        | { kind: "booking"; booking: Doc<"crmBookings"> }
                        | { kind: "slot"; slot: Doc<"crmCalendarSlots">; booked: number };

                      const items: CellItem[] = [
                        ...dayBookings.map((booking) => ({
                          kind: "booking" as const,
                          booking,
                        })),
                        ...daySlots.map((slot) => ({
                          kind: "slot" as const,
                          slot,
                          booked: countSlotBookings(slot._id, cell.dateKey),
                        })),
                      ];

                      const extraSpanCount = packed.placed.filter(
                        (bar) =>
                          bar.lane >= visibleSpanLanes &&
                          cell.dateKey >= bar.startKey &&
                          cell.dateKey <= bar.endKey,
                      ).length;

                      return (
                        <div
                          key={cell.dateKey}
                          onClick={() => onSelectDate(cell.date)}
                          className={cn(
                            "group relative min-h-[114px] min-w-0 cursor-pointer border-r border-b p-1.5 transition-colors last:border-r-0",
                            !cell.inMonth && "bg-muted/15 opacity-55",
                            isToday && "bg-primary/[0.04]",
                            isSelected && "ring-1 ring-inset ring-primary/60 bg-primary/[0.06]",
                            isBlocked && "bg-rose-500/[0.04]",
                          )}
                        >
                          <div className="mb-1 flex items-center justify-between gap-1">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectDate(cell.date);
                                if (isSelected) onViewModeChange("day");
                              }}
                              title="Click to select · Click again for Day view"
                              className={cn(
                                "inline-flex size-5 cursor-pointer items-center justify-center rounded-full text-[11px] font-medium tabular-nums transition-colors",
                                isToday
                                  ? "bg-primary font-semibold text-primary-foreground"
                                  : isSelected
                                    ? "bg-foreground/15 font-semibold text-foreground"
                                    : "text-muted-foreground hover:bg-muted",
                              )}
                            >
                              {cell.date.getDate()}
                            </button>

                            <div className="flex items-center gap-0.5">
                              {isBlocked && (
                                <span className="rounded bg-rose-500/15 px-1 text-[9px] font-medium text-rose-600 dark:text-rose-400">
                                  Off
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onSelectDate(cell.date);
                                  onQuickCreate({ dateKey: cell.dateKey });
                                }}
                                title={`Add booking or slot on ${cell.dateKey}`}
                                aria-label={`Add item on ${cell.dateKey}`}
                                className="flex size-5 cursor-pointer items-center justify-center rounded text-muted-foreground opacity-0 transition-opacity hover:bg-muted hover:text-foreground group-hover:opacity-100"
                              >
                                <Plus className="size-3" />
                              </button>
                            </div>
                          </div>

                          <div
                            className="space-y-1"
                            style={{
                              paddingTop:
                                visibleSpanLanes > 0 ? visibleSpanLanes * 24 : 0,
                            }}
                          >
                            {items.slice(0, 3).map((item) => {
                              if (item.kind === "booking") {
                                const b = item.booking;
                                const isDone = b.status === "completed";
                                return (
                                  <button
                                    key={b._id}
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onSelectBooking(b);
                                    }}
                                    className={cn(
                                      "flex w-full cursor-pointer items-center gap-1 rounded border px-1.5 py-0.5 text-left text-[10px] transition hover:border-primary/50",
                                      isDone
                                        ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                                        : "border-primary/35 bg-background/95 text-foreground",
                                    )}
                                  >
                                    <span
                                      className={cn(
                                        "size-1.5 shrink-0 rounded-full",
                                        isDone ? "bg-emerald-500" : "bg-primary",
                                      )}
                                    />
                                    <span className="shrink-0 font-medium text-muted-foreground tabular-nums">
                                      {b.allDay
                                        ? "All Day"
                                        : format(new Date(b.startAt), "HH:mm")}
                                    </span>
                                    <span className="truncate font-medium">
                                      {b.customerName}
                                    </span>
                                  </button>
                                );
                              }

                              const { slot, booked } = item;
                              const style = getSlotColorStyle(slot.color, slot.kind);
                              const isClass = slot.kind === "class_program";
                              const isSlotBlocked = slot.kind === "blocked";
                              return (
                                <button
                                  key={slot._id}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onSelectSlot(slot, cell.dateKey, booked);
                                  }}
                                  className={cn(
                                    "flex w-full cursor-pointer items-center justify-between gap-1 rounded border px-1.5 py-0.5 text-left text-[10px] transition hover:brightness-95",
                                    isSlotBlocked
                                      ? "border-dashed border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-300"
                                      : slot.kind === "open_slot"
                                        ? cn("border-dashed", style.softCard)
                                        : style.card,
                                  )}
                                >
                                  <span className="flex min-w-0 items-center gap-1">
                                    <Clock className="size-2.5 shrink-0 opacity-75" />
                                    <span className="truncate font-medium">
                                      {slot.allDay ? "All Day" : slot.startTime}{" "}
                                      {slot.title}
                                    </span>
                                  </span>
                                  {isClass && (
                                    <span className="shrink-0 text-[9px] font-semibold tabular-nums opacity-85">
                                      {booked}/{slot.capacity ?? 10}
                                    </span>
                                  )}
                                </button>
                              );
                            })}

                            {(items.length > 3 || extraSpanCount > 0) && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onSelectDate(cell.date);
                                  onViewModeChange("day");
                                }}
                                className="w-full cursor-pointer rounded px-1 text-left text-[10px] font-medium text-primary hover:underline"
                              >
                                +{Math.max(0, items.length - 3) + extraSpanCount} more
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* BODY: WEEK VIEW */}
      {viewMode === "week" && renderTimelineColumns(weekDays)}

      {/* BODY: DAY VIEW */}
      {viewMode === "day" &&
        renderTimelineColumns([{ date: selectedDate, dateKey: selectedDateKey }])}

      {/* Quiet Color Legend Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t bg-muted/10 px-4 py-2 text-[10px] text-muted-foreground">
        <div className="flex flex-wrap items-center gap-3">
          {layerFilter !== "slots" && (
            <span className="inline-flex items-center gap-1">
              <span className="size-1.5 rounded-full bg-primary" />
              Appointment
            </span>
          )}
          {layerFilter !== "appointments" && (
            <>
              {(viewMode !== "month" || showRepeatingSlots) && (
                <span className="inline-flex items-center gap-1">
                  <span className="size-1.5 rounded-full bg-emerald-500" />
                  Open Slot
                </span>
              )}
              <span className="inline-flex items-center gap-1">
                <span className="size-1.5 rounded-full bg-violet-500" />
                Class / Program
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="size-1.5 rounded-full bg-rose-500" />
                Blocked
              </span>
            </>
          )}
        </div>
        <span className="text-muted-foreground/80">
          {hasHiddenRepeatingOpenSlots
            ? "Weekly open slots hidden · toggle in Filters"
            : "Click any cell to schedule"}
        </span>
      </div>
    </div>
  );
}
