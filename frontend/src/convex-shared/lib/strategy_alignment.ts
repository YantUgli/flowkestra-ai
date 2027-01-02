import { getCompanyIndustryLabel, normalizeCompanyIndustryValue } from "./company_context";
import { FOUNDATION_CARD_MAP, type FoundationCustomerType } from "./foundation_cards";
import { GROWTH_STAGE_MAP } from "./growth_checklist";
import {
  computeSessionProgress,
  type StrategySessionCard,
  type StrategySessionGroup,
} from "./strategy_sessions";

export type ProfileAlignmentConflictKind =
  | "audience_mismatch"
  | "brand_name_drift"
  | "positioning_drift";

export type ProfileAlignmentConflict = {
  kind: ProfileAlignmentConflictKind;
  severity: "warning" | "info";
  field: "card_content" | "card_hint" | "snapshot_section";
  cardId?: string;
  cardTitle?: string;
  sectionKey?: string;
  sectionTitle?: string;
  foundText: string;
  sourceLabel: string;
  message: string;
};

export type PlaybookSyncTargetAction =
  | "create"
  | "update_draft"
  | "keep_same"
  | "protected_active"
  | "empty_skip";

export type SessionPlaybookCardLink = {
  cardId: string;
  cardTitle: string;
  foundationCardKey: string;
  foundationCardTitle: string;
  foundationStageId: string;
  foundationStageTitle: string;
  existingFoundationStatus: "empty" | "draft" | "synced";
  actionOnActivate: PlaybookSyncTargetAction;
  reason: string;
};

export type OfficialWorkspaceProfile = {
  workspaceName: string;
  billingCompanyName?: string;
  customerType: FoundationCustomerType;
  industry?: string;
  websiteUrl?: string;
};

export type ExistingFoundationSnapshot = {
  cardKey: string;
  status: "draft" | "synced";
  content: string;
};

export type SessionActivationPreview = {
  workspaceName: string;
  customerType: FoundationCustomerType;
  conflicts: ProfileAlignmentConflict[];
  playbookLinks: SessionPlaybookCardLink[];
  playbookProgress: {
    activeStages: number;
    totalStages: number;
  };
  counts: {
    filledCards: number;
    totalCards: number;
    linkedCards: number;
    willCreatePlaybook: number;
    willUpdateDraftPlaybook: number;
    willKeepSamePlaybook: number;
    willKeepProtectedPlaybook: number;
    emptyLinkedSkipped: number;
    unlinkedFilledCards: number;
    conflictCount: number;
  };
  vaultAction: string;
  playbookStatusExplanation: string;
};

export type SnapshotSectionInput = {
  sectionKey: string;
  sectionTitle: string;
  isLocked: boolean;
  text: string;
};

export type SnapshotAlignmentSummary = {
  totalConflicts: number;
  affectedSections: string[];
  conflicts: ProfileAlignmentConflict[];
  hasUnalignedSnapshot: boolean;
};

const B2C_CONTENT_PATTERNS: readonly RegExp[] = [
  /\bb2b\s*(?:and|&|\/|or)\s*b2c\b/i,
  /\bb2c\s*(?:and|&|\/|or)\s*b2b\b/i,
  /\bb2c\b/i,
  /\bdirect-to-consumer\b/i,
  /\beveryday\s+consumers?\b/i,
  /\bconsumer\s+(?:buyers?|shoppers?|clients?|customers?)\b/i,
];

const B2B_CONTENT_PATTERNS: readonly RegExp[] = [
  /\bb2b\s*(?:and|&|\/|or)\s*b2c\b/i,
  /\bb2c\s*(?:and|&|\/|or)\s*b2b\b/i,
  /\bb2b\b/i,
  /\benterprise\s+(?:buyers?|clients?|accounts?)\b/i,
  /\bbuying\s+committee\b/i,
];

// Explicit brand tokens with domain-like suffixes (e.g. OMNI.CO, ACME.IO) used as company names.
const DOMAIN_BRAND_TOKEN_RE = /\b([A-Z][A-Z0-9-]{2,20}\.(?:CO|AI|IO|ID|COM|APP|DEV))\b/g;

// Known internal platform names that should not leak into client brand copy unless the workspace itself uses them.
const PLATFORM_LEAK_NAMES: readonly string[] = ["OMNI.CO", "OMNI.AI", "GROWTH AGENT", "FLOWKESTRA"];

