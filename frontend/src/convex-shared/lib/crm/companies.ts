import { ConvexError } from "convex/values";
import type { Doc, Id } from "../../_generated/dataModel";
import type { MutationCtx } from "../../_generated/server";
import { cleanText, isBlockedNetworkHost } from "../validation";
import { assertSameWorkspace } from "./shared";

export const FREE_EMAIL_DOMAINS = new Set<string>([
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "yahoo.co.id",
  "yahoo.co.uk",
  "yahoo.com.sg",
  "yahoo.com.au",
  "yahoo.co.jp",
  "ymail.com",
  "rocketmail.com",
  "hotmail.com",
  "outlook.com",
  "live.com",
  "msn.com",
  "icloud.com",
  "me.com",
  "mac.com",
  "aol.com",
  "proton.me",
  "protonmail.com",
  "pm.me",
  "tutanota.com",
  "tuta.io",
  "zoho.com",
  "mail.com",
  "gmx.com",
  "gmx.net",
  "yandex.com",
  "yandex.ru",
  "qq.com",
  "163.com",
  "126.com",
  "naver.com",
  "daum.net",
  "fastmail.com",
  "hey.com",
  "duck.com",
  "inbox.com",
  "rediffmail.com",
  "mailinator.com",
  "guerrillamail.com",
  "tempmail.com",
]);

const LEGAL_ENTITY_PREFIXES = new Set<string>([
  "pt",
  "cv",
  "ud",
  "fa",
  "pd",
  "perum",
  "yayasan",
  "koperasi",
]);

const LEGAL_ENTITY_SUFFIXES = new Set<string>([
  "pt",
  "cv",
  "tbk",
  "persero",
  "inc",
  "incorporated",
  "corp",
  "corporation",
  "llc",
  "llp",
  "ltd",
  "limited",
  "plc",
  "co",
  "pte",
  "sdn",
  "bhd",
  "gmbh",
  "ag",
  "sa",
  "sarl",
  "bv",
  "nv",
  "pty",
]);

const DOMAIN_HOSTNAME_RE =
  /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;
const DOMAIN_TLD_RE = /\.[a-z]{2,}$/;

/**
 * Normalizes a company display name for exact-match deduplication
 * (e.g., "PT. Karya  Wood" === "PT Karya Wood").
 */
export function normalizeCompanyName(raw: string): string {
  const collapsed = raw.trim().toLowerCase();
  if (!collapsed) return "";
  const stripped = collapsed
    .replace(/[.,'"`()[\]{}]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return stripped || collapsed.replace(/\s+/g, " ");
}

/**
 * Extracts a core company key by stripping legal prefixes/suffixes
 * (ONLY for duplicate-merge suggestions — never for strict equality matching).
 */
export function extractCoreCompanyKey(raw: string): string {
  const normalized = normalizeCompanyName(raw);
  if (!normalized) return "";
  const tokens = normalized
    .replace(/[-_/]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean);

  let start = 0;
  let end = tokens.length;
  while (start < end && LEGAL_ENTITY_PREFIXES.has(tokens[start]!)) {
    start += 1;
  }
  while (end > start && LEGAL_ENTITY_SUFFIXES.has(tokens[end - 1]!)) {
    end -= 1;
  }

  const core = tokens.slice(start, end).join(" ");
  return core || normalized;
}

function sanitizeHostnameCandidate(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//i, "")
    .replace(/\/.*$/, "")
    .replace(/[?#].*$/, "")
    .replace(/:\d+$/, "")
    .replace(/^www\./, "")
    .replace(/\.+$/, "");
}

function isValidPublicDomain(domain: string): boolean {
  if (!domain || domain.length > 160) return false;
  if (!DOMAIN_HOSTNAME_RE.test(domain) || !DOMAIN_TLD_RE.test(domain)) {
    return false;
  }
  return !isBlockedNetworkHost(domain);
}

/**
 * Validates and normalizes an explicit company domain input.
 * Rejects malformed, local/private, and personal free email domains.
 */
export function normalizeCompanyDomain(
  raw: string | undefined,
): string | undefined {
  if (raw === undefined) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;

  if (trimmed.includes("@") || /\s/.test(trimmed)) {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message: "Company domain must be a valid domain name (e.g. acme.com)",
    });
  }

  const candidate = sanitizeHostnameCandidate(trimmed);
  if (isBlockedNetworkHost(candidate)) {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message: "Company domain cannot be a local or private network address",
    });
  }
  if (!isValidPublicDomain(candidate)) {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message: "Company domain must be a valid domain name (e.g. acme.com)",
    });
  }
  if (FREE_EMAIL_DOMAINS.has(candidate)) {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message: "Personal email domains cannot be used as a company domain",
    });
  }
  return candidate;
}

