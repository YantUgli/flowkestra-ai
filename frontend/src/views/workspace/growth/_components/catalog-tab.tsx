import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  CheckCheck,
  Copy,
  ExternalLink,
  MessageSquare,
  Package,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Doc, Id } from "@/convex/_generated/dataModel.d.ts";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { cn } from "@/lib/utils.ts";
import { CALM_INK_BTN_CLASS } from "./crm-shared-ui.tsx";

type CatalogItem = Doc<"crmCatalogItems">;

const GIA_STARTER_PILLS: readonly {
  label: string;
  prompt: string;
}[] = [
  {
    label: "Write a crisp WhatsApp pitch",
    prompt:
      "Help me write a crisp, friendly WhatsApp pitch for my catalog items that clearly highlights price, deposit terms, and next steps.",
  },
  {
    label: "Suggest a deposit & pricing tier",
    prompt:
      "Help me review my catalog pricing and suggest clear deposit terms and good/better/best package tiers that feel fair to customers.",
  },
  {
    label: "Compare my top packages",
    prompt:
      "Help me build a simple side-by-side comparison message for my top catalog packages so customers can quickly pick the best fit on WhatsApp.",
  },
] as const;

const EDIT_PILL_CLASS =
  "inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-primary/50 bg-primary/10 px-3 text-xs font-medium whitespace-nowrap text-primary transition-colors hover:bg-primary/15 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

function formatCatalogPrice(currency: string, amount: number): string {
  return `${currency} ${amount.toLocaleString()}`;
}

function getDepositAmount(
  item: Pick<CatalogItem, "price" | "depositPercent">,
): number | null {
  if (!item.depositPercent || item.depositPercent <= 0) return null;
  return Math.round((item.price * item.depositPercent) / 100);
}

function getSafeHttpUrl(raw?: string | null): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.href;
  } catch {
    return null;
  }
}

function buildWhatsAppPitchText(item: CatalogItem): string {
  const dpAmount = getDepositAmount(item);
  const dpLine =
    dpAmount !== null
      ? `\nDP / Deposit (${item.depositPercent}%): ${formatCatalogPrice(item.currency, dpAmount)}`
      : "";
  const safeBrochureUrl = getSafeHttpUrl(item.brochureUrl);
  const brochureLine = safeBrochureUrl ? `\nBrochure: ${safeBrochureUrl}` : "";
  const descriptionLine = item.description?.trim()
    ? `\n${item.description.trim()}`
    : "";
  return `*${item.name}*${item.category ? ` (${item.category})` : ""}\nPrice: ${formatCatalogPrice(item.currency, item.price)}${dpLine}${descriptionLine}${brochureLine}`;
}

