import { api, internal } from "../../_generated/api";
import type { Id } from "../../_generated/dataModel";
import { auditLandingHtmlVisual } from "../../browser_actions";
import { sanitizeDesignCrmFormArgs } from "../crm_form_calc";
import { sanitizeDesignDocumentTemplateArgs } from "../document_studio_tools";
import {
  generateOpenAIImage,
  OPENAI_CAPABILITY_MODELS,
  resolveOpenAiKey,
} from "../gateway";
import {
  sanitizeDesignLandingPageArgsWithDiagnostics,
  sanitizeDesignSocialPostArgs,
  sanitizeDesignWebsiteChatbotArgs,
  sanitizeDesignWhatsappLinkArgs,
} from "../marketing_studio_tools";
import { logModelRoute } from "../openai_router";
import { isBoardAllowedForRoom } from "../project_context";
import { executeInspectReferenceWebsiteVisual } from "../web_tools";
import type { RoomToolDispatchResult, RoomToolHandlerContext } from "./types";

export async function handleBoardStudioTool(
  toolCtx: RoomToolHandlerContext,
  name: string,
  rawArguments: string,
): Promise<RoomToolDispatchResult> {
  const { ctx, messageId, boardContext, emitToolProgress } = toolCtx;

  if (name === "design_crm_form") {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawArguments) as Record<string, unknown>;
    } catch {
      return "Invalid JSON arguments for design_crm_form.";
    }
    const patch = sanitizeDesignCrmFormArgs(parsed);
    if (!patch) {
      return "No valid form fields or design properties were provided.";
    }
    await ctx.runMutation(internal.rooms.setDirectPush, {
      messageId,
      kind: "build_patch",
      targetTab: "crm-forms",
      title: patch.name ?? patch.title ?? "CRM Form Studio",
      content: JSON.stringify(patch),
    });
    return `Pushed live form/quote update to the Center Pane Studio (${patch.summary ?? Object.keys(patch).join(", ")}). The user can test it immediately and click Save Form or Undo.`;
  }

  if (name === "design_document_template") {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawArguments) as Record<string, unknown>;
    } catch {
      return "Invalid JSON arguments for design_document_template.";
    }
    const patch = sanitizeDesignDocumentTemplateArgs(parsed);
    if (!patch) {
      return "No valid document template properties were provided for design_document_template.";
    }
    await emitToolProgress("Updating Documents Studio...");
    await ctx.runMutation(internal.rooms.setDirectPush, {
      messageId,
      kind: "build_patch",
      targetTab: "crm-documents",
      title: patch.name ?? "Documents Studio",
      content: JSON.stringify(patch),
    });
    const summaryLabel =
      typeof patch.summary === "string"
        ? patch.summary
        : Object.keys(patch).join(", ");
    const editModes: string[] = [];
    if (patch.designHtml) editModes.push("full HTML");
    if (patch.designCss) editModes.push("full CSS");
    if (patch.findReplaceHtml?.length) {
      editModes.push(`${patch.findReplaceHtml.length} surgical HTML edit(s)`);
    }
    if (patch.findReplaceCss?.length) {
      editModes.push(`${patch.findReplaceCss.length} surgical CSS edit(s)`);
    }
    if (patch.cssAppend) editModes.push("CSS append");
    const modeNote = editModes.length > 0 ? ` [${editModes.join(", ")}]` : "";
    const brandNote = patch.applyBrandColors
      ? " Note: applyBrandColors=true synced --doc-accent back to the workspace Brand Kit color."
      : "";
    return `Sent live unsaved draft update to the Center Pane Documents Studio${modeNote} (${summaryLabel}).${brandNote} The preview verifies selectors/matches and warns the user immediately if anything did not match. Ask the user to check the preview and click Save Draft or Publish to Vault when happy.`;
  }

  if (
    name === "design_social_post" ||
    name === "design_website_chatbot" ||
    name === "design_whatsapp_link" ||
    name === "design_landing_page"
  ) {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawArguments) as Record<string, unknown>;
    } catch (err) {
      console.warn("[studio-tool] JSON parse failed", {
        name,
        length: rawArguments.length,
        error: err instanceof Error ? err.message : String(err),
        tail: rawArguments.slice(-140),
      });
      return `Could not parse ${name} arguments (${rawArguments.length} chars of invalid or truncated JSON). Keep htmlContent and cssContent concise with valid JSON (no unescaped quotes, control characters, or large inline SVGs), or build core sections first and append more via appendSectionHtml.`;
    }
    await emitToolProgress(`Updating ${name.replace(/^design_/, "").replace(/_/g, " ")}...`);
    let landingDiagnostics: { droppedDomMutations: number; droppedSelectors: string[] } | null =
      null;
    const targetMeta =
      name === "design_social_post"
        ? {
            targetTab: "crm-social" as const,
            defaultTitle: "Media Studio",
            patch: sanitizeDesignSocialPostArgs(parsed),
            saveHint: "Save Draft / Publish",
          }
        : name === "design_website_chatbot"
          ? {
              targetTab: "crm-chatbots" as const,
              defaultTitle: "AI Chatbot Studio",
              patch: sanitizeDesignWebsiteChatbotArgs(parsed),
              saveHint: "Save Chatbot",
            }
          : name === "design_landing_page"
            ? (() => {
                const diag = sanitizeDesignLandingPageArgsWithDiagnostics(parsed);
                landingDiagnostics = {
                  droppedDomMutations: diag.droppedDomMutations,
                  droppedSelectors: diag.droppedSelectors,
                };
                return {
                  targetTab: "crm-landing" as const,
                  defaultTitle: "Landing Page Studio",
                  patch: diag.patch,
                  saveHint: "Save / Publish",
                };
              })()
            : {
                targetTab: "crm-links" as const,
                defaultTitle: "WhatsApp Links & Widget Studio",
                patch: sanitizeDesignWhatsappLinkArgs(parsed),
                saveHint: "Save Link & Widget",
              };
    if (!targetMeta.patch) {
      const receivedKeys = Object.keys(parsed);
      console.warn("[studio-tool] empty sanitized patch", {
        name,
        keys: receivedKeys,
      });
      return name === "design_landing_page"
        ? `No valid properties survived validation for design_landing_page (received keys: ${receivedKeys.join(", ") || "none"}). Provide htmlContent + cssContent, cssAppend, domMutations, replaceSectionHtml, or appendSectionHtml.`
        : `No valid properties were provided for ${name} (received keys: ${receivedKeys.join(", ") || "none"}).`;
    }
    const summaryLabel =
      typeof targetMeta.patch.summary === "string"
        ? targetMeta.patch.summary
        : Object.keys(targetMeta.patch).join(", ");
    const patchTitle =
      "title" in targetMeta.patch && typeof targetMeta.patch.title === "string"
        ? targetMeta.patch.title
        : "name" in targetMeta.patch && typeof targetMeta.patch.name === "string"
          ? targetMeta.patch.name
          : targetMeta.defaultTitle;
    const serializedPatch =
      name === "design_landing_page" && boardContext.originatingLandingDraft
        ? JSON.stringify({
            ...targetMeta.patch,
            ...(boardContext.originatingLandingDraft.pageId
              ? { _targetPageId: boardContext.originatingLandingDraft.pageId }
              : {}),
            _returnPath: boardContext.originatingLandingDraft.returnPath,
            _targetTitle: boardContext.originatingLandingDraft.title,
          })
        : JSON.stringify(targetMeta.patch);
    await ctx.runMutation(internal.rooms.setDirectPush, {
      messageId,
      kind: "build_patch",
      targetTab: targetMeta.targetTab,
      title: patchTitle,
      content: serializedPatch,
    });
    if (
      name === "design_landing_page" &&
      "htmlContent" in targetMeta.patch &&
      typeof targetMeta.patch.htmlContent === "string" &&
      targetMeta.patch.htmlContent.trim().length > 0
    ) {
      const lpPatch = targetMeta.patch as {
        htmlContent: string;
        cssContent?: string;
        googleFonts?: string[];
      };
      const formSlugs = Array.from(
        new Set(
          Array.from(
            lpPatch.htmlContent.matchAll(/data-omni-form=(?:"([^"]+)"|'([^']+)')/gi),
          )
            .map((m) => (m[1] || m[2] || "").trim().toLowerCase().replace(/^\/?f\//, ""))
            .filter((s) => /^[a-z0-9][a-z0-9-]{1,79}$/.test(s)),
        ),
      ).slice(0, 8);
      const embeddedForms =
        formSlugs.length > 0
          ? await ctx
              .runQuery(api.crm_intake.getPublicLeadFormsBySlugs, { slugs: formSlugs })
              .catch(() => [])
          : [];
      const audit = await auditLandingHtmlVisual({
        html: lpPatch.htmlContent,
        css: lpPatch.cssContent,
        googleFonts: lpPatch.googleFonts,
        ...(embeddedForms.length > 0 ? { embeddedForms } : {}),
      });
      if (audit.ok) {
        const brokenNote =
          audit.brokenImages && audit.brokenImages.length > 0
            ? `brokenImages=${audit.brokenImages.length} (${audit.brokenImages.join(", ")})`
            : "brokenImages=0";
        const formAuditLines =
          audit.embeddedFormAudit && audit.embeddedFormAudit.length > 0
            ? `\nEmbedded Forms Audit (${audit.embeddedFormAudit.length}): ` +
              audit.embeddedFormAudit
                .map(
                  (f) =>
                    `slug="${f.slug}" [outcome=${f.hydrationOutcome}, status=${f.status}, fields=${f.fieldCount}, submitControl=${f.hasSubmitControl ? "yes" : "no"}]`,
                )
                .join("; ")
            : "";
        const auditSummary =
          `Applied live update directly to the Center Pane ${targetMeta.defaultTitle} (${summaryLabel}).\n` +
          `Self-Audit Telemetry: sections=${audit.sectionCount ?? 0}, height=${audit.docHeight ?? 0}px, horizontalOverflowPx=${audit.horizontalOverflowPx ?? 0}, images=${audit.imageCount ?? 0}, ${brokenNote}.${formAuditLines}\n` +
          `Inspect the rendered screenshots below carefully: if anything overlaps, clips, overflows horizontally, or lacks logo contrast, immediately polish with a surgical design_landing_page update.`;
        return {
          text: auditSummary,
          images: (audit.screenshots ?? []).slice(0, 4),
        };
      }
    }
    if (name === "design_landing_page") {
      const lpPatch = targetMeta.patch as {
        replaceSectionHtml?: { sectionId: string };
        appendSectionHtml?: { afterSectionId?: string };
        domMutations?: Array<{ selector: string }>;
        sectionLayoutOps?: Array<{ sectionId: string; columns?: string }>;
        cssAppend?: string;
        floatingWhatsappSlug?: string;
        floatingChatbotSlug?: string;
      };
      const appliedOps: string[] = [];
      if (lpPatch.replaceSectionHtml) {
        appliedOps.push(`replaceSectionHtml(sectionId="${lpPatch.replaceSectionHtml.sectionId}")`);
      }
      if (lpPatch.appendSectionHtml) {
        appliedOps.push(
          `appendSectionHtml${lpPatch.appendSectionHtml.afterSectionId ? `(after="${lpPatch.appendSectionHtml.afterSectionId}")` : ""}`,
        );
      }
      if (lpPatch.domMutations?.length) {
        const selList = lpPatch.domMutations.map((m) => `"${m.selector}"`).join(", ");
        appliedOps.push(`domMutations(${lpPatch.domMutations.length}: ${selList})`);
      }
      if (lpPatch.sectionLayoutOps?.length) {
        const secList = lpPatch.sectionLayoutOps
          .map((op) => `"${op.sectionId}"${op.columns ? `:${op.columns}` : ""}`)
          .join(", ");
        appliedOps.push(`sectionLayoutOps(${lpPatch.sectionLayoutOps.length}: ${secList})`);
      }
      if (lpPatch.cssAppend) {
        appliedOps.push(`cssAppend(${lpPatch.cssAppend.length} chars)`);
      }
      if (lpPatch.floatingWhatsappSlug !== undefined) {
        appliedOps.push(
          `floatingWhatsappSlug="${lpPatch.floatingWhatsappSlug || "off"}"`,
        );
      }
      if (lpPatch.floatingChatbotSlug !== undefined) {
        appliedOps.push(
          `floatingChatbotSlug="${lpPatch.floatingChatbotSlug || "off"}"`,
        );
      }
      const dropWarning =
        landingDiagnostics && landingDiagnostics.droppedDomMutations > 0
          ? `\nWARNING: ${landingDiagnostics.droppedDomMutations} domMutations were REJECTED during validation (${landingDiagnostics.droppedSelectors.join(", ") || "invalid selector or empty action"}). Do NOT claim rejected edits landed — retry with a valid CSS selector or replaceSectionHtml.`
          : "";
      return (
        `Sent surgical update to Center Pane Landing Page Studio (${summaryLabel}).\n` +
        `Queued operations: ${appliedOps.join(" + ") || summaryLabel}.${dropWarning}\n` +
        `Note: Surgical patches apply live in the user's Studio browser; only state changes you actually included in the queued operations above.`
      );
    }
    return `Applied live update directly to the Center Pane ${targetMeta.defaultTitle} (${summaryLabel}). The preview is updated right now (with 1-click Undo or ${targetMeta.saveHint}).`;
  }

  if (name === "edit_active_build") {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawArguments) as Record<string, unknown>;
    } catch {
      return "Invalid JSON arguments for edit_active_build.";
    }
    const patch: Record<string, unknown> = {};
    const clamp = (val: unknown) =>
      typeof val === "number" && Number.isFinite(val)
        ? Math.min(100, Math.max(0, Math.round(val)))
        : undefined;
    const readTags = (val: unknown) =>
      Array.isArray(val)
        ? val
            .filter((x): x is string => typeof x === "string")
            .map((s) => s.trim().slice(0, 40))
            .filter(Boolean)
            .slice(0, 12)
        : undefined;

    const formality = clamp(parsed.formality);
    const assertiveness = clamp(parsed.assertiveness);
    const empathy = clamp(parsed.empathy);
    if (formality !== undefined) patch.formality = formality;
    if (assertiveness !== undefined) patch.assertiveness = assertiveness;
    if (empathy !== undefined) patch.empathy = empathy;
    const addCadenceTags = readTags(parsed.addCadenceTags);
    const removeCadenceTags = readTags(parsed.removeCadenceTags);
    const cadenceTags = readTags(parsed.cadenceTags);
    if (addCadenceTags?.length) patch.addCadenceTags = addCadenceTags;
    if (removeCadenceTags?.length) patch.removeCadenceTags = removeCadenceTags;
    if (cadenceTags !== undefined) patch.cadenceTags = cadenceTags;
    if (typeof parsed.memory === "string") patch.memory = parsed.memory.trim().slice(0, 2000);
    if (typeof parsed.knowledgeBoundaries === "string") {
      patch.knowledgeBoundaries = parsed.knowledgeBoundaries.trim().slice(0, 2000);
    }
    if (Object.keys(patch).length === 0) {
      return "No valid Personality fields were provided; nothing was changed.";
    }
    await ctx.runMutation(internal.rooms.setDirectPush, {
      messageId,
      kind: "build_patch",
      targetTab: boardContext.buildTargetTab ?? "personality",
      title: "Personality",
      content: JSON.stringify(patch),
    });
    return `Applied live draft update to Personality (${Object.keys(patch).join(", ")}). Not saved or published.`;
  }

  if (name === "push_to_center_pane") {
    let parsed: { title?: unknown; content?: unknown };
    try {
      parsed = JSON.parse(rawArguments) as { title?: unknown; content?: unknown };
    } catch {
      return "Invalid JSON arguments for push_to_center_pane.";
    }
    const content =
      typeof parsed.content === "string" ? parsed.content.trim().slice(0, 30_000) : "";
    if (!content) return "Error: content cannot be empty.";
    const title =
      typeof parsed.title === "string"
        ? parsed.title.trim().slice(0, 120) || undefined
        : undefined;
    await ctx.runMutation(internal.rooms.setDirectPush, {
      messageId,
      title,
      content,
    });
    return "Pushed directly into the user's center pane.";
  }

  if (name === "present_on_board") {
    let parsed: { title?: string; kind?: string; content?: string };
    try {
      parsed = JSON.parse(rawArguments) as { title?: string; kind?: string; content?: string };
    } catch {
      return "Invalid JSON arguments for present_on_board.";
    }
    const content = (parsed.content ?? "").trim();
    if (!content) return "Error: content cannot be empty.";
    const kind = parsed.kind === "html" ? "html" : "markdown";
    const title = (parsed.title ?? "").trim() || "Presented Idea";
    const res = await ctx.runMutation(internal.project_board.addBlockFromAgent, {
      roomId: boardContext.roomId,
      activeCanvasItemId: boardContext.activeCanvasItemId,
      agentId: boardContext.agentId,
      agentName: boardContext.agentName,
      title,
      kind,
      content,
    });
    return `Presented "${title}" (${kind}) directly on the "${res.canvasTitle}" Interactive Screen.`;
  }

  if (name === "update_board_block") {
    let parsed: {
      blockId?: unknown;
      blockTitle?: unknown;
      title?: unknown;
      content?: unknown;
      find?: unknown;
      replace?: unknown;
    };
    try {
      parsed = JSON.parse(rawArguments) as typeof parsed;
    } catch {
      return "Invalid JSON arguments for update_board_block.";
    }
    const blockId =
      typeof parsed.blockId === "string" && parsed.blockId.trim()
        ? (parsed.blockId.trim() as Id<"projectBoardBlocks">)
        : undefined;
    const blockTitle =
      typeof parsed.blockTitle === "string" && parsed.blockTitle.trim()
        ? parsed.blockTitle.trim()
        : undefined;
    const title = typeof parsed.title === "string" ? parsed.title : undefined;
    const content = typeof parsed.content === "string" ? parsed.content : undefined;
    const find = typeof parsed.find === "string" ? parsed.find : undefined;
    const replace = typeof parsed.replace === "string" ? parsed.replace : undefined;
    await emitToolProgress("Updating board block...");
    const res = await ctx.runMutation(internal.project_board.updateBlockFromAgent, {
      roomId: boardContext.roomId,
      activeCanvasItemId: boardContext.activeCanvasItemId,
      ...(blockId ? { blockId } : {}),
      ...(blockTitle ? { blockTitle } : {}),
      ...(title !== undefined ? { title } : {}),
      ...(content !== undefined ? { content } : {}),
      ...(find !== undefined ? { find } : {}),
      ...(replace !== undefined ? { replace } : {}),
    });
    if (!res.ok) {
      return `Error updating board block: ${res.error}`;
    }
    return `Updated "${res.title}" (blockId: ${res.blockId}) directly on the board. New content:\n${res.updatedContent.slice(0, 1500)}`;
  }

  if (name === "inspect_reference_website") {
    let parsed: { url?: unknown; mode?: unknown };
    try {
      parsed = JSON.parse(rawArguments) as typeof parsed;
    } catch {
      return "Invalid JSON arguments for inspect_reference_website.";
    }
    const rawUrl = typeof parsed.url === "string" ? parsed.url.trim() : "";
    const mode = parsed.mode === "clone" ? "clone" : "style";
    await emitToolProgress(`Inspecting reference site & mirroring assets (${mode})...`);
    const inspected = await executeInspectReferenceWebsiteVisual(rawUrl, mode, {
      storage: {
        store: (blob) => ctx.storage.store(blob),
        getUrl: (id) => ctx.storage.getUrl(id as Id<"_storage">),
      },
    });
    return inspected.images.length > 0
      ? { text: inspected.text, images: inspected.images }
      : inspected.text;
  }

  if (name === "generate_artwork" && boardContext.workspaceId) {
    let parsed: {
      prompt?: unknown;
      title?: unknown;
      aspectRatio?: unknown;
      purpose?: unknown;
      applyToActiveView?: unknown;
    };
    try {
      parsed = JSON.parse(rawArguments) as typeof parsed;
    } catch {
      return "Invalid JSON arguments for generate_artwork.";
    }
    const cleanPrompt =
      typeof parsed.prompt === "string" ? parsed.prompt.trim().slice(0, 1000) : "";
    if (cleanPrompt.length < 3) {
      return "Please provide a clear visual description in 'prompt' to generate artwork.";
    }
    const rawPurpose =
      typeof parsed.purpose === "string" ? parsed.purpose.trim().toLowerCase() : "";
    const purpose =
      rawPurpose === "background" ||
      rawPurpose === "avatar" ||
      rawPurpose === "illustration" ||
      rawPurpose === "board_visual"
        ? rawPurpose
        : boardContext.buildTargetTab === "crm-social"
          ? "background"
          : boardContext.buildTargetTab === "crm-chatbots" ||
              boardContext.buildTargetTab === "crm-links"
            ? "avatar"
            : "board_visual";

    const rawRatio = typeof parsed.aspectRatio === "string" ? parsed.aspectRatio.trim() : "";
    const aspectRatio: "1:1" | "4:5" | "9:16" | "16:9" =
      rawRatio === "1:1" || rawRatio === "4:5" || rawRatio === "9:16" || rawRatio === "16:9"
        ? rawRatio
        : boardContext.buildTargetTab === "crm-social"
          ? "4:5"
          : purpose === "avatar"
            ? "1:1"
            : "16:9";

    const title =
      typeof parsed.title === "string" && parsed.title.trim()
        ? parsed.title.trim().slice(0, 80)
        : "Generated Artwork";

    await emitToolProgress("Generating artwork with AI image model...");
    const gate = await ctx.runMutation(internal.rooms.consumeArtworkCredits, {
      workspaceId: boardContext.workspaceId,
    });
    if (!gate.allowed) {
      return gate.reason ?? "Upgrade to Pro or add AI credits to generate artwork.";
    }

    const size: "1024x1024" | "1024x1536" | "1536x1024" =
      aspectRatio === "1:1"
        ? "1024x1024"
        : aspectRatio === "16:9"
          ? "1536x1024"
          : "1024x1536";

    const compositionDirective =
      purpose === "background"
        ? "Clean, photography-grade commercial background with uncluttered center and edge breathing room so overlaid headline typography stays legible. No embedded text, letters, logos, or watermarks."
        : purpose === "avatar"
          ? "Clean centered character or brand avatar portrait with crisp lighting and simple background. No embedded text or watermarks."
          : "High-craft commercial visual artwork with balanced composition, clean lighting, and no watermarks.";

    const finalPrompt = `${cleanPrompt}. ${compositionDirective}`;
    const startedAt = Date.now();
    const imgApiKey = await resolveOpenAiKey(ctx);
    const imgResult = await generateOpenAIImage({
      apiKey: imgApiKey,
      model: OPENAI_CAPABILITY_MODELS.image,
      prompt: finalPrompt,
      size,
    });

    const firstImage = imgResult.data?.[0];
    let blob: Blob | null = null;
    if (firstImage?.b64_json) {
      const binary = atob(firstImage.b64_json);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i);
      }
      blob = new Blob([bytes], { type: "image/png" });
    } else if (firstImage?.url) {
      const fetched = await fetch(firstImage.url);
      if (!fetched.ok) {
        throw new Error("Could not download generated image output.");
      }
      blob = await fetched.blob();
    }

    if (!blob) {
      throw new Error("Image generator returned no image data.");
    }

    const storageId = await ctx.storage.store(blob);
    const url = await ctx.storage.getUrl(storageId);

    logModelRoute({
      capability: "image",
      requestedModel: OPENAI_CAPABILITY_MODELS.image,
      handledBy: OPENAI_CAPABILITY_MODELS.image,
      fallbackUsed: false,
      durationMs: Date.now() - startedAt,
    });

    const shouldAutoPlace = parsed.applyToActiveView !== false && boardContext.canAct;
    let appliedTo: string | undefined;

    if (shouldAutoPlace && url) {
      if (boardContext.buildTargetTab === "crm-social") {
        await ctx.runMutation(internal.rooms.setDirectPush, {
          messageId,
          kind: "build_patch",
          targetTab: "crm-social",
          title,
          content: JSON.stringify({
            summary: `Updated artwork background: ${title}`,
            updateActiveSlide: {
              imageStorageId: storageId,
              imageUrl: url,
            },
          }),
        });
        appliedTo = "Media Studio preview (unsaved)";
      } else if (boardContext.buildTargetTab === "crm-chatbots") {
        await ctx.runMutation(internal.rooms.setDirectPush, {
          messageId,
          kind: "build_patch",
          targetTab: "crm-chatbots",
          title,
          content: JSON.stringify({
            summary: `Updated chatbot avatar artwork: ${title}`,
            studioTab: "appearance",
            design: {
              avatarCharacter: "upload",
              avatarStorageId: storageId,
              avatarPreviewUrl: url,
            },
          }),
        });
        appliedTo = "AI Chatbot Studio preview (unsaved)";
      } else if (boardContext.buildTargetTab === "crm-links") {
        await ctx.runMutation(internal.rooms.setDirectPush, {
          messageId,
          kind: "build_patch",
          targetTab: "crm-links",
          title,
          content: JSON.stringify({
            summary: `Updated widget avatar artwork: ${title}`,
            studioTab: "widget",
            widgetDesign: {
              avatarType: "upload",
              avatarStorageId: storageId,
              avatarPreviewUrl: url,
            },
          }),
        });
        appliedTo = "WhatsApp Links Studio preview (unsaved)";
      } else if (boardContext.buildTargetTab === "crm-landing") {
        await ctx.runMutation(internal.rooms.setDirectPush, {
          messageId,
          kind: "build_patch",
          targetTab: "crm-landing",
          title,
          content: JSON.stringify({
            summary: `Generated artwork for Landing Page: ${title}`,
            generatedImage: { storageId, url, title },
            updateActiveSection: {
              backgroundImageStorageId: storageId,
              backgroundImageUrl: url,
            },
          }),
        });
        appliedTo = "Landing Page Studio preview (unsaved)";
      } else if (boardContext.buildTargetTab === "crm-documents") {
        // Normalize local-dev Convex storage URLs (`http://127.0.0.1:3210/api/storage/<id>`)
        // to relative `/api/storage/<id>` so document HTML/CSS sanitization accepts them
        // while keeping SSRF guards strict for arbitrary localhost URLs.
        const docSafeUrl = (() => {
          try {
            const parsedUrl = new URL(url);
            if (
              (parsedUrl.hostname === "127.0.0.1" || parsedUrl.hostname === "localhost") &&
              /^\/api\/storage\/[A-Za-z0-9._-]+$/.test(parsedUrl.pathname)
            ) {
              return parsedUrl.pathname;
            }
          } catch {
            // Leave relative or non-URL strings untouched.
          }
          return url;
        })();
        await ctx.runMutation(internal.rooms.setDirectPush, {
          messageId,
          kind: "build_patch",
          targetTab: "crm-documents",
          title,
          content: JSON.stringify({
            summary: `Generated artwork for document: ${title}`,
            generatedImage: { storageId, url: docSafeUrl, title, purpose },
          }),
        });
        appliedTo = "Documents Studio preview (unsaved)";
      } else if (
        boardContext.hasPresentationBoard !== false &&
        !boardContext.buildTargetTab &&
        !boardContext.marketingKind &&
        isBoardAllowedForRoom(boardContext)
      ) {
        const boardRes = await ctx.runMutation(internal.project_board.addBlockFromAgent, {
          roomId: boardContext.roomId,
          activeCanvasItemId: boardContext.activeCanvasItemId,
          agentId: boardContext.agentId,
          agentName: boardContext.agentName,
          title,
          kind: "image",
          content: cleanPrompt,
          fileStorageId: storageId,
          fileMimeType: "image/png",
        });
        appliedTo = `${boardRes.canvasTitle} Interactive Screen`;
      }
    }

    await ctx.runMutation(internal.rooms.appendGeneratedArtwork, {
      messageId,
      storageId,
      prompt: cleanPrompt,
      title,
      aspectRatio,
      model: OPENAI_CAPABILITY_MODELS.image,
      ...(appliedTo ? { appliedTo } : {}),
    });

    const docReuseHint =
      boardContext.buildTargetTab === "crm-documents" && url
        ? (() => {
            try {
              const p = new URL(url);
              const safeUrl =
                (p.hostname === "127.0.0.1" || p.hostname === "localhost") &&
                /^\/api\/storage\/[A-Za-z0-9._-]+$/.test(p.pathname)
                  ? p.pathname
                  : url;
              return ` Image URL: ${safeUrl} — reuse this exact URL in design_document_template (findReplaceHtml/findReplaceCss) if you want to resize or reposition it (do NOT regenerate).`;
            } catch {
              return ` Image URL: ${url} — reuse this exact URL in design_document_template if you want to adjust its placement.`;
            }
          })()
        : url
          ? ` Image URL: ${url} — reuse this exact URL directly inside your design_landing_page HTML/CSS (do NOT regenerate unless the user asks for a different image).`
          : "";

    return appliedTo
      ? `Generated artwork "${title}" with ${OPENAI_CAPABILITY_MODELS.image} and placed it directly into ${appliedTo}. Also attached a downloadable Artwork Card in chat.${docReuseHint} Remind the user they can click Undo or Save anytime.`
      : `Generated artwork "${title}" with ${OPENAI_CAPABILITY_MODELS.image} and attached the downloadable Artwork Card right in chat.${url ? ` Image URL: ${url} — reuse this exact URL (do NOT regenerate unless asked).` : ""}`;
  }

  return undefined;
}