// Clear SaaS/software-product self-positioning phrases.
const SOFTWARE_SELF_POSITIONING_PATTERNS: readonly RegExp[] = [
  /\b(?:the\s+)?software\s+platform\b/i,
  /\bsubscription\s+plans?\s+for\s+the\s+software\b/i,
  /\bsoftware\s+development\s+and\s+hosting\b/i,
  /\bconnected\s+ai\s+business\s+workspace\b/i,
  /\bbuild\s+and\s+maintain\s+the\s+product\b/i,
  /\bin-product\s+sharing\b/i,
];

// Phrases indicating the business explicitly positions as a service/growth partner (not a standalone software product).
const SERVICE_PARTNER_CONTRAST_PATTERNS: readonly RegExp[] = [
  /\bunlike\s+[^.\n]{0,60}standalone\s+software\s+product\b/i,
  /\bend-to-end\s+(?:tailored\s+)?growth\s+(?:partner|system)\b/i,
  /\bnot\s+just\s+creating\s+campaigns\s+like\s+most\s+agencies\b/i,
  /\bmarketing\s+agency\b/i,
  /\bconsulting\s+(?:firm|partner|agency)\b/i,
];

function normalizeBrandFingerprint(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/https?:\/\//g, "")
    .replace(/^www\./, "")
    .replace(/\.[a-z]{2,6}(?:\/.*)?$/i, "")
    .replace(/[^a-z0-9]+/g, "")
    .trim();
}

function collectAllowedBrandFingerprints(profile: OfficialWorkspaceProfile): Set<string> {
  const allowed = new Set<string>();
  const sources = [profile.workspaceName, profile.billingCompanyName, profile.websiteUrl];
  for (const src of sources) {
    if (!src?.trim()) continue;
    const fp = normalizeBrandFingerprint(src);
    if (fp.length >= 2) allowed.add(fp);
    // Also allow domain hostname stem if websiteUrl is present.
    try {
      if (src.includes(".")) {
        const parsed = new URL(src.startsWith("http") ? src : `https://${src}`);
        const hostRoot = normalizeBrandFingerprint(parsed.hostname.replace(/^www\./, "").split(".")[0] ?? "");
        if (hostRoot.length >= 2) allowed.add(hostRoot);
      }
    } catch {
      // Ignore non-URL strings.
    }
  }
  return allowed;
}

function findFirstMatch(text: string, patterns: readonly RegExp[]): string | null {
  for (const pattern of patterns) {
    const m = text.match(pattern);
    if (m?.[0]) return m[0].trim();
  }
  return null;
}

function findForeignBrandMentions(
  text: string,
  allowedFingerprints: ReadonlySet<string>,
): string[] {
  if (!text.trim()) return [];
  const found = new Set<string>();

  // 1. Check known platform names explicitly (case-insensitive for OMNI.CO / OMNI.AI).
  for (const leak of PLATFORM_LEAK_NAMES) {
    const leakFp = normalizeBrandFingerprint(leak);
    if (allowedFingerprints.has(leakFp)) continue;
    const escaped = leak.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`\\b${escaped}\\b`, "i");
    const match = text.match(re);
    if (match?.[0]) {
      found.add(match[0]);
    }
  }

  // 2. Check ALL-CAPS domain-branded names (e.g., ACME.CO, EXAMPLE.IO) that do not match workspace.
  for (const match of text.matchAll(DOMAIN_BRAND_TOKEN_RE)) {
    const token = match[1]?.trim();
    if (!token) continue;
    const stemFp = normalizeBrandFingerprint(token);
    if (allowedFingerprints.has(stemFp)) continue;
    // Skip if already matched case-insensitively.
    const alreadySeen = Array.from(found).some((f) => f.toLowerCase() === token.toLowerCase());
    if (!alreadySeen) {
      found.add(token);
    }
  }

  return Array.from(found);
}

/**
 * Analyzes a single text block (card draft, card hint, or Snapshot section)
 * against the official Settings workspace profile.
 */