/**
 * Extracts a work email domain if the email has a valid public non-free domain.
 * Returns undefined for missing, malformed, private, or personal email addresses.
 */
export function extractWorkEmailDomain(
  email: string | undefined,
): string | undefined {
  if (!email) return undefined;
  const trimmed = email.trim().toLowerCase();
  if (!trimmed || /\s/.test(trimmed)) return undefined;
  const parts = trimmed.split("@");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return undefined;

  const domain = parts[1].replace(/^www\./, "").replace(/\.+$/, "");
  if (!isValidPublicDomain(domain)) return undefined;
  if (FREE_EMAIL_DOMAINS.has(domain)) return undefined;
  return domain;
}

/**
 * Validates a company website URL using strict http(s):// and SSRF host blocking.
 */
export function validateCompanyWebsite(
  raw: string | undefined,
): string | undefined {
  if (raw === undefined) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;

  const bounded = cleanText(trimmed, "Website", { min: 1, max: 300 });
  if (!/^https?:\/\//i.test(bounded)) {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message: "Website URL must start with https:// or http://",
    });
  }

  let parsed: URL;
  try {
    parsed = new URL(bounded);
  } catch {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message: "Website URL is invalid",
    });
  }

  if (
    (parsed.protocol !== "http:" && parsed.protocol !== "https:") ||
    parsed.username ||
    parsed.password ||
    !parsed.hostname
  ) {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message: "Website URL must be a valid https:// or http:// URL",
    });
  }

  if (isBlockedNetworkHost(parsed.hostname) || !parsed.hostname.includes(".")) {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message: "Website URL cannot point to a local or private network address",
    });
  }

  return bounded;
}

export function buildWonStageIds(pipelines: Doc<"crmPipelines">[]): Set<string> {
  const wonIds = new Set<string>(["won"]);
  for (const pipeline of pipelines) {
    for (const stage of pipeline.stages) {
      const lowerId = stage.id.trim().toLowerCase();
      const lowerName = stage.name.trim().toLowerCase();
      if (
        lowerId === "won" ||
        lowerName === "won" ||
        (lowerName.includes("won") && !lowerName.includes("lost"))
      ) {
        wonIds.add(stage.id);
      }
    }
  }
  return wonIds;
}

export function buildLostStageIds(pipelines: Doc<"crmPipelines">[]): Set<string> {
  const lostIds = new Set<string>(["lost"]);
  for (const pipeline of pipelines) {
    for (const stage of pipeline.stages) {
      const lowerId = stage.id.trim().toLowerCase();
      const lowerName = stage.name.trim().toLowerCase();
      if (
        lowerId === "lost" ||
        lowerName === "lost" ||
        lowerName.includes("lost")
      ) {
        lostIds.add(stage.id);
      }
    }
  }
  return lostIds;
}

export type ResolvedContactCompany = {
  companyId: Id<"crmCompanies"> | undefined;
  companyName: string | undefined;
};

