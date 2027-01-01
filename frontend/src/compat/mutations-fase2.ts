/* eslint-disable @typescript-eslint/no-explicit-any */
import { fastapiFetch } from "./store.ts";
import { UNHANDLED, cleanBody, extractId, toDoc } from "./rpc-helpers.ts";

export async function dispatchFase2Mutation(
  rpcKey: string,
  args: Record<string, any>,
): Promise<any> {
  const wsId = args.workspaceId || "";

  // ---------------- Campaigns & Funnels (marketing.py) ----------------
  if (rpcKey === "campaign_funnels:launchFunnelCampaign" && wsId) {
    const res = await fastapiFetch<any>(`/workspaces/${wsId}/campaigns`, {
      method: "POST",
      body: {
        name: String(args.name || "New Campaign"),
        goal: args.goal || null,
        offer_summary: args.offerSummary || null,
        funnel_blueprint: args.blueprintKey || args.funnelBlueprint || "ig_wa_bridge",
        template_slug: args.templateSlug || null,
      },
    });
    const d = toDoc(res);
    return { ...d, roomId: d._id, campaignId: d._id };
  }
  if (
    rpcKey === "marketing:updateCampaignMetadata" ||
    rpcKey === "campaign_funnels:setCampaignLiveStatus" ||
    rpcKey === "campaign_funnels:updateMasterBrief"
  ) {
    const id = args.campaignId || args.roomId;
    if (id) {
      const res = await fastapiFetch(`/campaigns/${id}`, {
        method: "PATCH",
        body: cleanBody({
          name: args.name,
          goal: args.goal,
          offer_summary: args.offerSummary,
          status: args.status,
          master_brief: args.masterBrief,
        }),
      });
      return toDoc(res);
    }
  }
  if (
    rpcKey === "campaign_funnels:updateFunnelCard" ||
    rpcKey === "campaign_funnels:linkExistingAsset" ||
    rpcKey === "campaign_funnels:unlinkAssetFromCard" ||
    rpcKey === "campaign_funnels:markFunnelBriefSent" ||
    rpcKey === "campaign_funnels:attachAssetToSlot"
  ) {
    const id = args.campaignId || args.roomId;
    if (id) {
      const res = await fastapiFetch(`/campaigns/${id}/funnel-card`, {
        method: "PATCH",
        body: cleanBody({
          stage_id: String(args.stageId || "attract"),
          card_id: String(args.cardId || ""),
          status: rpcKey === "campaign_funnels:markFunnelBriefSent" ? "brief_sent" : args.status,
          owner: args.owner,
          hook: args.hook,
          cta: args.cta,
          linked_asset_id:
            rpcKey === "campaign_funnels:unlinkAssetFromCard" ? null : args.linkedAssetId ?? args.assetId,
          linked_asset_title: args.linkedAssetTitle ?? args.assetTitle,
          linked_asset_slug: args.linkedAssetSlug ?? args.assetSlug,
          external_url: args.externalUrl,
        }),
      });
      return toDoc(res);
    }
  }
  if (rpcKey === "marketing:saveDeliverableContent") {
    const id = args.campaignId || args.roomId;
    if (id) {
      const res = await fastapiFetch(`/campaigns/${id}/deliverables`, {
        method: "POST",
        body: {
          title: String(args.title || "Deliverable"),
          folder: String(args.folder || "general"),
          description: String(args.description ?? args.content ?? ""),
          status: String(args.status || "draft"),
        },
      });
      return toDoc(res);
    }
  }

  // ---------------- Checklist, Foundations, Strategy, Briefs (marketing.py) ----------------
  if (rpcKey === "growth_checklist:updateItem" && wsId) {
    const res = await fastapiFetch(`/workspaces/${wsId}/checklist`, {
      method: "PUT",
      body: {
        scope_key: args.scopeKey || "evergreen",
        item_id: String(args.itemId || ""),
        status: String(args.status || "done"),
        progress_pct: args.progressPct ?? null,
        note: args.note ?? null,
        link_url: args.linkUrl ?? null,
      },
    });
    return toDoc(res);
  }
  if (
    (rpcKey === "foundations:saveFoundationCard" || rpcKey === "foundations:setFoundationLive") &&
    wsId
  ) {
    const res = await fastapiFetch(`/workspaces/${wsId}/foundations`, {
      method: "PUT",
      body: {
        stage_id: String(args.stageId || "positioning"),
        card_key: String(args.cardKey || "core"),
        content: String(args.content ?? ""),
        status: String(args.status || (rpcKey === "foundations:setFoundationLive" ? "live" : "draft")),
      },
    });
    return toDoc(res);
  }
  if (rpcKey === "foundations:setFoundationCardSynced" && wsId && args.stageId) {
    const res = await fastapiFetch(`/workspaces/${wsId}/foundations/${args.stageId}/sync-playbook`, {
      method: "POST",
    });
    return toDoc(res);
  }
  if (rpcKey === "strategy_report:startReportScan" && wsId) {
    const res = await fastapiFetch(`/workspaces/${wsId}/strategy-report`, {
      method: "PUT",
      body: cleanBody({
        source_website_url: args.websiteUrl || null,
        source_social_handle: args.socialHandle || null,
        quick_answers: args.quickAnswers || null,
        status: "ready",
      }),
    });
    return toDoc(res);
  }
  if (rpcKey === "strategy_sessions:launchFromTemplate" && wsId) {
    const res = await fastapiFetch(`/workspaces/${wsId}/strategy-sessions`, {
      method: "POST",
      body: {
        template_slug: args.templateSlug || null,
        title: args.title || "Strategy Session",
        summary: args.summary || null,
        cycle_stage: args.cycleStage || "planning",
        scope: args.scope || "company",
      },
    });
    return extractId(res);
  }
  if (
    (rpcKey === "strategy_sessions:saveSessionCard" ||
      rpcKey === "strategy_sessions:updateSessionMetadata" ||
      rpcKey === "strategy_sessions:setSessionSynced" ||
      rpcKey === "strategy_sessions:updateSessionSchedule") &&
    args.sessionId
  ) {
    const res = await fastapiFetch(`/strategy-sessions/${args.sessionId}`, {
      method: "PATCH",
      body: cleanBody({
        title: args.title,
        status: args.status,
        groups: args.groups,
      }),
    });
    return toDoc(res);
  }
  if (rpcKey === "strategy_sessions:deleteSession" && args.sessionId) {
    await fastapiFetch(`/strategy-sessions/${args.sessionId}`, { method: "DELETE" });
    return true;
  }
  if (rpcKey === "strategy_sessions:saveSessionAsTemplate" && wsId) {
    const res = await fastapiFetch(`/workspaces/${wsId}/strategy-templates`, {
      method: "POST",
      body: {
        title: String(args.title || "Strategy Template"),
        summary: String(args.summary || ""),
        cycle_stage: String(args.cycleStage || "planning"),
        scope: String(args.scope || "company"),
        schedule: String(args.schedule || "quarterly"),
        groups: Array.isArray(args.groups) ? args.groups : [],
      },
    });
    return extractId(res);
  }
  if (
    (rpcKey === "strategy_references:addFileReference" ||
      rpcKey === "strategy_references:addWebsiteReference") &&
    wsId
  ) {
    const res = await fastapiFetch(`/workspaces/${wsId}/strategy-references`, {
      method: "POST",
      body: {
        kind: rpcKey.includes("File") ? "file" : "website",
        title: String(args.title || args.url || args.fileName || "Reference"),
        source_url: args.url || args.sourceUrl || null,
        file_name: args.fileName || null,
        content: String(args.content || ""),
      },
    });
    return extractId(res);
  }
  if (rpcKey === "strategy_references:deleteReference") {
    const id = args.referenceId || args.refId;
    if (id) {
      await fastapiFetch(`/strategy-references/${id}`, { method: "DELETE" });
      return true;
    }
  }
  if (rpcKey === "marketing_briefs:launchFromTemplate" && wsId) {
    const res = await fastapiFetch(`/workspaces/${wsId}/briefs`, {
      method: "POST",
      body: {
        brief_type: String(args.briefType || "campaign"),
        template_slug: args.templateSlug || null,
        title: String(args.title || "Marketing Brief"),
        goal_prompt: String(args.goalPrompt || ""),
        target_audience: args.targetAudience || null,
        tone_override: args.toneOverride || null,
        source_session_id: args.sourceSessionId || null,
      },
    });
    return extractId(res);
  }
  if (
    (rpcKey === "marketing_briefs:saveBriefCard" ||
      rpcKey === "marketing_briefs:setBriefStatus" ||
      rpcKey === "marketing_briefs:updateBriefMetadata") &&
    args.briefId
  ) {
    const res = await fastapiFetch(`/briefs/${args.briefId}`, {
      method: "PATCH",
      body: cleanBody({
        title: args.title,
        status: args.status,
        goal_prompt: args.goalPrompt,
        target_audience: args.targetAudience,
        groups: args.groups,
        content: args.content,
      }),
    });
    return toDoc(res);
  }
  if (rpcKey === "marketing_briefs:deleteBrief" && args.briefId) {
    await fastapiFetch(`/briefs/${args.briefId}`, { method: "DELETE" });
    return true;
  }
  if (rpcKey === "marketing_briefs:saveBriefAsTemplate" && wsId) {
    const res = await fastapiFetch(`/workspaces/${wsId}/brief-templates`, {
      method: "POST",
      body: {
        title: String(args.title || "Brief Template"),
        summary: String(args.summary || ""),
        brief_type: String(args.briefType || "campaign"),
        groups: Array.isArray(args.groups) ? args.groups : [],
      },
    });
    return extractId(res);
  }
  if (rpcKey === "marketing_briefs:deleteBriefTemplate" && args.templateId) {
    await fastapiFetch(`/brief-templates/${args.templateId}`, { method: "DELETE" });
    return true;
  }
  if (rpcKey === "marketing_advisor:refreshBriefing" && wsId) {
    const res = await fastapiFetch(`/workspaces/${wsId}/recommendations/scan`, {
      method: "POST",
    });
    return toDoc(res);
  }
  if (rpcKey === "marketing_advisor:dismissRecommendation") {
    const id = args.recommendationId || args.recId;
    if (id) {
      await fastapiFetch(`/recommendations/${id}`, {
        method: "PATCH",
        body: { status: "dismissed" },
      });
      return true;
    }
  }
  if (rpcKey === "business_scan:scanBusiness" && wsId) {
    const res = await fastapiFetch(`/workspaces/${wsId}/blueprints`, {
      method: "POST",
      body: {
        source_summary: String(args.websiteUrl || args.ownerPrompt || "Workspace scan"),
        blueprint_json: JSON.stringify(args),
      },
    });
    return toDoc(res);
  }
  if (rpcKey === "business_scan:applyWorkspaceBlueprint") {
    if (args.workspaceId && args.blueprint) {
      const res = await fastapiFetch<any>(
        `/workspaces/${encodeURIComponent(String(args.workspaceId))}/blueprints/apply-payload`,
        {
          method: "POST",
          body: {
            blueprintId: args.blueprintId || undefined,
            blueprint: args.blueprint,
            sections: args.sections || undefined,
            businessTypeLabel: args.businessTypeLabel || undefined,
            transitionToTour: Boolean(args.transitionToTour),
          },
        },
      );
      return { strategyReportQueued: false, ...toDoc(res) };
    }
    const id = args.blueprintId || args.bpId;
    if (id) {
      const res = await fastapiFetch(`/blueprints/${id}/apply`, { method: "POST" });
      return { strategyReportQueued: false, ...toDoc(res) };
    }
  }

  // ---------------- Creative: Social & Landing Pages (creative.py) ----------------
  if (rpcKey === "social:upsertSocialPost") {
    const id = args.postId || args.id;
    if (id) {
      const res = await fastapiFetch(`/social/posts/${id}`, {
        method: "PATCH",
        body: cleanBody({
          title: args.title,
          platform: args.platform,
          status: args.status,
          scheduled_at: args.scheduledAt,
          caption: args.caption,
          hashtags: args.hashtags,
          review_note: args.reviewNote,
          content_pillar: args.contentPillar,
        }),
      });
      return extractId(res);
    }
    if (wsId) {
      const res = await fastapiFetch(`/workspaces/${wsId}/social/posts`, {
        method: "POST",
        body: {
          title: String(args.title || "New Post"),
          platform: String(args.platform || "instagram"),
          format: String(args.format || "carousel"),
          status: String(args.status || "draft"),
          scheduled_at: args.scheduledAt || null,
          caption: String(args.caption || ""),
          hashtags: Array.isArray(args.hashtags) ? args.hashtags : [],
          content_pillar: args.contentPillar || null,
          aspect_ratio: String(args.aspectRatio || "4:5"),
          campaign_id: args.campaignId || null,
          brand_handle: args.brandHandle || null,
          slides: Array.isArray(args.slides) ? args.slides : [],
        },
      });
      return extractId(res);
    }
  }
  if ((rpcKey === "social:updatePostSchedule" || rpcKey === "social:savePostResults") && args.postId) {
    const res = await fastapiFetch(`/social/posts/${args.postId}`, {
      method: "PATCH",
      body: cleanBody({
        scheduled_at: args.scheduledAt,
        status: args.status,
        review_note: args.reviewNote,
      }),
    });
    return toDoc(res);
  }
  if (rpcKey === "social:deleteSocialPost" && args.postId) {
    await fastapiFetch(`/social/posts/${args.postId}`, { method: "DELETE" });
    return true;
  }
  if (rpcKey === "social:savePostingPlan" && wsId) {
    const res = await fastapiFetch(`/workspaces/${wsId}/social/plan`, {
      method: "PUT",
      body: {
        timezone: String(args.timezone || "Asia/Jakarta"),
        weekly_targets: args.weeklyTargets || {},
        pillar_mix: args.pillarMix || {},
        preferred_hours: args.preferredHours || null,
      },
    });
    return toDoc(res);
  }
  if (rpcKey === "social:saveCustomTemplate" && wsId) {
    const res = await fastapiFetch(`/workspaces/${wsId}/social/custom-templates`, {
      method: "POST",
      body: {
        name: String(args.name || "Custom Template"),
        category: String(args.category || "promo"),
        aspect_ratio: String(args.aspectRatio || "4:5"),
        default_background_color: String(args.defaultBackgroundColor || "#111827"),
        default_text_color: String(args.defaultTextColor || "#ffffff"),
        default_accent_color: String(args.defaultAccentColor || "#2563eb"),
      },
    });
    return extractId(res);
  }
  if (rpcKey === "social:saveStyleReference" && wsId) {
    const res = await fastapiFetch(`/workspaces/${wsId}/social/style-references`, {
      method: "POST",
      body: {
        name: String(args.name || "Style Reference"),
        source_type: String(args.sourceType || "manual"),
        source_url: args.sourceUrl || null,
        palette: args.palette || {},
        vibe: String(args.vibe || "clean"),
        typography_style: String(args.typographyStyle || "sans"),
        layout_notes: String(args.layoutNotes || ""),
      },
    });
    return extractId(res);
  }
  if (rpcKey === "social_review:createReviewLink" && wsId) {
    const res = await fastapiFetch(`/workspaces/${wsId}/social/review-links`, {
      method: "POST",
      body: {
        title: String(args.title || "Content Calendar Review"),
        campaign_id: args.campaignId || null,
        start_date: args.startDate || null,
        end_date: args.endDate || null,
        include_ideas: Boolean(args.includeIdeas),
        expiry_days: Number(args.expiryDays || 7),
      },
    });
    return toDoc(res);
  }
  if (
    (rpcKey === "social_review:revokeReviewLink" || rpcKey === "social_review:deleteReviewLink") &&
    args.linkId
  ) {
    await fastapiFetch(`/social/review-links/${args.linkId}/revoke`, { method: "POST" });
    return true;
  }
  if (rpcKey === "social_review:submitPublicReviewDecision" && args.token && args.postId) {
    const res = await fastapiFetch(
      `/public/calendar-review/${encodeURIComponent(args.token)}/posts/${args.postId}/review`,
      {
        method: "POST",
        body: {
          reviewer_name: String(args.reviewerName || "Reviewer"),
          decision: args.decision === "request_changes" ? "request_changes" : "approve",
          note: args.note || null,
        },
      },
    );
    return toDoc(res);
  }
  if (rpcKey === "landing_pages:upsertLandingPage") {
    const id = args.pageId || args.id;
    if (id) {
      const res = await fastapiFetch(`/landing-pages/${id}`, {
        method: "PATCH",
        body: cleanBody({
          title: args.title,
          html_content: args.htmlContent,
          css_content: args.cssContent,
          google_fonts: args.googleFonts,
          accent_color: args.accentColor,
          seo_title: args.seoTitle,
          seo_description: args.seoDescription,
        }),
      });
      if (args.status === "published" || args.publish) {
        await fastapiFetch(`/landing-pages/${id}/publish`, { method: "POST" });
      }
      return extractId(res);
    }
    if (wsId) {
      const res = await fastapiFetch(`/workspaces/${wsId}/landing-pages`, {
        method: "POST",
        body: {
          title: String(args.title || "Landing Page"),
          slug: args.slug || null,
          html_content: String(args.htmlContent || "<h1>Landing Page</h1>"),
          css_content: String(args.cssContent || ""),
          google_fonts: Array.isArray(args.googleFonts) ? args.googleFonts : [],
          accent_color: String(args.accentColor || "#2563eb"),
          seo_title: args.seoTitle || null,
          seo_description: args.seoDescription || null,
          reference_url: args.referenceUrl || null,
          campaign_id: args.campaignId || null,
        },
      });
      return extractId(res);
    }
  }
  if (rpcKey === "landing_pages:unpublishLandingPage" && args.pageId) {
    await fastapiFetch(`/landing-pages/${args.pageId}`, { method: "PATCH", body: {} });
    return true;
  }
  if (rpcKey === "landing_pages:deleteLandingPage" && args.pageId) {
    await fastapiFetch(`/landing-pages/${args.pageId}`, { method: "DELETE" });
    return true;
  }

  // ---------------- Documents & Approvals (documents.py) ----------------
  if (rpcKey === "documents:saveBrandVoice" && wsId) {
    const res = await fastapiFetch(`/workspaces/${wsId}/brand-kit`, {
      method: "PUT",
      body: {
        company_name: String(args.companyName || "Workspace"),
        accent_color: String(args.accentColor || "#2563eb"),
        brand_voice_tone: String(args.brandVoiceTone || "professional"),
        brand_voice_notes: String(args.brandVoiceNotes || ""),
      },
    });
    return toDoc(res);
  }
  if (
    (rpcKey === "documents:upsertDocTemplate" || rpcKey === "documents:saveDocTemplateDesign") &&
    wsId
  ) {
    const res = await fastapiFetch(`/workspaces/${wsId}/doc-templates`, {
      method: "POST",
      body: {
        kind: String(args.kind || "quotation"),
        name: String(args.name || "Standard Template"),
        prefix: args.prefix || null,
        currency: String(args.currency || "IDR"),
        tax_rate: Number(args.taxRate || 0),
        validity_days: Number(args.validityDays || 14),
        header_title: args.headerTitle || null,
        intro_text: String(args.introText || ""),
        terms_text: String(args.termsText || ""),
        footer_note: String(args.footerNote || ""),
        cover_message_template: String(args.coverMessageTemplate || ""),
        is_default: Boolean(args.isDefault),
        design_html: args.designHtml || null,
        design_css: args.designCss || null,
        design_google_fonts: Array.isArray(args.designGoogleFonts) ? args.designGoogleFonts : [],
        layout_preset: String(args.layoutPreset || "classic"),
        sample_merge_values: Array.isArray(args.sampleMergeValues) ? args.sampleMergeValues : [],
      },
    });
    return extractId(res);
  }
  if (rpcKey === "documents:publishDocTemplateDesign" && args.templateId) {
    await fastapiFetch(`/doc-templates/${args.templateId}/publish`, { method: "POST" });
    return true;
  }
  if (rpcKey === "documents:createBusinessDocument" && wsId) {
    const res = await fastapiFetch(`/workspaces/${wsId}/documents`, {
      method: "POST",
      body: {
        kind: String(args.kind || "quotation"),
        template_id: args.templateId || null,
        customer_name: String(args.customerName || "Customer"),
        customer_phone: args.customerPhone || null,
        customer_email: args.customerEmail || null,
        customer_company: args.customerCompany || null,
        title: String(args.title || "Document"),
        items: Array.isArray(args.items) ? args.items : [],
        body_text: args.bodyText || null,
        currency: String(args.currency || "IDR"),
        discount: Number(args.discount || 0),
        tax_rate: Number(args.taxRate || 0),
        validity_days: Number(args.validityDays || 14),
      },
    });
    return extractId(res);
  }
  if (rpcKey === "documents:deleteBusinessDocument") {
    const id = args.documentId || args.docId;
    if (id) {
      await fastapiFetch(`/documents/${id}`, { method: "DELETE" });
      return true;
    }
  }
  if (rpcKey === "documents:approveAndSendQueueItem") {
    const id = args.queueItemId || args.approvalId;
    if (id) {
      await fastapiFetch(`/approvals/${id}/decide`, {
        method: "POST",
        body: { decision: "approve" },
      });
      return true;
    }
  }
  if (rpcKey === "documents:rejectQueueItem") {
    const id = args.queueItemId || args.approvalId;
    if (id) {
      await fastapiFetch(`/approvals/${id}/decide`, {
        method: "POST",
        body: { decision: "reject", rejection_reason: args.rejectionReason || null },
      });
      return true;
    }
  }
  if (rpcKey === "action_inbox:resolveItem") {
    const id = args.itemId || args.approvalId;
    if (id) {
      const reject = args.decision === "reject" || args.action === "reject";
      await fastapiFetch(`/approvals/${id}/decide`, {
        method: "POST",
        body: {
          decision: reject ? "reject" : "approve",
          rejection_reason: args.rejectionReason || null,
        },
      });
      return true;
    }
  }

  return UNHANDLED;
}