export function analyzeTextProfileAlignment(opts: {
  text: string;
  field: ProfileAlignmentConflict["field"];
  profile: OfficialWorkspaceProfile;
  cardId?: string;
  cardTitle?: string;
  sectionKey?: string;
  sectionTitle?: string;
  expectServicePositioning?: boolean;
}): ProfileAlignmentConflict[] {
  const {
    text,
    field,
    profile,
    cardId,
    cardTitle,
    sectionKey,
    sectionTitle,
    expectServicePositioning = false,
  } = opts;
  const trimmed = text.trim();
  if (!trimmed) return [];

  const conflicts: ProfileAlignmentConflict[] = [];
  const allowedBrands = collectAllowedBrandFingerprints(profile);

  // 1. Customer focus check (B2B-only or B2C-only).
  if (profile.customerType === "b2b") {
    const match = findFirstMatch(trimmed, B2C_CONTENT_PATTERNS);
    if (match) {
      conflicts.push({
        kind: "audience_mismatch",
        severity: "warning",
        field,
        ...(cardId ? { cardId } : {}),
        ...(cardTitle ? { cardTitle } : {}),
        ...(sectionKey ? { sectionKey } : {}),
        ...(sectionTitle ? { sectionTitle } : {}),
        foundText: match,
        sourceLabel: "Settings · Customer Focus (B2B only)",
        message:
          field === "card_hint"
            ? `Card instructions still mention "${match}", while Settings is set to B2B only.`
            : `Mentions "${match}", which conflicts with your Settings focus (B2B only).`,
      });
    }
  } else if (profile.customerType === "b2c") {
    const match = findFirstMatch(trimmed, B2B_CONTENT_PATTERNS);
    if (match) {
      conflicts.push({
        kind: "audience_mismatch",
        severity: "warning",
        field,
        ...(cardId ? { cardId } : {}),
        ...(cardTitle ? { cardTitle } : {}),
        ...(sectionKey ? { sectionKey } : {}),
        ...(sectionTitle ? { sectionTitle } : {}),
        foundText: match,
        sourceLabel: "Settings · Customer Focus (B2C only)",
        message:
          field === "card_hint"
            ? `Card instructions still mention "${match}", while Settings is set to B2C only.`
            : `Mentions "${match}", which conflicts with your Settings focus (B2C only).`,
      });
    }
  }

  // 2. Foreign / leftover brand name check (skip card hints where generic examples may appear).
  if (field !== "card_hint") {
    const foreignBrands = findForeignBrandMentions(trimmed, allowedBrands);
    for (const brand of foreignBrands) {
      conflicts.push({
        kind: "brand_name_drift",
        severity: "warning",
        field,
        ...(cardId ? { cardId } : {}),
        ...(cardTitle ? { cardTitle } : {}),
        ...(sectionKey ? { sectionKey } : {}),
        ...(sectionTitle ? { sectionTitle } : {}),
        foundText: brand,
        sourceLabel: `Settings · Business Name (${profile.workspaceName})`,
        message: `Refers to "${brand}" instead of your official business name (${profile.workspaceName}).`,
      });
    }
  }

  // 3. Positioning contradiction (bidirectional: SaaS claims in a services workspace, or agency/partner claims in a SaaS workspace).
  const normalizedIndustry = normalizeCompanyIndustryValue(profile.industry);
  const industryLabel = getCompanyIndustryLabel(profile.industry) || "General Business";
  const isServiceProfile =
    expectServicePositioning ||
    normalizedIndustry === "agency" ||
    normalizedIndustry === "services" ||
    normalizedIndustry === "clinic" ||
    normalizedIndustry === "property";
  if (field !== "card_hint" && isServiceProfile) {
    const swMatch = findFirstMatch(trimmed, SOFTWARE_SELF_POSITIONING_PATTERNS);
    if (swMatch) {
      conflicts.push({
        kind: "positioning_drift",
        severity: "warning",
        field,
        ...(cardId ? { cardId } : {}),
        ...(cardTitle ? { cardTitle } : {}),
        ...(sectionKey ? { sectionKey } : {}),
        ...(sectionTitle ? { sectionTitle } : {}),
        foundText: swMatch,
        sourceLabel: `Settings · Industry Sector (${industryLabel})`,
        message: `Describes "${swMatch}" (software product positioning), which may conflict with your service/partner profile.`,
      });
    }
  } else if (field !== "card_hint" && normalizedIndustry === "saas") {
    const svcMatch = findFirstMatch(trimmed, SERVICE_PARTNER_CONTRAST_PATTERNS);
    if (svcMatch) {
      conflicts.push({
        kind: "positioning_drift",
        severity: "warning",
        field,
        ...(cardId ? { cardId } : {}),
        ...(cardTitle ? { cardTitle } : {}),
        ...(sectionKey ? { sectionKey } : {}),
        ...(sectionTitle ? { sectionTitle } : {}),
        foundText: svcMatch,
        sourceLabel: `Settings · Industry Sector (${industryLabel})`,
        message: `Describes "${svcMatch}" (agency/service partner positioning), while Settings Industry Sector is set to ${industryLabel}. Update Industry Sector in Settings or align this card.`,
      });
    }
  }

  return conflicts;
}

