export const COUNTRY_DIAL_CODES = [
  { code: "+62", label: "ID +62", country: "Indonesia" },
  { code: "+65", label: "SG +65", country: "Singapore" },
  { code: "+60", label: "MY +60", country: "Malaysia" },
  { code: "+1", label: "US +1", country: "United States / Canada" },
  { code: "+44", label: "UK +44", country: "United Kingdom" },
  { code: "+61", label: "AU +61", country: "Australia" },
  { code: "+971", label: "AE +971", country: "UAE" },
] as const;

export const PENDING_PLAN_STORAGE_KEY = "omni_pending_plan_intent";

export interface PendingPlanIntent {
  plan: string;
  interval: "monthly" | "yearly";
}

/**
 * Prevents open-redirect vulnerabilities by accepting only safe same-origin
 * relative paths starting with a single forward slash.
 */
export function sanitizeAuthRedirect(
  raw: string | null | undefined,
  fallback = "/",
): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("/\\") ||
    /[\r\n\0]/.test(trimmed)
  ) {
    return fallback;
  }
  if (
    trimmed === "/login" ||
    trimmed.startsWith("/login?") ||
    trimmed === "/signup" ||
    trimmed.startsWith("/signup?") ||
    trimmed === "/forgot-password" ||
    trimmed.startsWith("/forgot-password?")
  ) {
    return fallback;
  }
  return trimmed;
}

/**
 * Normalizes a WhatsApp phone input with country dial code into E.164-like `+digits`,
 * stripping leading local `0` and avoiding duplicate country prefixes when pasted.
 */
export function normalizeWhatsappNumber(
  dialCode: string,
  rawInput: string,
): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return "";

  const dialDigits = dialCode.replace(/\D/g, "") || "62";
  if (trimmed.startsWith("+")) {
    const fullDigits = trimmed.replace(/\D/g, "");
    return fullDigits.length >= 7 ? `+${fullDigits.slice(0, 16)}` : "";
  }

  let localDigits = trimmed.replace(/\D/g, "");
  if (!localDigits) return "";
  if (localDigits.startsWith("0")) {
    localDigits = localDigits.slice(1);
  } else if (
    localDigits.startsWith(dialDigits) &&
    localDigits.length > dialDigits.length + 6
  ) {
    localDigits = localDigits.slice(dialDigits.length);
  }

  const combined = `${dialDigits}${localDigits}`;
  return combined.length >= 8 ? `+${combined.slice(0, 16)}` : "";
}

export interface PasswordStrength {
  score: 0 | 1 | 2 | 3 | 4;
  label: "Too short" | "Fair" | "Good" | "Strong";
  hint: string;
}

export function evaluatePasswordStrength(password: string): PasswordStrength {
  if (!password || password.length < 8) {
    const remaining = Math.max(0, 8 - password.length);
    return {
      score: password.length > 0 ? 1 : 0,
      label: "Too short",
      hint:
        password.length === 0
          ? "At least 8 characters."
          : `${remaining} more character${remaining === 1 ? "" : "s"} needed (minimum 8).`,
    };
  }

  let variety = 0;
  if (/[a-z]/.test(password)) variety += 1;
  if (/[A-Z]/.test(password)) variety += 1;
  if (/\d/.test(password)) variety += 1;
  if (/[^A-Za-z0-9]/.test(password)) variety += 1;

  if (password.length >= 14 || (password.length >= 10 && variety >= 3)) {
    return {
      score: 4,
      label: "Strong",
      hint: "Strong password — ready to go.",
    };
  }
  if (password.length >= 10 || variety >= 3) {
    return {
      score: 3,
      label: "Good",
      hint: "Good strength — add a symbol or longer passphrase for maximum security.",
    };
  }
  return {
    score: 2,
    label: "Fair",
    hint: "Meets 8-character minimum — mix numbers or uppercase letters to strengthen.",
  };
}

export function buildAuthUrl(
  basePath: "/login" | "/signup" | "/forgot-password",
  params: {
    redirect?: string | null;
    plan?: string | null;
    interval?: string | null;
    ref?: string | null;
    email?: string | null;
  } = {},
): string {
  const qs = new URLSearchParams();
  const safeRedirect = params.redirect
    ? sanitizeAuthRedirect(params.redirect, "")
    : "";
  if (safeRedirect && safeRedirect !== "/") qs.set("redirect", safeRedirect);
  if (params.plan?.trim()) qs.set("plan", params.plan.trim());
  if (params.interval?.trim()) qs.set("interval", params.interval.trim());
  if (params.ref?.trim()) qs.set("ref", params.ref.trim());
  if (params.email?.trim()) qs.set("email", params.email.trim());
  const query = qs.toString();
  return query ? `${basePath}?${query}` : basePath;
}

export function savePendingPlanIntent(intent: PendingPlanIntent | null): void {
  if (typeof window === "undefined") return;
  try {
    if (!intent || !intent.plan || intent.plan === "free") {
      window.localStorage.removeItem(PENDING_PLAN_STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(
      PENDING_PLAN_STORAGE_KEY,
      JSON.stringify(intent),
    );
  } catch {
    // Ignore private-browsing storage quota failures
  }
}

export function consumePendingPlanIntent(): PendingPlanIntent | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(PENDING_PLAN_STORAGE_KEY);
    if (!raw) return null;
    window.localStorage.removeItem(PENDING_PLAN_STORAGE_KEY);
    const parsed = JSON.parse(raw) as Partial<PendingPlanIntent>;
    if (
      typeof parsed?.plan === "string" &&
      parsed.plan &&
      parsed.plan !== "free"
    ) {
      return {
        plan: parsed.plan,
        interval: parsed.interval === "yearly" ? "yearly" : "monthly",
      };
    }
  } catch {
    // Ignore malformed JSON
  }
  return null;
}