function pluralize(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

export default function CatalogTab({
  workspaceId,
  onStartGiaGuided,
  onGreetGia,
}: {
  workspaceId: Id<"workspaces">;
  onStartGiaGuided?: (prompt: string) => void;
  onGreetGia?: (focusedLabel: string) => void;
}) {
  const items = useQuery(api.crm.listCatalogItems, { workspaceId });
  const crmSettings = useQuery(api.crm.getSettings, { workspaceId });
  const defaultCurrency = crmSettings?.defaultCurrency?.trim() || "USD";
  const saveCatalogItem = useMutation(api.crm.saveCatalogItem);
  const deleteCatalogItem = useMutation(api.crm.deleteCatalogItem);

  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [giaDraftPrompt, setGiaDraftPrompt] = useState("");
  const [copiedItemId, setCopiedItemId] = useState<string | null>(null);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<CatalogItem | null>(null);
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [price, setPrice] = useState("");
  const [currency, setCurrency] = useState(defaultCurrency);
  const [depositPercent, setDepositPercent] = useState("50");
  const [description, setDescription] = useState("");
  const [brochureUrl, setBrochureUrl] = useState("");
  const [saving, setSaving] = useState(false);

  const mainRef = useRef<HTMLElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const categories = useMemo(() => {
    const unique = new Set<string>();
    for (const item of items ?? []) {
      const cat = item.category?.trim();
      if (cat) unique.add(cat);
    }
    return Array.from(unique).sort((a, b) => a.localeCompare(b));
  }, [items]);

  const activeCategoryFilter =
    categoryFilter === "all" || categories.includes(categoryFilter)
      ? categoryFilter
      : "all";

  const selectedItem = useMemo(() => {
    if (!selectedItemId || !items) return null;
    return items.find((item) => item._id === selectedItemId) ?? null;
  }, [items, selectedItemId]);

  const activeViewKey = selectedItem?._id ?? "overview";
  useEffect(() => {
    if (mainRef.current) {
      mainRef.current.scrollTop = 0;
    }
  }, [activeViewKey]);

  const stats = useMemo(() => {
    const list = items ?? [];
    let withDeposit = 0;
    for (const item of list) {
      if (item.depositPercent && item.depositPercent > 0) {
        withDeposit += 1;
      }
    }
    return {
      total: list.length,
      categoriesCount: categories.length,
      withDeposit,
    };
  }, [items, categories.length]);

  const filteredItems = useMemo(() => {
    if (!items) return [];
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      const itemCategory = item.category?.trim() ?? "";
      if (activeCategoryFilter !== "all" && itemCategory !== activeCategoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        itemCategory.toLowerCase().includes(q) ||
        (item.description?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [items, activeCategoryFilter, searchQuery]);

  const recentItems = useMemo(() => {
    if (!items) return [];
    return [...items]
      .sort((a, b) => {
        const aTime = Date.parse(a.updatedAt || a.createdAt || "") || 0;
        const bTime = Date.parse(b.updatedAt || b.createdAt || "") || 0;
        return bTime - aTime;
      })
      .slice(0, 6);
  }, [items]);

  const handleToggleSearch = () => {
    if (searchOpen) {
      setSearchQuery("");
      setSearchOpen(false);
    } else {
      setSearchOpen(true);
      window.requestAnimationFrame(() => searchInputRef.current?.focus());
    }
  };

  const triggerGia = (prompt: string) => {
    if (onStartGiaGuided) {
      onStartGiaGuided(prompt);
    } else if (onGreetGia) {
      onGreetGia("Catalog");
    } else {
      toast.info("Open the chat panel on the right to talk with GIA.");
    }
  };

  const submitGiaDraft = () => {
    const clean = giaDraftPrompt.trim();
    if (!clean) return;
    triggerGia(clean);
    setGiaDraftPrompt("");
  };

  const handleGiaSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitGiaDraft();
  };

  const openCreate = () => {
    setEditing(null);
    setName("");
    setCategory("");
    setPrice("");
    setCurrency(defaultCurrency);
    setDepositPercent("50");
    setDescription("");
    setBrochureUrl("");
    setDialogOpen(true);
  };

  const openEdit = (item: CatalogItem) => {
    setEditing(item);
    setName(item.name);
    setCategory(item.category ?? "");
    setPrice(String(item.price));
    setCurrency(item.currency);
    setDepositPercent(
      item.depositPercent !== undefined ? String(item.depositPercent) : "",
    );
    setDescription(item.description ?? "");
    setBrochureUrl(item.brochureUrl ?? "");
    setDialogOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const trimmedBrochure = brochureUrl.trim();
    if (trimmedBrochure && !getSafeHttpUrl(trimmedBrochure)) {
      toast.error("Brochure link must start with https:// or http://");
      return;
    }

    setSaving(true);
    try {
      const savedId = await saveCatalogItem({
        workspaceId,
        itemId: editing?._id,
        name: name.trim(),
        category: category.trim() || undefined,
        price: Number(price) || 0,
        currency: currency.trim() || defaultCurrency,
        depositPercent: depositPercent.trim()
          ? Number(depositPercent)
          : undefined,
        description: description.trim() || undefined,
        brochureUrl: trimmedBrochure || undefined,
      });
      toast.success(editing ? "Catalog item updated" : "Catalog item added");
      setDialogOpen(false);
      if (editing) {
        setSelectedItemId(editing._id);
      } else if (savedId) {
        setSelectedItemId(savedId);
      }
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not save catalog item"));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item: CatalogItem) => {
    try {
      await deleteCatalogItem({ workspaceId, itemId: item._id });
      setSelectedItemId((prev) => (prev === item._id ? null : prev));
      toast.success(`Deleted "${item.name}"`);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not delete catalog item"));
      throw error;
    }
  };

  const copyWhatsAppPitch = async (item: CatalogItem) => {
    const text = buildWhatsAppPitchText(item);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedItemId(item._id);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedItemId(null);
        copyTimerRef.current = null;
      }, 1600);
      toast.success("Copied WhatsApp pitch to clipboard");
    } catch {
      toast.error("Could not copy pitch");
    }
  };

  const handleSharpenPitch = (item: CatalogItem) => {
    const dpAmount = getDepositAmount(item);
    const details = [
      `Item: ${item.name}`,
      item.category ? `Category: ${item.category}` : null,
      `Price: ${formatCatalogPrice(item.currency, item.price)}`,
      dpAmount !== null
        ? `Deposit: ${item.depositPercent}% (${formatCatalogPrice(item.currency, dpAmount)})`
        : "Deposit: None set",
      item.description?.trim() ? `Description: ${item.description.trim()}` : null,
    ]
      .filter(Boolean)
      .join("\n");

    triggerGia(
      `Help me sharpen the WhatsApp pitch for this catalog item so it feels warm, clear, and easy to say yes to:\n\n${details}`,
    );
  };

  const overviewSummary =
    items === undefined
      ? "Loading items…"
      : `${pluralize(stats.total, "item", "items")} · ${pluralize(stats.categoriesCount, "category", "categories")}`;

  return (
    <div className="@container flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-background">
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden @[480px]:flex-row">
        {/* LEFT SHADED RAIL */}
        <aside
          aria-label="Catalog navigation"
          className="flex max-h-72 w-full shrink-0 flex-col gap-3 overflow-y-auto border-b border-border/70 bg-muted/25 p-3 @[480px]:max-h-none @[480px]:w-[308px] @[480px]:overflow-y-auto @[480px]:border-r @[480px]:border-b-0 @[680px]:w-[336px] @[880px]:w-[352px]"
        >
          {/* Card #1: Catalog Overview */}
          <button
            type="button"
            onClick={() => setSelectedItemId(null)}
            className={cn(
              "flex w-full min-w-0 cursor-pointer items-start gap-2.5 rounded-xl border p-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              selectedItem === null
                ? "border-border/80 bg-sidebar-accent text-sidebar-accent-foreground shadow-[inset_2.5px_0_0_var(--primary)]"
                : "border-border/40 bg-card/50 text-foreground/90 hover:bg-foreground/5",
            )}
          >
            <div className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-background/80 text-primary">
              <Package className="size-3.5" />
            </div>
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="truncate text-xs font-semibold text-foreground">
                Catalog Overview
              </div>
              <p className="truncate text-[11px] text-muted-foreground tabular-nums">
                {overviewSummary}
              </p>
            </div>
          </button>

          {/* Divider + Your Items */}
          <div className="space-y-2 border-t border-border/60 pt-2.5">
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="truncate text-[11px] font-semibold text-muted-foreground">
                  Your Items
                </span>
                <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground tabular-nums">
                  {items === undefined ? "…" : filteredItems.length}
                </span>
              </div>
              <button
                type="button"
                onClick={handleToggleSearch}
                aria-label={searchOpen ? "Close search" : "Search catalog items"}
                title={searchOpen ? "Close search" : "Search catalog items"}
                className="flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
              >
                {searchOpen ? (
                  <X className="size-3.5" />
                ) : (
                  <Search className="size-3.5" />
                )}
              </button>
            </div>

            {searchOpen && (
              <Input
                ref={searchInputRef}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Find item…"
                aria-label="Search catalog items"
                className="h-7 rounded-lg bg-background text-xs"
              />
            )}

            {/* Category filter pills */}
            {categories.length > 0 && (
              <div
                role="tablist"
                aria-label="Filter items by category"
                className="flex flex-wrap items-center gap-1 px-0.5"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeCategoryFilter === "all"}
                  onClick={() => setCategoryFilter("all")}
                  className={cn(
                    "h-7 cursor-pointer rounded-lg px-2.5 text-xs transition-colors",
                    activeCategoryFilter === "all"
                      ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground shadow-[inset_2.5px_0_0_var(--primary)]"
                      : "text-muted-foreground hover:bg-foreground/5 hover:text-foreground",
                  )}
                >
                  All
                </button>
                {categories.map((cat) => {
                  const active = activeCategoryFilter === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setCategoryFilter(cat)}
                      className={cn(
                        "h-7 max-w-full cursor-pointer truncate rounded-lg px-2.5 text-xs transition-colors",
                        active
                          ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground shadow-[inset_2.5px_0_0_var(--primary)]"
                          : "text-muted-foreground hover:bg-foreground/5 hover:text-foreground",
                      )}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Item list */}
            {items === undefined ? (
              <div className="space-y-1.5 pt-1">
                <Skeleton className="h-14 w-full rounded-xl" />
                <Skeleton className="h-14 w-full rounded-xl" />
                <Skeleton className="h-14 w-full rounded-xl" />
              </div>
            ) : filteredItems.length === 0 ? (
              <p className="px-2 py-4 text-center text-[11px] text-muted-foreground">
                {items.length === 0
                  ? "No catalog items yet."
                  : "No items match your filter."}
              </p>
            ) : (
              <div className="space-y-1.5">
                {filteredItems.map((item) => {
                  const isSelected = selectedItem?._id === item._id;
                  const hasDeposit = Boolean(
                    item.depositPercent && item.depositPercent > 0,
                  );

                  return (
                    <div
                      key={item._id}
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelectedItemId(item._id)}
                      onKeyDown={(e) => {
                        if (e.target !== e.currentTarget) return;
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedItemId(item._id);
                        }
                      }}
                      className={cn(
                        "group flex w-full min-w-0 cursor-pointer flex-col gap-1.5 rounded-xl border p-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                        isSelected
                          ? "border-border/80 bg-sidebar-accent text-sidebar-accent-foreground shadow-[inset_2.5px_0_0_var(--primary)]"
                          : "border-border/40 bg-card/50 hover:bg-foreground/5",
                      )}
                    >
                      <div className="flex min-w-0 items-start justify-between gap-2">
                        <span className="min-w-0 flex-1 truncate text-xs font-semibold text-foreground">
                          {item.name}
                        </span>
                        <span className="shrink-0 text-[11px] font-semibold text-foreground tabular-nums">
                          {formatCatalogPrice(item.currency, item.price)}
                        </span>
                      </div>
                      <div className="flex min-w-0 items-center justify-between gap-2">
                        <span className="min-w-0 truncate text-[11px] text-muted-foreground">
                          {item.category?.trim() || "Uncategorized"}
                        </span>
                        {hasDeposit && (
                          <span className="shrink-0 rounded-md bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 tabular-nums dark:text-emerald-300">
                            {item.depositPercent}% DP
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </aside>

        {/* RIGHT CALM STAGE */}
        <main ref={mainRef} className="min-w-0 flex-1 overflow-auto p-5 sm:p-6">
          {selectedItem ? (
            (() => {
              const dpAmount = getDepositAmount(selectedItem);
              const safeBrochureUrl = getSafeHttpUrl(selectedItem.brochureUrl);
              const isCopied = copiedItemId === selectedItem._id;

              return (
                <div className="mx-auto max-w-2xl space-y-6">
                  {/* Selected Item Header */}
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/60 pb-4">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <h1 className="font-serif text-xl font-semibold tracking-tight text-foreground [overflow-wrap:anywhere]">
                        {selectedItem.name}
                      </h1>
                      {selectedItem.category?.trim() && (
                        <Badge
                          variant="secondary"
                          className="rounded-md text-[11px] font-medium"
                        >
                          {selectedItem.category.trim()}
                        </Badge>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedItemId(null)}
                        className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                      >
                        <ArrowLeft className="size-3.5" />
                        <span>Overview</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(selectedItem)}
                        aria-label={`Edit ${selectedItem.name}`}
                        className={EDIT_PILL_CLASS}
                      >
                        <span>Edit</span>
                        <ArrowUpRight className="size-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* 3 Calm Stat Tiles */}
                  <div className="@container">
                    <div className="grid grid-cols-1 gap-3 @[420px]:grid-cols-3">
                      <div className="min-w-0 rounded-xl border border-border/60 bg-card/40 p-3.5">
                        <div className="truncate text-lg font-semibold text-foreground tabular-nums">
                          {formatCatalogPrice(
                            selectedItem.currency,
                            selectedItem.price,
                          )}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          Price
                        </div>
                      </div>
                      <div className="min-w-0 rounded-xl border border-border/60 bg-card/40 p-3.5">
                        <div
                          className={cn(
                            "truncate text-sm font-semibold leading-7 tabular-nums",
                            dpAmount !== null
                              ? "text-emerald-700 dark:text-emerald-300"
                              : "text-muted-foreground",
                          )}
                        >
                          {dpAmount !== null
                            ? `${selectedItem.depositPercent}% · ${formatCatalogPrice(selectedItem.currency, dpAmount)}`
                            : "None set"}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          Deposit / DP
                        </div>
                      </div>
                      <div className="min-w-0 rounded-xl border border-border/60 bg-card/40 p-3.5">
                        <div
                          className={cn(
                            "truncate text-sm font-semibold leading-7",
                            safeBrochureUrl
                              ? "text-foreground"
                              : "text-muted-foreground",
                          )}
                        >
                          {safeBrochureUrl ? "Linked" : "None"}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          Brochure
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* WhatsApp Pitch Preview Card */}
                  <section
                    aria-label="WhatsApp pitch preview"
                    className="space-y-3 rounded-2xl border border-border/70 bg-card p-5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2 text-xs font-semibold text-foreground">
                        <MessageSquare className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        <span>WhatsApp Pitch Preview</span>
                      </div>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        onClick={() => void copyWhatsAppPitch(selectedItem)}
                        aria-label="Copy WhatsApp pitch"
                        title="Copy WhatsApp pitch"
                        className="size-7 shrink-0 cursor-pointer text-muted-foreground hover:text-foreground"
                      >
                        {isCopied ? (
                          <Check className="size-3.5 text-emerald-500" />
                        ) : (
                          <Copy className="size-3.5" />
                        )}
                      </Button>
                    </div>

                    <div className="rounded-2xl rounded-tl-sm border border-emerald-500/25 bg-emerald-500/[0.08] px-4 py-3 text-sm leading-relaxed text-foreground dark:bg-emerald-500/[0.12]">
                      <p className="font-semibold [overflow-wrap:anywhere]">
                        {selectedItem.name}
                        {selectedItem.category?.trim()
                          ? ` (${selectedItem.category.trim()})`
                          : ""}
                      </p>
                      <p className="tabular-nums">
                        Price:{" "}
                        {formatCatalogPrice(
                          selectedItem.currency,
                          selectedItem.price,
                        )}
                      </p>
                      {dpAmount !== null && (
                        <p className="tabular-nums">
                          DP / Deposit ({selectedItem.depositPercent}%):{" "}
                          {formatCatalogPrice(selectedItem.currency, dpAmount)}
                        </p>
                      )}
                      {selectedItem.description?.trim() && (
                        <p className="mt-1 whitespace-pre-line [overflow-wrap:anywhere]">
                          {selectedItem.description.trim()}
                        </p>
                      )}
                      {safeBrochureUrl && (
                        <p className="mt-1 [overflow-wrap:anywhere]">
                          Brochure:{" "}
                          <a
                            href={safeBrochureUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="break-all text-primary underline underline-offset-2 hover:opacity-80"
                          >
                            {safeBrochureUrl}
                          </a>
                        </p>
                      )}
                      <div className="mt-2 flex items-center justify-end gap-1 text-[10px] text-muted-foreground">
                        <span>Ready to send</span>
                        <CheckCheck className="size-3 text-emerald-600 dark:text-emerald-400" />
                      </div>
                    </div>
                  </section>

                  {/* Action Strip */}
                  <div className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-4">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void copyWhatsAppPitch(selectedItem)}
                      className="h-8 cursor-pointer gap-1.5 text-xs"
                    >
                      {isCopied ? (
                        <Check className="size-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="size-3.5" />
                      )}
                      <span>{isCopied ? "Copied" : "Copy Pitch"}</span>
                    </Button>

                    {safeBrochureUrl && (
                      <Button
                        asChild
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 cursor-pointer gap-1.5 text-xs"
                      >
                        <a
                          href={safeBrochureUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <ExternalLink className="size-3.5" />
                          <span>Open Brochure</span>
                        </a>
                      </Button>
                    )}

                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => handleSharpenPitch(selectedItem)}
                      className="h-8 cursor-pointer gap-1.5 text-xs"
                    >
                      <Sparkles className="size-3.5 text-primary" />
                      <span>Ask GIA to sharpen pitch</span>
                    </Button>

                    <div className="ml-auto">
                      <ConfirmDeleteButton
                        itemType="catalog item"
                        itemName={selectedItem.name}
                        size="sm"
                        variant="ghost"
                        className="h-8 cursor-pointer gap-1.5 px-2.5 text-xs text-muted-foreground hover:text-destructive"
                        onConfirm={() => handleDelete(selectedItem)}
                      >
                        <Trash2 className="size-3.5" />
                        <span>Delete</span>
                      </ConfirmDeleteButton>
                    </div>
                  </div>
                </div>
              );
            })()
          ) : (
            /* CATALOG OVERVIEW */
            <div className="mx-auto max-w-2xl space-y-6">
              {/* Calm Header Row */}
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/60 pb-5">
                <div className="flex min-w-0 flex-1 items-start gap-3.5">
                  <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-border/60 bg-card/60 text-primary">
                    <Package className="size-5" />
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <h1 className="font-serif text-xl font-semibold tracking-tight text-foreground">
                      Catalog
                    </h1>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      Keep pricing, deposit terms, and brochure links ready for
                      1-click WhatsApp quoting.
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  onClick={openCreate}
                  className={cn("h-8 shrink-0 text-xs", CALM_INK_BTN_CLASS)}
                >
                  <Plus className="size-3.5" />
                  <span>Add Item</span>
                </Button>
              </div>

              {/* Ask GIA Starter Card */}
              <section
                aria-label="Ask GIA about your catalog"
                className="space-y-3.5 rounded-2xl border border-border/70 bg-card p-5"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                  <Sparkles className="size-3.5 text-primary" />
                  <span>Need help polishing your offer?</span>
                </div>

                <form onSubmit={handleGiaSubmit} className="space-y-2.5">
                  <textarea
                    rows={2}
                    value={giaDraftPrompt}
                    onChange={(e) => setGiaDraftPrompt(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        submitGiaDraft();
                      }
                    }}
                    placeholder="e.g. Help me bundle my top 3 packages for WhatsApp quotes…"
                    aria-label="Ask GIA for help with your catalog"
                    className="min-h-[68px] w-full resize-none rounded-xl border border-border/70 bg-background px-3 py-2 text-xs leading-relaxed text-foreground placeholder:text-muted-foreground focus:border-primary/60 focus:ring-1 focus:ring-primary/20 focus:outline-none"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] text-muted-foreground">
                      Ask about pricing, deposits, or ready-to-send quotes.
                    </p>
                    <Button
                      type="submit"
                      size="sm"
                      variant="outline"
                      disabled={giaDraftPrompt.trim().length === 0}
                      className="h-8 shrink-0 cursor-pointer gap-1.5 rounded-xl border-border/80 bg-card/80 px-3.5 text-xs font-medium text-foreground hover:bg-accent disabled:opacity-45"
                    >
                      <Sparkles className="size-3.5 text-primary" />
                      <span>Ask GIA</span>
                    </Button>
                  </div>
                </form>

                <div className="flex flex-wrap gap-2 border-t border-border/50 pt-3">
                  {GIA_STARTER_PILLS.map((pill) => (
                    <button
                      key={pill.label}
                      type="button"
                      onClick={() => triggerGia(pill.prompt)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border/70 bg-background/70 px-3 py-1.5 text-[11px] font-medium text-foreground/90 transition-colors hover:border-primary/40 hover:bg-foreground/5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                      <Plus className="size-3 text-primary" />
                      <span>{pill.label}</span>
                    </button>
                  ))}
                </div>
              </section>

              {/* Compact 3-Stat Row */}
              <div className="@container">
                <div className="grid grid-cols-1 gap-3 @[420px]:grid-cols-3">
                  <div className="min-w-0 rounded-xl border border-border/60 bg-card/40 p-3.5">
                    <div className="text-xl font-semibold text-foreground tabular-nums">
                      {items === undefined ? (
                        <Skeleton className="h-7 w-10" />
                      ) : (
                        stats.total
                      )}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      Items
                    </div>
                  </div>
                  <div className="min-w-0 rounded-xl border border-border/60 bg-card/40 p-3.5">
                    <div className="text-xl font-semibold text-foreground tabular-nums">
                      {items === undefined ? (
                        <Skeleton className="h-7 w-10" />
                      ) : (
                        stats.categoriesCount
                      )}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      Categories
                    </div>
                  </div>
                  <div className="min-w-0 rounded-xl border border-border/60 bg-card/40 p-3.5">
                    <div className="text-xl font-semibold text-foreground tabular-nums">
                      {items === undefined ? (
                        <Skeleton className="h-7 w-10" />
                      ) : (
                        stats.withDeposit
                      )}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      With Deposit
                    </div>
                  </div>
                </div>
              </div>

              {/* Recent Items or Friendly Empty State */}
              {items === undefined ? (
                <div className="@container">
                  <div className="grid grid-cols-1 gap-2.5 @[480px]:grid-cols-2">
                    <Skeleton className="h-20 w-full rounded-xl" />
                    <Skeleton className="h-20 w-full rounded-xl" />
                  </div>
                </div>
              ) : items.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border/80 bg-card/30 px-6 py-10 text-center text-muted-foreground">
                  <Package className="size-8 opacity-45" />
                  <p className="text-sm font-medium text-foreground">
                    No catalog items yet
                  </p>
                  <p className="max-w-sm text-xs leading-relaxed">
                    Click <strong>Add Item</strong> above to store your clinic
                    treatments, custom furniture models, agency retainers, or
                    property units for fast WhatsApp quotes.
                  </p>
                </div>
              ) : (
                <section aria-label="Recent catalog items" className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-xs font-semibold text-muted-foreground">
                      Recent Items
                    </h2>
                    {items.length > 6 && (
                      <span className="text-[11px] text-muted-foreground tabular-nums">
                        Showing 6 of {items.length}
                      </span>
                    )}
                  </div>
                  <div className="@container">
                    <div className="grid grid-cols-1 gap-2.5 @[480px]:grid-cols-2">
                      {recentItems.map((item) => {
                        const hasDeposit = Boolean(
                          item.depositPercent && item.depositPercent > 0,
                        );
                        return (
                          <button
                            key={item._id}
                            type="button"
                            onClick={() => setSelectedItemId(item._id)}
                            className="flex min-w-0 cursor-pointer flex-col gap-2 rounded-xl border border-border/70 bg-card/50 p-3.5 text-left transition-colors hover:border-foreground/25 hover:bg-card focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                          >
                            <div className="flex w-full min-w-0 items-start justify-between gap-2">
                              <span className="min-w-0 flex-1 truncate text-xs font-semibold text-foreground">
                                {item.name}
                              </span>
                              <span className="shrink-0 text-xs font-semibold text-foreground tabular-nums">
                                {formatCatalogPrice(item.currency, item.price)}
                              </span>
                            </div>
                            <div className="flex w-full min-w-0 items-center justify-between gap-2">
                              <span className="min-w-0 truncate text-[11px] text-muted-foreground">
                                {item.category?.trim() || "Uncategorized"}
                              </span>
                              {hasDeposit && (
                                <span className="shrink-0 rounded-md bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 tabular-nums dark:text-emerald-300">
                                  {item.depositPercent}% DP
                                </span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </section>
              )}
            </div>
          )}
        </main>
      </div>

      {/* Add / Edit Catalog Item Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md bg-card">
          <DialogHeader>
            <DialogTitle>
              {editing ? "Edit Catalog Item" : "New Catalog Item"}
            </DialogTitle>
            <DialogDescription>
              Add a product, treatment, retainer package, or property unit.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="cat-name">Item Name</Label>
              <Input
                id="cat-name"
                required
                placeholder="e.g. Solid Teak Dining Table 200cm"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="cat-category">Category</Label>
                <Input
                  id="cat-category"
                  placeholder="e.g. Furniture / Cluster"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="cat-currency">Currency</Label>
                <Input
                  id="cat-currency"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="cat-price">Price</Label>
                <Input
                  id="cat-price"
                  type="number"
                  min={0}
                  required
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="cat-dp">Deposit / DP %</Label>
                <Input
                  id="cat-dp"
                  type="number"
                  min={0}
                  max={100}
                  placeholder="50"
                  value={depositPercent}
                  onChange={(e) => setDepositPercent(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="cat-brochure">Brochure / Spec URL (optional)</Label>
              <Input
                id="cat-brochure"
                type="text"
                inputMode="url"
                placeholder="https://..."
                value={brochureUrl}
                onChange={(e) => setBrochureUrl(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="cat-desc">Description</Label>
              <Textarea
                id="cat-desc"
                rows={3}
                placeholder="Key specs, lead time, or inclusions..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving || !name.trim()}>
                {saving ? "Saving..." : editing ? "Save Changes" : "Add Item"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