/**
 * Resolves or auto-creates a workspace company for a contact using strict 4-case precedence:
 * (a) Explicit clear (`clearCompany === true` or `companyName?.trim() === ""`) -> clears both without domain fallback.
 * (b) Explicit `companyId` -> workspace-checked, returns canonical `company.name`.
 * (c) Explicit non-empty `companyName` -> lookup by normalized name, reuse or auto-create (attaching unclaimed work domain).
 * (d) Omitted `companyName` & `companyId` + work email -> lookup by domain; auto-link if matched, never create from domain alone.
 */
export async function resolveOrCreateCompanyForContact(
  ctx: MutationCtx,
  params: {
    workspaceId: Id<"workspaces">;
    companyId?: Id<"crmCompanies">;
    companyName?: string;
    clearCompany?: boolean;
    contactEmail?: string;
    assignedTo?: Id<"users">;
    isDemo?: boolean;
    nowIso?: string;
  },
): Promise<ResolvedContactCompany> {
  // (a) Explicit clear overrides any domain fallback.
  if (
    params.clearCompany === true ||
    (params.companyName !== undefined && params.companyName.trim() === "")
  ) {
    return { companyId: undefined, companyName: undefined };
  }

  // (b) Explicit companyId -> enforce same workspace and return canonical name.
  if (params.companyId !== undefined) {
    const company = assertSameWorkspace(
      await ctx.db.get("crmCompanies", params.companyId),
      params.workspaceId,
      "Company",
    );
    return { companyId: company._id, companyName: company.name };
  }

  const nowIso = params.nowIso ?? new Date().toISOString();
  const workDomain = extractWorkEmailDomain(params.contactEmail);

  // (c) Explicit non-empty companyName -> reuse by normalized name or create.
  const trimmedName = params.companyName?.trim();
  if (trimmedName) {
    const cleanName = cleanText(trimmedName, "Company", { min: 1, max: 120 });
    const normalizedName = normalizeCompanyName(cleanName);

    const existing = await ctx.db
      .query("crmCompanies")
      .withIndex("by_workspace_and_normalized", (q) =>
        q
          .eq("workspaceId", params.workspaceId)
          .eq("normalizedName", normalizedName),
      )
      .first();

    let unclaimedWorkDomain: string | undefined;
    if (workDomain && (!existing || !existing.domain)) {
      const domainOwner = await ctx.db
        .query("crmCompanies")
        .withIndex("by_workspace_and_domain", (q) =>
          q.eq("workspaceId", params.workspaceId).eq("domain", workDomain),
        )
        .first();
      if (!domainOwner) {
        unclaimedWorkDomain = workDomain;
      }
    }

    if (existing) {
      if (!existing.domain && unclaimedWorkDomain) {
        await ctx.db.patch("crmCompanies", existing._id, {
          domain: unclaimedWorkDomain,
          updatedAt: nowIso,
        });
      }
      return { companyId: existing._id, companyName: existing.name };
    }

    const newCompanyId = await ctx.db.insert("crmCompanies", {
      workspaceId: params.workspaceId,
      name: cleanName,
      normalizedName,
      ...(unclaimedWorkDomain ? { domain: unclaimedWorkDomain } : {}),
      tags: [],
      ...(params.assignedTo ? { assignedTo: params.assignedTo } : {}),
      ...(params.isDemo ? { isDemo: true } : {}),
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    return { companyId: newCompanyId, companyName: cleanName };
  }

  // (d) Omitted companyName & companyId + work email -> auto-link existing company by domain only.
  if (workDomain) {
    const matchedByDomain = await ctx.db
      .query("crmCompanies")
      .withIndex("by_workspace_and_domain", (q) =>
        q.eq("workspaceId", params.workspaceId).eq("domain", workDomain),
      )
      .first();
    if (matchedByDomain) {
      return {
        companyId: matchedByDomain._id,
        companyName: matchedByDomain.name,
      };
    }
  }

  return { companyId: undefined, companyName: undefined };
}
