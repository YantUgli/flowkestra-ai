import type { ToolDefinition } from "./gateway";

export const MANAGE_BOOKING_CALENDAR_TOOL_NAME = "manage_booking_calendar";

export const MANAGE_BOOKING_CALENDAR_TOOL: ToolDefinition = {
  type: "function",
  function: {
    name: MANAGE_BOOKING_CALENDAR_TOOL_NAME,
    description:
      "Manage the workspace Booking Calendar directly in one atomic call: create or update Open Slots, Classes / Programs, or Blocked Time; schedule a 1-on-1 Appointment or register a customer into a Class / Program (with CRM Contact sync, package price & seat check); create or update an Appointment Link or Program Registration Link; reschedule a booking; update booking status; block or unblock a date; or toggle attendee check-in. Permanent deletes stay human-only.",
    parameters: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: [
            "save_slot_or_program",
            "create_booking",
            "create_booking_link",
            "update_booking_link",
            "reschedule_booking",
            "update_booking_status",
            "toggle_blocked_date",
            "toggle_check_in",
          ],
          description: "Which booking calendar operation to execute.",
        },
        slotId: {
          type: "string",
          description:
            "Optional existing calendar slot/program ID (when updating an existing slot/program, or booking directly into a slot/program ID).",
        },
        slotTitle: {
          type: "string",
          description:
            "For create_booking, reschedule_booking, update_booking_status, or toggle_check_in: optional exact or partial title of the Class/Program or Open Slot (e.g. 'Retreat to Puncan').",
        },
        kind: {
          type: "string",
          enum: ["open_slot", "class_program", "blocked"],
          description: "Slot type for save_slot_or_program (defaults to existing slot kind on update, or 'open_slot').",
        },
        status: {
          type: "string",
          enum: ["active", "paused"],
          description: "For save_slot_or_program: set 'active' or 'paused' (preserves existing status on updates when omitted).",
        },
        catalogItemId: {
          type: "string",
          description: "Optional linked CRM catalog item ID for save_slot_or_program (pass '' to clear).",
        },
        bookingPageId: {
          type: "string",
          description: "Optional linked booking page ID for save_slot_or_program (pass '' to clear).",
        },
        title: {
          type: "string",
          description: "Title/name for the slot, class/program, block reason, or booking link.",
        },
        recurrence: {
          type: "string",
          enum: ["single", "weekly"],
          description: "For save_slot_or_program: 'single' (date or multi-day range) or 'weekly'.",
        },
        date: {
          type: "string",
          description: "YYYY-MM-DD date (for single-date slots/programs, or the date to block/unblock with toggle_blocked_date).",
        },
        endDate: {
          type: "string",
          description: "YYYY-MM-DD end date (optional for multi-day retreats/events or reschedule_booking).",
        },
        allDay: {
          type: "boolean",
          description: "Set true for all-day / multi-day events or bookings.",
        },
        daysOfWeek: {
          type: "array",
          items: { type: "number" },
          description: "Weekday numbers 0=Sun..6=Sat for weekly recurring slots/programs.",
        },
        untilDate: {
          type: "string",
          description: "Optional YYYY-MM-DD end bound for weekly rules.",
        },
        startTime: {
          type: "string",
          description: "24h HH:mm start time (e.g. '09:00', '18:00'). Defaults to '09:00' for new records.",
        },
        endTime: {
          type: "string",
          description: "24h HH:mm end time (e.g. '17:00', '19:00'). Defaults to '17:00' for new records.",
        },
        capacity: {
          type: "number",
          description: "Max seats for class_program (1-500, default 10).",
        },
        price: {
          type: "number",
          description: "Optional price / deal value associated with a program or slot.",
        },
        currency: {
          type: "string",
          description: "Currency code (e.g. 'USD', 'IDR').",
        },
        autoTag: {
          type: "string",
          description: "Optional CRM tag automatically applied when a customer books this slot/program.",
        },
        moveToStageId: {
          type: "string",
          description: "Optional CRM pipeline stage ID to advance booked contacts into.",
        },
        hostName: {
          type: "string",
          description: "Optional instructor or host name.",
        },
        locationLabel: {
          type: "string",
          description: "Room, studio address, or meeting link (e.g. 'Google Meet', 'Zoom Room A').",
        },
        notes: {
          type: "string",
          description: "Optional notes or special requests.",
        },
        color: {
          type: "string",
          enum: ["emerald", "sky", "violet", "amber", "rose"],
          description: "Optional calendar pill color.",
        },
        bookingType: {
          type: "string",
          enum: ["appointment", "program"],
          description: "For create_booking: 'appointment' (1-on-1) or 'program' (class/retreat registration).",
        },
        customerName: {
          type: "string",
          description: "Customer or participant full name (required for create_booking; optional lookup for reschedule_booking, update_booking_status, and toggle_check_in).",
        },
        customerPhone: {
          type: "string",
          description: "Customer WhatsApp / phone number.",
        },
        customerEmail: {
          type: "string",
          description: "Optional customer email address.",
        },
        contactId: {
          type: "string",
          description: "Optional existing crmContacts ID to link.",
        },
        createCrmContact: {
          type: "boolean",
          description: "Auto-create/sync CRM contact & follow-up task (default true).",
        },
        startDate: {
          type: "string",
          description: "YYYY-MM-DD appointment, session, or reschedule date (auto-inherited from single/multi-day program if omitted).",
        },
        durationMinutes: {
          type: "number",
          description: "Duration in minutes for timed 1-on-1 appointments, booking links, or reschedule_booking (default 30).",
        },
        pageId: {
          type: "string",
          description: "Booking link page ID for update_booking_link or toggle_blocked_date (also supported on create_booking_link to edit instead of duplicating).",
        },
        pageType: {
          type: "string",
          enum: ["appointment", "program"],
          description: "For create_booking_link / update_booking_link: 'appointment' (1-on-1) or 'program' (Program Registration Link).",
        },
        name: {
          type: "string",
          description: "Link name for create_booking_link / update_booking_link.",
        },
        slug: {
          type: "string",
          description: "Optional URL slug for /book/<slug> (auto-generated from name if omitted on create; preserved on update).",
        },
        description: {
          type: "string",
          description: "Optional public description for the booking/registration link.",
        },
        linkedSlotIds: {
          type: "array",
          items: { type: "string" },
          description: "For create_booking_link / update_booking_link (program): existing slot IDs to attach.",
        },
        linkedProgramTitles: {
          type: "array",
          items: { type: "string" },
          description: "For create_booking_link / update_booking_link (program): titles of existing Classes/Programs to attach.",
        },
        workingDays: {
          type: "array",
          items: { type: "number" },
          description: "For appointment links: weekday numbers 0..6 (defaults to Mon-Fri [1,2,3,4,5]).",
        },
        bufferMinutes: {
          type: "number",
          description: "Buffer minutes between appointments on booking links (0-120).",
        },
        accentColor: {
          type: "string",
          description: "Hex accent color for booking links (e.g. '#10b981', '#8b5cf6').",
        },
        whatsappNumber: {
          type: "string",
          description: "Optional WhatsApp number for booking links (pass '' to clear on update).",
        },
        syncGoogleCalendar: {
          type: "boolean",
          description: "Whether the booking link syncs with Google Calendar.",
        },
        locationType: {
          type: "string",
          enum: ["google_meet", "in_person", "whatsapp_call"],
          description: "Meeting format for create_booking_link / update_booking_link (default 'google_meet').",
        },
        bookingId: {
          type: "string",
          description: "Booking ID for reschedule_booking, update_booking_status, or toggle_check_in.",
        },
        bookingStatus: {
          type: "string",
          enum: ["confirmed", "completed", "cancelled"],
          description: "New status for update_booking_status.",
        },
        blocked: {
          type: "boolean",
          description: "Optional explicit target state for toggle_blocked_date: true = block date, false = unblock date, omit to toggle.",
        },
        checkedIn: {
          type: "boolean",
          description: "Desired check-in state for toggle_check_in.",
        },
      },
      required: ["action"],
    },
  },
};
