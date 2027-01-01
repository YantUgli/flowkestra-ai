/* eslint-disable @typescript-eslint/no-explicit-any */
import { fastapiFetch } from "./store.ts";
import { UNHANDLED, cleanBody, extractId, toDoc } from "./rpc-helpers.ts";

export async function dispatchFase1Mutation(
  rpcKey: string,
  args: Record<string, any>,
): Promise<any> {
  const wsId = args.workspaceId || "";

  // ---------------- Users (auth.py) ----------------
  if (rpcKey === "users:setDisplayName") {
    const res = await fastapiFetch("/users/me/display-name", {
      method: "PATCH",
      body: { name: String(args.name || "") },
    });
    return toDoc(res);
  }
  if (rpcKey === "users:requestEmailChange") {
    const res = await fastapiFetch("/users/me/email-change/request", {
      method: "POST",
      body: { new_email: String(args.newEmail || "") },
    });
    return toDoc(res);
  }
  if (rpcKey === "users:confirmEmailChange") {
    const res = await fastapiFetch("/users/me/email-change/confirm", {
      method: "POST",
      body: { code: String(args.code || "") },
    });
    return toDoc(res);
  }
  if (rpcKey === "users:updateSettings") {
    const res = await fastapiFetch("/users/me/settings", {
      method: "PATCH",
      body: cleanBody({
        display_name: args.displayName,
        timezone: args.timezone,
        language: args.language,
        density: args.density,
        avatar_color: args.avatarColor,
        notifications: args.notifications,
        adapt_to_personal_style: args.adaptToPersonalStyle,
      }),
    });
    return toDoc(res);
  }
  if (rpcKey === "knowledge:setAdaptToPersonalStyle") {
    const res = await fastapiFetch("/users/me/settings", {
      method: "PATCH",
      body: {
        adapt_to_personal_style: Boolean(
          args.adaptToPersonalStyle ?? args.adapt ?? args.enabled,
        ),
      },
    });
    return toDoc(res);
  }

  // ---------------- Workspaces (workspaces.py) ----------------
  if (rpcKey === "workspaces:create") {
    const created = await fastapiFetch("/workspaces", {
      method: "POST",
      body: {
        name: String(args.name || "New Workspace"),
        industry: args.industry ?? null,
        customer_type: args.customerType || "b2c",
      },
    });
    return extractId(created);
  }
  if ((rpcKey === "workspaces:update" || rpcKey === "workspaces:updateProfile") && wsId) {
    const res = await fastapiFetch(`/workspaces/${wsId}`, {
      method: "PATCH",
      body: cleanBody({
        name: args.name,
        industry: args.industry,
        customer_type: args.customerType,
        tab_labels: args.tabLabels,
      }),
    });
    return toDoc(res);
  }
  if (rpcKey === "workspaces:remove" && wsId) {
    await fastapiFetch(`/workspaces/${wsId}`, { method: "DELETE" });
    return true;
  }
  if (rpcKey === "workspaces:saveDefaults" && wsId) {
    await fastapiFetch(`/workspaces/${wsId}/settings`, {
      method: "PATCH",
      body: cleanBody({
        default_model: args.defaultModel,
        default_max_runs_per_day: args.defaultMaxRunsPerDay,
        default_max_steps_per_run: args.defaultMaxStepsPerRun,
        billing_company_name: args.billingCompanyName,
        billing_email: args.billingEmail,
        billing_tax_id: args.billingTaxId,
        billing_address: args.billingAddress,
        business_whatsapp: args.businessWhatsapp,
      }),
    });
    return true;
  }
  if (rpcKey === "workspaces:updateBusinessIdentity" && wsId) {
    const bizName = String(args.businessName || args.name || "Workspace");
    const calls: Promise<any>[] = [
      fastapiFetch(`/workspaces/${wsId}`, {
        method: "PATCH",
        body: cleanBody({
          name: bizName,
          industry: args.industry,
          customer_type: args.customerType,
        }),
      }),
      fastapiFetch(`/workspaces/${wsId}/brand-kit`, {
        method: "PUT",
        body: {
          company_name: bizName,
          tagline: args.tagline ?? null,
          logo_url: args.logoLightUrl || args.logoUrl || null,
          address: args.address ?? null,
          phone: args.businessWhatsapp ?? null,
          email: args.businessEmail ?? null,
          website: args.website ?? null,
          tax_id: args.taxId ?? null,
          bank_details: args.bankDetails ?? null,
          signature_name: args.signatureName ?? null,
          signature_title: args.signatureTitle ?? null,
          accent_color: args.accentColor || "#2563eb",
          brand_voice_tone: args.brandVoiceTone || "professional",
          brand_voice_notes: args.brandVoiceNotes ?? null,
        },
      }),
      fastapiFetch(`/workspaces/${wsId}/settings`, {
        method: "PATCH",
        body: cleanBody({
          business_whatsapp: args.businessWhatsapp,
          billing_email: args.billingEmail,
        }),
      }),
    ];
    if (args.defaultCurrency) {
      calls.push(
        fastapiFetch(`/workspaces/${wsId}/crm/settings`, {
          method: "PATCH",
          body: { default_currency: String(args.defaultCurrency) },
        }),
      );
    }
    await Promise.all(calls);
    return true;
  }
  if (rpcKey === "billing:updateBillingProfile" && wsId) {
    await fastapiFetch(`/workspaces/${wsId}/settings`, {
      method: "PATCH",
      body: cleanBody({
        billing_company_name: args.billingCompanyName,
        billing_email: args.billingEmail,
        billing_tax_id: args.billingTaxId,
        billing_address: args.billingAddress,
      }),
    });
    return true;
  }
  if (rpcKey === "workspaces:setModuleEnabled" && wsId) {
    await fastapiFetch(`/workspaces/${wsId}/modules/toggle`, {
      method: "POST",
      body: { module_key: args.moduleKey, enabled: Boolean(args.enabled) },
    });
    return true;
  }
  if (rpcKey === "workspaces:setTabEnabled" && wsId) {
    await fastapiFetch(`/workspaces/${wsId}/tabs/toggle`, {
      method: "POST",
      body: {
        module_key: args.moduleKey,
        tab_key: args.tabKey,
        enabled: Boolean(args.enabled),
      },
    });
    return true;
  }
  if (rpcKey === "workspaces:applyModulePreset" && wsId) {
    await fastapiFetch(`/workspaces/${wsId}/modules/preset`, {
      method: "POST",
      body: { preset_key: args.presetKey },
    });
    return true;
  }
  if (
    (rpcKey === "workspaces:dismissAreaGuide" || rpcKey === "workspaces:markAreaGuideDismissed") &&
    wsId
  ) {
    await fastapiFetch(`/workspaces/${wsId}/guides/dismiss`, {
      method: "POST",
      body: { area_key: args.areaKey },
    });
    return true;
  }

  // ---------------- Members (members.py) ----------------
  if (rpcKey === "members:createInvite" && wsId) {
    const res = await fastapiFetch(`/workspaces/${wsId}/invites`, {
      method: "POST",
      body: { role: args.role || "member", email: args.email || null },
    });
    return toDoc(res);
  }
  if (rpcKey === "members:addByEmail" && wsId) {
    const res = await fastapiFetch(`/workspaces/${wsId}/members/add-by-email`, {
      method: "POST",
      body: { email: String(args.email || ""), role: args.role || "member" },
    });
    return toDoc(res);
  }
  if (rpcKey === "members:revokeInvite" && args.inviteId) {
    await fastapiFetch(`/invites/${args.inviteId}`, { method: "DELETE" });
    return true;
  }
  if (rpcKey === "members:acceptInvite" && args.token) {
    const res = await fastapiFetch(`/invites/${encodeURIComponent(args.token)}/accept`, {
      method: "POST",
    });
    return toDoc(res);
  }
  if (rpcKey === "members:updateRole" && wsId) {
    const memberId = args.userId || args.memberUserId;
    await fastapiFetch(`/workspaces/${wsId}/members/${memberId}/role`, {
      method: "PATCH",
      body: { role: args.role },
    });
    return true;
  }
  if (rpcKey === "members:remove" && wsId) {
    const memberId = args.userId || args.memberUserId;
    await fastapiFetch(`/workspaces/${wsId}/members/${memberId}`, { method: "DELETE" });
    return true;
  }
  if (rpcKey === "members:leave" && wsId) {
    await fastapiFetch(`/workspaces/${wsId}/leave`, { method: "POST" });
    return true;
  }
  if (rpcKey === "members:transferOwnership" && wsId) {
    await fastapiFetch(`/workspaces/${wsId}/transfer-ownership`, {
      method: "POST",
      body: { target_user_id: String(args.targetUserId || args.newOwnerUserId || "") },
    });
    return true;
  }
  if (rpcKey === "members:updatePhoneNumber" && wsId) {
    await fastapiFetch(`/workspaces/${wsId}/members/phone`, {
      method: "PATCH",
      body: {
        phone_number: String(args.phoneNumber || ""),
        user_id: args.userId || null,
      },
    });
    return true;
  }

  // ---------------- Knowledge & Memories (knowledge.py) ----------------
  if (rpcKey === "knowledge:saveSettings" && wsId) {
    const res = await fastapiFetch(`/workspaces/${wsId}/knowledge/settings`, {
      method: "PATCH",
      body: cleanBody({
        rag_enabled: args.ragEnabled,
        top_k: args.topK,
        memory_enabled: args.memoryEnabled,
        max_memories: args.maxMemories,
        review_days_decision: args.reviewDaysDecision,
        review_days_fact: args.reviewDaysFact,
        review_days_preference: args.reviewDaysPreference,
        auto_activate_confidence: args.autoActivateConfidence,
      }),
    });
    return toDoc(res);
  }
  if (rpcKey === "knowledge:addDoc" && wsId) {
    const res = await fastapiFetch(`/workspaces/${wsId}/knowledge/docs`, {
      method: "POST",
      body: {
        title: String(args.title || "Untitled"),
        content: String(args.content ?? args.body ?? ""),
        visibility: args.visibility || "all",
        access_scope: args.accessScope || "company",
        department: args.department || null,
        file_name: args.fileName || null,
        mime_type: args.mimeType || null,
      },
    });
    return extractId(res);
  }
  if (
    (rpcKey === "knowledge:setDocAccessScope" || rpcKey === "knowledge:setDocVisibility") &&
    args.docId
  ) {
    await fastapiFetch(`/knowledge/docs/${args.docId}/scope`, {
      method: "PATCH",
      body: cleanBody({
        visibility: args.visibility,
        access_scope: args.accessScope,
      }),
    });
    return true;
  }
  if (rpcKey === "knowledge:removeDoc" && args.docId) {
    await fastapiFetch(`/knowledge/docs/${args.docId}`, { method: "DELETE" });
    return true;
  }
  if (rpcKey === "knowledge:addCompanyMemory" && wsId) {
    const res = await fastapiFetch(`/workspaces/${wsId}/memories/company`, {
      method: "POST",
      body: {
        text: String(args.text || ""),
        kind: args.kind || "fact",
        rationale: args.rationale || null,
        alternatives: args.alternatives || null,
        valid_from: args.validFrom || null,
        valid_until: args.validUntil || null,
        confidence: args.confidence ?? null,
        access_scope: args.accessScope || "company",
        department: args.department || null,
        replaces: args.replaces || null,
        source_quote: args.sourceQuote || null,
      },
    });
    return extractId(res);
  }
  if (rpcKey === "knowledge:recheckCompanyMemory" && args.memoryId) {
    const res = await fastapiFetch(`/memories/company/${args.memoryId}/recheck`, {
      method: "POST",
    });
    return toDoc(res);
  }
  if (rpcKey === "knowledge:updateCompanyMemoryScope" && args.memoryId) {
    const res = await fastapiFetch(`/memories/company/${args.memoryId}/scope`, {
      method: "PATCH",
      body: { access_scope: args.accessScope || "company" },
    });
    return toDoc(res);
  }
  if (rpcKey === "knowledge:retractCompanyMemory" && args.memoryId) {
    const res = await fastapiFetch(`/memories/company/${args.memoryId}/retract`, {
      method: "POST",
      body: { reason: String(args.reason || "Retracted") },
    });
    return toDoc(res);
  }
  if (rpcKey === "knowledge:removeCompanyMemory" && args.memoryId) {
    await fastapiFetch(`/memories/company/${args.memoryId}`, { method: "DELETE" });
    return true;
  }
  if (rpcKey === "knowledge:addUserMemory" && wsId) {
    const res = await fastapiFetch(`/workspaces/${wsId}/memories/personal`, {
      method: "POST",
      body: {
        text: String(args.text || ""),
        kind: args.kind || "preference",
        valid_until: args.validUntil || null,
      },
    });
    return extractId(res);
  }
  if (rpcKey === "knowledge:removeUserMemory" && args.memoryId) {
    await fastapiFetch(`/memories/personal/${args.memoryId}`, { method: "DELETE" });
    return true;
  }
  if (rpcKey === "agent_files:addAgentDoc" && wsId && args.agentId) {
    const res = await fastapiFetch(`/workspaces/${wsId}/agents/${args.agentId}/docs`, {
      method: "POST",
      body: {
        title: String(args.title || "Agent Doc"),
        content: String(args.content ?? args.body ?? ""),
        visibility: args.visibility || "all",
        access_scope: args.accessScope || "company",
        department: args.department || null,
        file_name: args.fileName || null,
        mime_type: args.mimeType || null,
      },
    });
    return extractId(res);
  }
  if (rpcKey === "knowledge:reviewAgentMemory" && wsId && args.agentId && args.memoryId) {
    const res = await fastapiFetch(
      `/workspaces/${wsId}/agents/${args.agentId}/memories/${args.memoryId}/review`,
      {
        method: "POST",
        body: { action: args.action || "approve", reason: args.reason || null },
      },
    );
    return toDoc(res);
  }

  // ---------------- Rules (rules.py) ----------------
  if (rpcKey === "rules:create" && wsId) {
    const res = await fastapiFetch(`/workspaces/${wsId}/rules`, {
      method: "POST",
      body: {
        title: String(args.title || ""),
        text: String(args.text || ""),
        enabled: args.enabled ?? true,
      },
    });
    return extractId(res);
  }
  if (rpcKey === "rules:update" && args.ruleId) {
    const res = await fastapiFetch(`/rules/${args.ruleId}`, {
      method: "PATCH",
      body: {
        title: String(args.title || ""),
        text: String(args.text || ""),
        enabled: args.enabled ?? true,
      },
    });
    return toDoc(res);
  }
  if (rpcKey === "rules:setEnabled" && args.ruleId) {
    await fastapiFetch(`/rules/${args.ruleId}/enabled`, {
      method: "PATCH",
      body: { enabled: Boolean(args.enabled) },
    });
    return true;
  }
  if (rpcKey === "rules:remove" && args.ruleId) {
    await fastapiFetch(`/rules/${args.ruleId}`, { method: "DELETE" });
    return true;
  }

  // ---------------- SOPs (sops.py) ----------------
  if (rpcKey === "sops:create" && wsId) {
    const res = await fastapiFetch(`/workspaces/${wsId}/sops`, {
      method: "POST",
      body: {
        title: String(args.title || ""),
        department: args.department || null,
        status: args.status || "active",
        visibility: args.visibility || "all",
        body: String(args.body || ""),
      },
    });
    return extractId(res);
  }
  if (rpcKey === "sops:update" && args.sopId) {
    const res = await fastapiFetch(`/sops/${args.sopId}`, {
      method: "PATCH",
      body: {
        title: String(args.title || ""),
        department: args.department || null,
        status: args.status || "active",
        visibility: args.visibility || "all",
        body: String(args.body || ""),
      },
    });
    return toDoc(res);
  }
  if (rpcKey === "sops:setVisibility" && args.sopId) {
    await fastapiFetch(`/sops/${args.sopId}/visibility`, {
      method: "PATCH",
      body: { visibility: String(args.visibility || "all") },
    });
    return true;
  }
  if (rpcKey === "sops:remove" && args.sopId) {
    await fastapiFetch(`/sops/${args.sopId}`, { method: "DELETE" });
    return true;
  }

  // ---------------- Governance (governance.py) ----------------
  if (rpcKey === "governance:createCheck" && wsId) {
    const res = await fastapiFetch(`/workspaces/${wsId}/governance/checks`, {
      method: "POST",
      body: {
        agent_id: String(args.agentId || `gia_${wsId}`),
        question: String(args.question || ""),
        expected_keywords: Array.isArray(args.expectedKeywords) ? args.expectedKeywords : [],
        should_abstain: Boolean(args.shouldAbstain),
      },
    });
    return extractId(res);
  }
  if (rpcKey === "governance:runCheck" && args.checkId) {
    const res = await fastapiFetch(`/governance/checks/${args.checkId}/evaluate`, {
      method: "POST",
      body: { candidate_answer: String(args.candidateAnswer || "Based on our active SOPs.") },
    });
    return toDoc(res);
  }
  if (rpcKey === "governance:removeCheck" && args.checkId) {
    await fastapiFetch(`/governance/checks/${args.checkId}`, { method: "DELETE" });
    return true;
  }

  // ---------------- Notifications (notifications.py) ----------------
  if (rpcKey === "notifications:markRead" && args.notificationId) {
    await fastapiFetch(`/notifications/${args.notificationId}/read`, { method: "POST" });
    return true;
  }
  if (rpcKey === "notifications:markAllRead" && wsId) {
    await fastapiFetch(`/workspaces/${wsId}/notifications/read-all`, { method: "POST" });
    return true;
  }

  return UNHANDLED;
}