/**
 * Evaluates a Strategy Room session against Settings and existing Marketing Playbook cards
 * to power card-level warnings, pre-activation review, and agent `strategy_sessions_read`.
 */
export function buildSessionActivationPreview(opts: {
  sessionTitle: string;
  sessionStatus: "draft" | "synced" | "archived";
  sessionScope: "company" | "campaign";
  groups: readonly StrategySessionGroup[];
  profile: OfficialWorkspaceProfile;
  existingFoundationByKey: ReadonlyMap<string, ExistingFoundationSnapshot>;
  playbookProgress: { activeStages: number; totalStages: number };
  hasExistingVaultDoc?: boolean;
}): SessionActivationPreview {
  const {
    sessionStatus,
    sessionScope,
    groups,
    profile,
    existingFoundationByKey,
    playbookProgress,
    hasExistingVaultDoc = false,
  } = opts;

  const progress = computeSessionProgress(groups);
  const allCards: StrategySessionCard[] = groups.flatMap((g) => g.cards);

  // Detect whether any card in the plan itself frames the business as a service/growth partner.
  const combinedText = allCards.map((c) => c.content).join("\n");
  const expectServicePositioning = SERVICE_PARTNER_CONTRAST_PATTERNS.some((re) =>
    re.test(combinedText),
  );

  const conflicts: ProfileAlignmentConflict[] = [];
  const playbookLinks: SessionPlaybookCardLink[] = [];

  let willCreatePlaybook = 0;
  let willUpdateDraftPlaybook = 0;
  let willKeepSamePlaybook = 0;
  let willKeepProtectedPlaybook = 0;
  let emptyLinkedSkipped = 0;
  let unlinkedFilledCards = 0;

  for (const card of allCards) {
    const trimmedContent = card.content.trim();
    const hasContent = trimmedContent.length > 0;

    // Content alignment check.
    if (hasContent) {
      conflicts.push(
        ...analyzeTextProfileAlignment({
          text: trimmedContent,
          field: "card_content",
          profile,
          cardId: card.cardId,
          cardTitle: card.title,
          expectServicePositioning,
        }),
      );
    }

    // Hint alignment check (deduped if content already flagged the same audience mismatch).
    const hintConflicts = analyzeTextProfileAlignment({
      text: `${card.hint} ${card.placeholder ?? ""}`,
      field: "card_hint",
      profile,
      cardId: card.cardId,
      cardTitle: card.title,
    });
    for (const hc of hintConflicts) {
      const duplicateAudience = conflicts.some(
        (c) => c.cardId === card.cardId && c.kind === hc.kind,
      );
      if (!duplicateAudience) {
        conflicts.push(hc);
      }
    }

    // Linked Marketing Playbook status & preview.
    if (card.foundationCardKey) {
      const def = FOUNDATION_CARD_MAP.get(card.foundationCardKey);
      if (def) {
        const stage = GROWTH_STAGE_MAP.get(def.stageId);
        const existing = existingFoundationByKey.get(def.cardKey);
        const existingContent = existing?.content.trim() ?? "";
        const existingStatus: "empty" | "draft" | "synced" = !existing || !existingContent
          ? "empty"
          : existing.status;

        let actionOnActivate: PlaybookSyncTargetAction;
        let reason: string;

        if (!hasContent) {
          actionOnActivate = "empty_skip";
          reason = "Card is empty — skipped until you add notes.";
          emptyLinkedSkipped += 1;
        } else if (existingStatus === "synced" && existingContent !== trimmedContent) {
          actionOnActivate = "protected_active";
          reason = `Already Active in Marketing Playbook (${def.title}) — kept protected so activation won't overwrite it.`;
          willKeepProtectedPlaybook += 1;
        } else if (existingStatus === "synced" && existingContent === trimmedContent) {
          actionOnActivate = "keep_same";
          reason = `Already matches your Active Marketing Playbook card (${def.title}).`;
          willKeepSamePlaybook += 1;
        } else if (existingStatus === "draft") {
          actionOnActivate = "update_draft";
          reason = `Will update Draft Playbook card "${def.title}" and mark it Active.`;
          willUpdateDraftPlaybook += 1;
        } else {
          actionOnActivate = "create";
          reason = `Will create & activate "${def.title}" in Marketing Playbook.`;
          willCreatePlaybook += 1;
        }

        playbookLinks.push({
          cardId: card.cardId,
          cardTitle: card.title,
          foundationCardKey: def.cardKey,
          foundationCardTitle: def.title,
          foundationStageId: def.stageId,
          foundationStageTitle: stage?.title ?? def.stageId,
          existingFoundationStatus: existingStatus,
          actionOnActivate,
          reason,
        });
      }
    } else if (hasContent) {
      unlinkedFilledCards += 1;
    }
  }

  const willSyncCount = willCreatePlaybook + willUpdateDraftPlaybook;
  const vaultAction = hasExistingVaultDoc
    ? `Updates your standing ${sessionScope === "campaign" ? "campaign" : "company"} strategy document in Company Vault (Active Knowledge).`
    : `Saves this complete plan to Company Vault (Active Knowledge) as your standing ${sessionScope === "campaign" ? "campaign" : "company"} strategy.`;

  let playbookStatusExplanation: string;
  if (sessionStatus === "synced") {
    playbookStatusExplanation =
      playbookLinks.length > 0
        ? `This plan is Active. Brand Playbook is currently ${playbookProgress.activeStages}/${playbookProgress.totalStages} active stages.`
        : `This plan is Active in Company Vault. Brand Playbook (${playbookProgress.activeStages}/${playbookProgress.totalStages} active) tracks your 14 evergreen Foundations.`;
  } else if (playbookLinks.length === 0) {
    playbookStatusExplanation = `This plan is still a Draft and has no direct Playbook-linked cards — activating saves it as a standing strategy in Company Vault without changing Brand Playbook (${playbookProgress.activeStages}/${playbookProgress.totalStages} active).`;
  } else if (progress.filled === 0) {
    playbookStatusExplanation = `Fill at least one card and turn this plan Active to sync linked cards into Brand Playbook (currently ${playbookProgress.activeStages}/${playbookProgress.totalStages} active).`;
  } else {
    const syncVerb =
      willSyncCount > 0
        ? `Activating will sync ${willSyncCount} linked Playbook ${willSyncCount === 1 ? "card" : "cards"}`
        : willKeepProtectedPlaybook > 0
          ? `Linked Playbook cards are already Active and protected`
          : `All linked Playbook cards already match`;
    const protectedSuffix =
      willSyncCount > 0 && willKeepProtectedPlaybook > 0
        ? ` (${willKeepProtectedPlaybook} already-Active ${willKeepProtectedPlaybook === 1 ? "card stays" : "cards stay"} protected)`
        : "";
    playbookStatusExplanation = `This plan is still a Draft, so its ${progress.filled} filled ${progress.filled === 1 ? "card has" : "cards have"} not synced to Brand Playbook (${playbookProgress.activeStages}/${playbookProgress.totalStages} active) yet. ${syncVerb}${protectedSuffix}.`;
  }

  return {
    workspaceName: profile.workspaceName,
    customerType: profile.customerType,
    conflicts,
    playbookLinks,
    playbookProgress,
    counts: {
      filledCards: progress.filled,
      totalCards: progress.total,
      linkedCards: playbookLinks.length,
      willCreatePlaybook,
      willUpdateDraftPlaybook,
      willKeepSamePlaybook,
      willKeepProtectedPlaybook,
      emptyLinkedSkipped,
      unlinkedFilledCards,
      conflictCount: conflicts.length,
    },
    vaultAction,
    playbookStatusExplanation,
  };
}

/**
 * Checks all sections of the Marketing & Growth Snapshot against the live Settings profile.
 */
export function analyzeStrategySnapshotConflicts(opts: {
  sections: readonly SnapshotSectionInput[];
  profile: OfficialWorkspaceProfile;
}): SnapshotAlignmentSummary {
  const { sections, profile } = opts;
  const combinedSnapshotText = sections.map((s) => s.text).join("\n");
  const expectServicePositioning = SERVICE_PARTNER_CONTRAST_PATTERNS.some((re) =>
    re.test(combinedSnapshotText),
  );

  const conflicts: ProfileAlignmentConflict[] = [];
  const affectedSet = new Set<string>();

  for (const section of sections) {
    const sectionConflicts = analyzeTextProfileAlignment({
      text: section.text,
      field: "snapshot_section",
      profile,
      sectionKey: section.sectionKey,
      sectionTitle: section.sectionTitle,
      expectServicePositioning,
    });
    for (const conflict of sectionConflicts) {
      conflicts.push(conflict);
      affectedSet.add(section.sectionTitle);
    }
  }

  return {
    totalConflicts: conflicts.length,
    affectedSections: Array.from(affectedSet),
    conflicts,
    hasUnalignedSnapshot: conflicts.length > 0,
  };
}
