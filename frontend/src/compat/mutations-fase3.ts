/* eslint-disable @typescript-eslint/no-explicit-any */
import { fastapiFetch } from "./store.ts";
import { UNHANDLED, cleanBody, extractId, toDoc } from "./rpc-helpers.ts";

export async function dispatchFase3Mutation(
  rpcKey: string,
  args: Record<string, any>,
): Promise<any> {
  const wsId = args.workspaceId || "";

  // ---------------- CRM Core (crm_core.py) ----------------
  if (rpcKey === "crm:upsertPipeline") {
    const id = args.pipelineId || args.id;
    if (id) {
      const res = await fastapiFetch(`/crm/pipelines/${id}`, {
        method: "PATCH",
        body: cleanBody({
          name: args.name,
          stages: args.stages,
          is_default: args.isDefault,
        }),
      });
      return extractId(res);
    }
    if (wsId) {
      const res = await fastapiFetch(`/workspaces/${wsId}/crm/pipelines`, {
        method: "POST",
        body: {
          name: String(args.name || "Sales Pipeline"),
          stages: args.stages || null,
          is_default: Boolean(args.isDefault),
        },
      });
      return extractId(res);
    }
  }
  if (rpcKey === "crm_companies:createCompany" && wsId) {
    const res = await fastapiFetch(`/workspaces/${wsId}/crm/companies`, {
      method: "POST",
      body: {
        name: String(args.name || "Company"),
        domain: args.domain || null,
        industry: args.industry || null,
        size: args.size || null,
        website: args.website || null,
        phone: args.phone || null,
        address: args.address || null,
        notes: args.notes || null,
        tags: args.tags || null,
      },
    });
    return extractId(res);
  }
  if (rpcKey === "crm_companies:updateCompany" && args.companyId) {
    const res = await fastapiFetch(`/crm/companies/${args.companyId}`, {
      method: "PATCH",
      body: cleanBody({
        name: args.name,
        domain: args.domain,
        industry: args.industry,
        size: args.size,
        website: args.website,
        phone: args.phone,
        address: args.address,
        notes: args.notes,
        tags: args.tags,
      }),
    });
    return toDoc(res);
  }
  if (rpcKey === "crm_companies:deleteCompany" && args.companyId) {
    await fastapiFetch(`/crm/companies/${args.companyId}`, { method: "DELETE" });
    return true;
  }
  if (rpcKey === "crm:createContact" && wsId) {
    const res = await fastapiFetch(`/workspaces/${wsId}/crm/contacts`, {
      method: "POST",
      body: {
        name: String(args.name || "Lead"),
        phone: args.phone || null,
        email: args.email || null,
        company: args.company || null,
        company_id: args.companyId || null,
        pipeline_id: args.pipelineId || null,
        stage_id: args.stageId || null,
        deal_value: args.dealValue ?? null,
        currency: args.currency || "IDR",
        tags: args.tags || null,
        custom_fields: args.customFields || null,
        notes: args.notes || null,
        source: args.source || "manual",
      },
    });
    return extractId(res);
  }
  if (
    (rpcKey === "crm:updateContact" ||
      rpcKey === "crm:moveContactStage" ||
      rpcKey === "crm:setContactOptOut") &&
    args.contactId
  ) {
    const res = await fastapiFetch(`/crm/contacts/${args.contactId}`, {
      method: "PATCH",
      body: cleanBody({
        name: args.name,
        phone: args.phone,
        email: args.email,
        company: args.company,
        company_id: args.companyId,
        clear_company: Boolean(args.clearCompany),
        pipeline_id: args.pipelineId,
        stage_id: args.stageId ?? args.toStageId,
        deal_value: args.dealValue,
        currency: args.currency,
        tags: args.tags,
        custom_fields: args.customFields,
        notes: args.notes,
        opted_out: rpcKey === "crm:setContactOptOut" ? Boolean(args.optedOut) : args.optedOut,
        opt_out_reason: args.optOutReason ?? args.reason,
      }),
    });
    return toDoc(res);
  }
  if (rpcKey === "crm:deleteContact" && args.contactId) {
    await fastapiFetch(`/crm/contacts/${args.contactId}`, { method: "DELETE" });
    return true;
  }
  if (rpcKey === "crm:startContactConversation" && wsId && args.contactId) {
    const res = await fastapiFetch(`/workspaces/${wsId}/crm/conversations`, {
      method: "POST",
      body: {
        contact_id: String(args.contactId),
        external_jid: String(args.externalJid || args.phone || `${args.contactId}@s.whatsapp.net`),
        mode: String(args.mode || "human"),
      },
    });
    return extractId(res);
  }
  if (
    (rpcKey === "crm:sendHumanReply" || rpcKey === "crm:addWhisperNote") &&
    args.conversationId
  ) {
    const res = await fastapiFetch(`/crm/conversations/${args.conversationId}/messages`, {
      method: "POST",
      body: {
        direction: rpcKey === "crm:addWhisperNote" ? "whisper" : "outbound",
        content: String(args.content ?? args.body ?? args.text ?? ""),
        sender_name: args.senderName || "Team",
      },
    });
    return toDoc(res);
  }
  if (rpcKey === "crm_inbox_plus:upsertQuickReply" && wsId) {
    const res = await fastapiFetch(`/workspaces/${wsId}/crm/quick-replies`, {
      method: "POST",
      body: {
        shortcut: String(args.shortcut || "/reply"),
        title: String(args.title || "Quick Reply"),
        body: String(args.body || ""),
      },
    });
    return extractId(res);
  }
  if (rpcKey === "crm_inbox_plus:deleteQuickReply") {
    const id = args.quickReplyId || args.id;
    if (id) {
      await fastapiFetch(`/crm/quick-replies/${id}`, { method: "DELETE" });
      return true;
    }
  }
  if (rpcKey === "crm:createTask" && wsId) {
    const res = await fastapiFetch(`/workspaces/${wsId}/crm/tasks`, {
      method: "POST",
      body: {
        title: String(args.title || "Task"),
        contact_id: args.contactId || null,
        description: args.description || null,
        due_at: args.dueAt || null,
      },
    });
    return extractId(res);
  }
  if (rpcKey === "crm:toggleTask" && args.taskId) {
    const res = await fastapiFetch(`/crm/tasks/${args.taskId}`, {
      method: "PATCH",
      body: { completed: Boolean(args.completed) },
    });
    return toDoc(res);
  }
  if (rpcKey === "crm:deleteTask" && args.taskId) {
    await fastapiFetch(`/crm/tasks/${args.taskId}`, { method: "DELETE" });
    return true;
  }
  if (
    (rpcKey === "crm:updateSettings" ||
      rpcKey === "crm:updateTrackingSettings" ||
      rpcKey === "crm:saveContactFieldDefinitions" ||
      rpcKey === "crm:setWhatsappReceivingEnabled") &&
    wsId
  ) {
    const res = await fastapiFetch(`/workspaces/${wsId}/crm/settings`, {
      method: "PATCH",
      body: cleanBody({
        escalation_keywords: args.escalationKeywords,
        auto_create_contacts: args.autoCreateContacts,
        default_currency: args.defaultCurrency,
        restrict_sales_to_assigned: args.restrictSalesToAssigned,
        sla_reassign_minutes: args.slaReassignMinutes,
        meta_pixel_id: args.metaPixelId,
        ga4_measurement_id: args.ga4MeasurementId,
        tiktok_pixel_id: args.tiktokPixelId,
        webhook_url: args.webhookUrl,
        tag_definitions: args.tagDefinitions,
        contact_field_definitions: args.contactFieldDefinitions ?? args.definitions,
      }),
    });
    return toDoc(res);
  }
  if (rpcKey === "crm:resolveStageSuggestion" && args.suggestionId) {
    await fastapiFetch(`/crm/stage-suggestions/${args.suggestionId}/resolve`, {
      method: "POST",
      body: { action: args.action === "dismiss" ? "dismiss" : "approve" },
    });
    return true;
  }

  // ---------------- CRM Capture (crm_capture.py) ----------------
  if (rpcKey === "crm_intake:upsertRotatorLink") {
    const id = args.rotatorId || args.id;
    if (id) {
      const res = await fastapiFetch(`/crm/rotators/${id}`, {
        method: "PATCH",
        body: cleanBody({
          name: args.name,
          slug: args.slug,
          mode: args.mode,
          status: args.status,
          company_phone: args.companyPhone,
          operators: args.operators,
          message_template: args.messageTemplate,
          widget_design: args.widgetDesign,
        }),
      });
      return extractId(res);
    }
    if (wsId) {
      const res = await fastapiFetch(`/workspaces/${wsId}/crm/rotators`, {
        method: "POST",
        body: {
          name: String(args.name || "WA Link"),
          slug: String(args.slug || `wa-${Date.now()}`),
          mode: String(args.mode || "round_robin"),
          status: String(args.status || "active"),
          company_phone: args.companyPhone || null,
          operators: Array.isArray(args.operators) ? args.operators : [],
          message_template: args.messageTemplate || null,
          widget_design: args.widgetDesign || null,
        },
      });
      return extractId(res);
    }
  }
  if (rpcKey === "crm_intake:deleteRotatorLink") {
    const id = args.rotatorId || args.id;
    if (id) {
      await fastapiFetch(`/crm/rotators/${id}`, { method: "DELETE" });
      return true;
    }
  }
  if (rpcKey === "crm_intake:resolveRotatorClick" && args.slug) {
    const res = await fastapiFetch(`/public/rotator/${encodeURIComponent(args.slug)}/click`, {
      method: "POST",
      body: {
        utm_source: args.utmSource || null,
        utm_medium: args.utmMedium || null,
        utm_campaign: args.utmCampaign || null,
        visitor_name: args.visitorName || null,
        visitor_phone: args.visitorPhone || null,
      },
    });
    return toDoc(res);
  }
  if (rpcKey === "crm_intake:upsertLeadForm") {
    const id = args.formId || args.id;
    if (id) {
      const res = await fastapiFetch(`/crm/forms/${id}`, {
        method: "PATCH",
        body: cleanBody({
          name: args.name,
          slug: args.slug,
          title: args.title,
          description: args.description,
          status: args.status,
          pipeline_id: args.pipelineId,
          stage_id: args.stageId,
          fields: args.fields,
          design: args.design,
          submit_button_text: args.submitButtonText,
          after_submit_action: args.afterSubmitAction,
          success_message: args.successMessage,
          redirect_url: args.redirectUrl,
          whatsapp_number: args.whatsappNumber,
          whatsapp_message_template: args.whatsappMessageTemplate,
          tags: args.tags,
          unbundled_consent: args.unbundledConsent,
        }),
      });
      return extractId(res);
    }
    if (wsId) {
      const res = await fastapiFetch(`/workspaces/${wsId}/crm/forms`, {
        method: "POST",
        body: {
          name: String(args.name || "Lead Form"),
          slug: String(args.slug || `form-${Date.now()}`),
          title: args.title || args.name || "Lead Form",
          description: args.description || null,
          status: String(args.status || "active"),
          pipeline_id: args.pipelineId || null,
          stage_id: args.stageId || null,
          fields: Array.isArray(args.fields) ? args.fields : [],
          design: args.design || null,
          submit_button_text: args.submitButtonText || "Submit",
          after_submit_action: String(args.afterSubmitAction || "thank_you"),
          success_message: args.successMessage || null,
          redirect_url: args.redirectUrl || null,
          whatsapp_number: args.whatsappNumber || null,
          whatsapp_message_template: args.whatsappMessageTemplate || null,
          assignee_mode: String(args.assigneeMode || "none"),
          rotation_mode: String(args.rotationMode || "round_robin"),
          operators: args.operators || null,
          tags: args.tags || null,
          unbundled_consent: args.unbundledConsent || null,
        },
      });
      return extractId(res);
    }
  }
  if (rpcKey === "crm_intake:deleteLeadForm") {
    const id = args.formId || args.id;
    if (id) {
      await fastapiFetch(`/crm/forms/${id}`, { method: "DELETE" });
      return true;
    }
  }
  if (rpcKey === "crm_intake:submitPublicLeadForm" && args.slug) {
    const res = await fastapiFetch(`/public/forms/${encodeURIComponent(args.slug)}/submit`, {
      method: "POST",
      body: {
        values: args.values || {},
        session_token: args.sessionToken || null,
        utm_source: args.utmSource || null,
        utm_medium: args.utmMedium || null,
        utm_campaign: args.utmCampaign || null,
        service_accepted: Boolean(args.serviceAccepted ?? true),
        marketing_accepted: Boolean(args.marketingAccepted),
        cross_border_accepted: Boolean(args.crossBorderAccepted),
      },
    });
    return toDoc(res);
  }

  // ---------------- Catalog, Bookings & Chatbots (crm_bookings_chatbots.py) ----------------
  if (rpcKey === "crm:saveCatalogItem") {
    const id = args.itemId || args.id;
    if (id) {
      const res = await fastapiFetch(`/crm/catalog/${id}`, {
        method: "PATCH",
        body: cleanBody({
          name: args.name,
          category: args.category,
          price: args.price !== undefined ? Number(args.price) : undefined,
          currency: args.currency,
          deposit_percent: args.depositPercent,
          description: args.description,
          brochure_url: args.brochureUrl,
          active: args.active,
        }),
      });
      return extractId(res);
    }
    if (wsId) {
      const res = await fastapiFetch(`/workspaces/${wsId}/crm/catalog`, {
        method: "POST",
        body: {
          name: String(args.name || "Product"),
          category: args.category || null,
          price: Number(args.price || 0),
          currency: String(args.currency || "IDR"),
          deposit_percent: args.depositPercent ?? null,
          description: args.description || null,
          brochure_url: args.brochureUrl || null,
          active: args.active ?? true,
        },
      });
      return extractId(res);
    }
  }
  if (rpcKey === "crm:deleteCatalogItem") {
    const id = args.itemId || args.id;
    if (id) {
      await fastapiFetch(`/crm/catalog/${id}`, { method: "DELETE" });
      return true;
    }
  }
  if (rpcKey === "crm_bookings:saveBookingPage") {
    const id = args.pageId || args.id;
    if (id) {
      const res = await fastapiFetch(`/crm/booking-pages/${id}`, {
        method: "PATCH",
        body: cleanBody({
          name: args.name,
          title: args.title,
          description: args.description,
          duration_minutes: args.durationMinutes,
          buffer_minutes: args.bufferMinutes,
          working_days: args.workingDays,
          start_time: args.startTime,
          end_time: args.endTime,
          blocked_dates: args.blockedDates,
          location_type: args.locationType,
          location_label: args.locationLabel,
          status: args.status,
        }),
      });
      return extractId(res);
    }
    if (wsId) {
      const res = await fastapiFetch(`/workspaces/${wsId}/crm/booking-pages`, {
        method: "POST",
        body: {
          name: String(args.name || "Booking Page"),
          slug: String(args.slug || `book-${Date.now()}`),
          page_type: String(args.pageType || "consultation"),
          title: args.title || args.name || "Book a session",
          description: args.description || null,
          duration_minutes: Number(args.durationMinutes || 30),
          buffer_minutes: Number(args.bufferMinutes || 15),
          working_days: Array.isArray(args.workingDays) ? args.workingDays : [1, 2, 3, 4, 5],
          start_time: String(args.startTime || "09:00"),
          end_time: String(args.endTime || "17:00"),
          timezone_offset_minutes: Number(args.timezoneOffsetMinutes ?? 420),
          location_type: String(args.locationType || "online"),
          location_label: args.locationLabel || null,
          accent_color: String(args.accentColor || "#2563eb"),
          whatsapp_number: args.whatsappNumber || null,
          status: String(args.status || "active"),
        },
      });
      return extractId(res);
    }
  }
  if (rpcKey === "crm_bookings:deleteBookingPage") {
    const id = args.pageId || args.id;
    if (id) {
      await fastapiFetch(`/crm/booking-pages/${id}`, { method: "DELETE" });
      return true;
    }
  }
  if (rpcKey === "crm_bookings:saveCalendarSlot" && wsId) {
    const res = await fastapiFetch(`/workspaces/${wsId}/crm/calendar-slots`, {
      method: "POST",
      body: {
        kind: String(args.kind || "event"),
        title: String(args.title || "Slot"),
        recurrence: String(args.recurrence || "once"),
        date: args.date || null,
        end_date: args.endDate || null,
        all_day: Boolean(args.allDay),
        days_of_week: args.daysOfWeek || null,
        until_date: args.untilDate || null,
        start_time: String(args.startTime || "09:00"),
        end_time: String(args.endTime || "10:00"),
        capacity: args.capacity ?? null,
        booking_page_id: args.bookingPageId || null,
        catalog_item_id: args.catalogItemId || null,
        price: args.price ?? null,
        currency: String(args.currency || "IDR"),
        auto_tag: args.autoTag || null,
        status: String(args.status || "active"),
      },
    });
    return extractId(res);
  }
  if (rpcKey === "crm_bookings:deleteCalendarSlot") {
    const id = args.slotId || args.id;
    if (id) {
      await fastapiFetch(`/crm/calendar-slots/${id}`, { method: "DELETE" });
      return true;
    }
  }
  if (rpcKey === "crm_bookings:createManualBooking" && wsId) {
    const res = await fastapiFetch(`/workspaces/${wsId}/crm/bookings`, {
      method: "POST",
      body: {
        booking_page_id: args.bookingPageId || null,
        calendar_slot_id: args.calendarSlotId || null,
        customer_name: String(args.customerName || "Customer"),
        customer_phone: args.customerPhone || null,
        customer_email: args.customerEmail || null,
        start_at: String(args.startAt || new Date().toISOString()),
        end_at: args.endAt || null,
        duration_minutes: Number(args.durationMinutes || 30),
        notes: args.notes || null,
        deal_amount: args.dealAmount ?? null,
        currency: String(args.currency || "IDR"),
      },
    });
    return extractId(res);
  }
  if (
    rpcKey === "crm_bookings:updateBookingStatus" ||
    rpcKey === "crm_bookings:rescheduleBooking" ||
    rpcKey === "crm_bookings:toggleBookingCheckIn"
  ) {
    const id = args.bookingId || args.id;
    if (id) {
      const res = await fastapiFetch(`/crm/bookings/${id}`, {
        method: "PATCH",
        body: cleanBody({
          status: args.status,
          checked_in: args.checkedIn,
          start_at: args.startAt,
          end_at: args.endAt,
          notes: args.notes,
        }),
      });
      return toDoc(res);
    }
  }
  if (rpcKey === "crm_bookings:deleteBooking") {
    const id = args.bookingId || args.id;
    if (id) {
      await fastapiFetch(`/crm/bookings/${id}`, { method: "DELETE" });
      return true;
    }
  }
  if (rpcKey === "crm_bookings:createPublicBooking" && args.slug) {
    const res = await fastapiFetch(`/public/booking/${encodeURIComponent(args.slug)}/book`, {
      method: "POST",
      body: {
        customer_name: String(args.customerName || "Guest"),
        customer_phone: args.customerPhone || null,
        customer_email: args.customerEmail || null,
        start_at: String(args.startAt || new Date().toISOString()),
        end_at: args.endAt || null,
        calendar_slot_id: args.calendarSlotId || null,
        notes: args.notes || null,
      },
    });
    return toDoc(res);
  }
  if (rpcKey === "chatbots:upsertChatbot") {
    const id = args.chatbotId || args.id;
    if (id) {
      const res = await fastapiFetch(`/crm/chatbots/${id}`, {
        method: "PATCH",
        body: cleanBody({
          name: args.name,
          status: args.status,
          welcome_message: args.welcomeMessage,
          proactive_greeting: args.proactiveGreeting,
          starter_prompts: args.starterPrompts,
          lead_capture_enabled: args.leadCaptureEnabled,
          whatsapp_handoff_phone: args.whatsappHandoffPhone,
          design: args.design,
        }),
      });
      return extractId(res);
    }
    if (wsId) {
      const res = await fastapiFetch(`/workspaces/${wsId}/crm/chatbots`, {
        method: "POST",
        body: cleanBody({
          name: String(args.name || "AI Chatbot"),
          slug: String(args.slug || `chat-${Date.now()}`),
          status: String(args.status || "active"),
          welcome_message: String(args.welcomeMessage || "Hello! How can I help?"),
          proactive_greeting: args.proactiveGreeting || null,
          starter_prompts: Array.isArray(args.starterPrompts) ? args.starterPrompts : [],
          lead_capture_enabled: args.leadCaptureEnabled ?? true,
          whatsapp_handoff_phone: args.whatsappHandoffPhone || null,
          design: args.design,
        }),
      });
      return extractId(res);
    }
  }
  if (rpcKey === "chatbots:deleteChatbot") {
    const id = args.chatbotId || args.id;
    if (id) {
      await fastapiFetch(`/crm/chatbots/${id}`, { method: "DELETE" });
      return true;
    }
  }
  if (rpcKey === "chatbots:capturePublicChatbotLead" && args.slug) {
    const res = await fastapiFetch(`/public/chatbot/${encodeURIComponent(args.slug)}/lead`, {
      method: "POST",
      body: {
        session_token: String(args.sessionToken || ""),
        name: String(args.name || "Lead"),
        email: args.email || null,
        phone: args.phone || null,
        notes: args.notes || null,
      },
    });
    return toDoc(res);
  }
  if (rpcKey === "chatbots:sendPublicChatbotMessage" && args.slug) {
    const res = await fastapiFetch(`/public/chatbot/${encodeURIComponent(args.slug)}/message`, {
      method: "POST",
      body: {
        session_token: String(args.sessionToken || ""),
        message: String(args.message || ""),
        visitor_name: args.visitorName || null,
        visitor_phone: args.visitorPhone || null,
        visitor_email: args.visitorEmail || null,
      },
    });
    return toDoc(res);
  }

  // ---------------- Tickets & Support (crm_tickets_support.py) ----------------
  if (rpcKey === "crm_tickets:createTicket" && wsId) {
    const res = await fastapiFetch(`/workspaces/${wsId}/crm/tickets`, {
      method: "POST",
      body: {
        contact_id: String(args.contactId || ""),
        title: String(args.title || "Support Ticket"),
        description: args.description || null,
        priority: String(args.priority || "medium"),
        category: String(args.category || "general"),
        stage: String(args.stage || "new"),
        source: String(args.source || "manual"),
        requires_human_review: Boolean(args.requiresHumanReview),
        review_reason: args.reviewReason || null,
      },
    });
    return extractId(res);
  }
  if (
    (rpcKey === "crm_tickets:updateTicket" ||
      rpcKey === "crm_tickets:moveTicketStage" ||
      rpcKey === "crm_tickets:approveHumanReview") &&
    args.ticketId
  ) {
    const res = await fastapiFetch(`/crm/tickets/${args.ticketId}`, {
      method: "PATCH",
      body: cleanBody({
        stage: args.stage ?? args.toStage,
        priority: args.priority,
        category: args.category,
        title: args.title,
        description: args.description,
        resolution_summary: args.resolutionSummary,
        mark_reviewed: rpcKey === "crm_tickets:approveHumanReview" ? true : args.markReviewed,
      }),
    });
    return toDoc(res);
  }
  if (rpcKey === "crm_tickets:deleteTicket" && args.ticketId) {
    await fastapiFetch(`/crm/tickets/${args.ticketId}`, { method: "DELETE" });
    return true;
  }
  if (rpcKey === "support_feedback:appendEntry") {
    const res = await fastapiFetch("/support/feedback/append", {
      method: "POST",
      body: {
        kind: String(args.kind || "bug"),
        title: String(args.title || "Feedback"),
        summary: String(args.summary || ""),
        steps_or_context: args.stepsOrContext || null,
        severity: args.severity || null,
        page_path: args.pagePath || null,
        page_title: args.pageTitle || null,
        workspace_name: args.workspaceName || null,
      },
    });
    return toDoc(res);
  }
  if (rpcKey === "support_feedback:saveMyDocument") {
    const res = await fastapiFetch("/support/feedback", {
      method: "PUT",
      body: { content: String(args.content || "") },
    });
    return toDoc(res);
  }
  if (rpcKey === "support_feedback:archiveAndStartFresh") {
    const res = await fastapiFetch("/support/feedback/archive", {
      method: "POST",
      body: { title: args.title || null },
    });
    return toDoc(res);
  }
  if (rpcKey === "support_feedback:deleteArchive" && args.archiveId) {
    await fastapiFetch(`/support/feedback/archives/${args.archiveId}`, { method: "DELETE" });
    return true;
  }

  return UNHANDLED;
}
