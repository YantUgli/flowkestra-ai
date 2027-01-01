import { LIMIT_LABELS, type LimitKey } from "@/convex/lib/plans.ts";

const USD = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

/** Whole-dollar (or custom currency) price from integer cents. */
export function formatPrice(cents: number, currencySymbol?: string): string {
  if (!currencySymbol || currencySymbol === "$") {
    return USD.format(cents / 100);
  }
  const amount = cents / 100;
  return `${currencySymbol}${amount.toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: Number.isInteger(amount) ? 0 : 2,
  })}`;
}

/** "3 agents", "Unlimited agents" for a plan limit. */
export function formatLimit(key: LimitKey, limit: number | null): string {
  const labels = LIMIT_LABELS[key];
  if (limit === null) return `Unlimited ${labels.plural}`;
  return `${limit.toLocaleString("en-US")} ${limit === 1 ? labels.singular : labels.plural}`;
}

/** Localized currency formatting from integer cents for admin & order tables. */
export function formatOrderMoney(
  cents: number,
  symbol = "$",
  position: "prefix" | "suffix" = "prefix",
): string {
  const formatted = (cents / 100).toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
  return position === "suffix" ? `${formatted} ${symbol}` : `${symbol}${formatted}`;
}
