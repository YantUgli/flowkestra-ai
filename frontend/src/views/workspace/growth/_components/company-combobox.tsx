import { useMemo, useState } from "react";
import { useQuery } from "convex/react";
import { Building2, Check, ChevronsUpDown, Plus, X } from "lucide-react";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { Button } from "@/components/ui/button.tsx";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command.tsx";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover.tsx";
import { cn } from "@/lib/utils.ts";

export type CompanyComboboxValue = {
  companyId?: Id<"crmCompanies">;
  companyName: string;
};

/**
 * Shared company chip rendered across Contacts, Pipeline, and Contact 360°.
 * Becomes an interactive button when both `companyId` and `onOpenCompany` are present.
 */
export function CompanyPillButton({
  name,
  companyId,
  onOpenCompany,
  className,
}: {
  name?: string;
  companyId?: Id<"crmCompanies">;
  onOpenCompany?: (id: Id<"crmCompanies">) => void;
  className?: string;
}) {
  const trimmed = name?.trim();
  if (!trimmed) return null;

  if (companyId && onOpenCompany) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onOpenCompany(companyId);
        }}
        aria-label={`Open company ${trimmed}`}
        className={cn(
          "inline-flex max-w-full cursor-pointer items-center gap-1 rounded-md border border-border/60 bg-muted/45 px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:border-foreground/25 hover:bg-muted/80 hover:text-foreground",
          className,
        )}
      >
        <Building2 className="size-2.5 shrink-0 opacity-75" />
        <span className="truncate">{trimmed}</span>
      </button>
    );
  }

  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center gap-1 text-[11px] text-muted-foreground",
        className,
      )}
    >
      <Building2 className="size-2.5 shrink-0 opacity-70" />
      <span className="truncate">{trimmed}</span>
    </span>
  );
}

/**
 * Searchable company selector backed by `api.crm_companies.listCompanies`.
 * Allows picking an existing company, staging a new company name to create on save,
 * or clearing the current company link.
 */
export function CompanyCombobox({
  workspaceId,
  value,
  onChange,
  placeholder = "Select or type company...",
  disabled,
  id,
  className,
}: {
  workspaceId: Id<"workspaces">;
  value: CompanyComboboxValue;
  onChange: (next: CompanyComboboxValue) => void;
  placeholder?: string;
  disabled?: boolean;
  id?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const data = useQuery(api.crm_companies.listCompanies, { workspaceId });
  const companies = useMemo(() => data?.companies ?? [], [data?.companies]);

  const trimmedQuery = searchQuery.trim();
  const normalizedQuery = trimmedQuery.toLowerCase();

  const filteredCompanies = useMemo(() => {
    if (!normalizedQuery) return companies;
    return companies.filter(
      (co) =>
        co.name.toLowerCase().includes(normalizedQuery) ||
        (co.domain && co.domain.toLowerCase().includes(normalizedQuery)) ||
        (co.industry && co.industry.toLowerCase().includes(normalizedQuery)),
    );
  }, [companies, normalizedQuery]);

  const hasExactMatch = useMemo(() => {
    if (!normalizedQuery) return true;
    return companies.some((co) => co.name.trim().toLowerCase() === normalizedQuery);
  }, [companies, normalizedQuery]);

  const hasValue = Boolean(value.companyName.trim() || value.companyId);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) {
      setSearchQuery("");
    }
  };

  return (
    <div className={cn("relative flex items-center", className)}>
      <Popover open={open} onOpenChange={handleOpenChange}>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            disabled={disabled}
            className={cn(
              "h-9 w-full cursor-pointer justify-between bg-background px-3 font-normal",
              hasValue ? "pr-14 text-foreground" : "pr-8 text-muted-foreground",
            )}
          >
            <span className="flex min-w-0 items-center gap-2 truncate">
              <Building2 className="size-3.5 shrink-0 text-muted-foreground" />
              <span className="truncate">
                {value.companyName.trim() || placeholder}
              </span>
            </span>
            <ChevronsUpDown className="size-3.5 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          className="w-[var(--radix-popover-trigger-width)] min-w-[240px] p-0"
        >
          <Command shouldFilter={false}>
            <CommandInput
              value={searchQuery}
              onValueChange={setSearchQuery}
              placeholder="Search or create company..."
            />
            <CommandList>
              {filteredCompanies.length === 0 && !trimmedQuery && (
                <CommandEmpty>
                  {data === undefined
                    ? "Loading companies..."
                    : "No companies yet. Type a name to create one."}
                </CommandEmpty>
              )}

              {filteredCompanies.length > 0 && (
                <CommandGroup heading="Companies">
                  {filteredCompanies.map((co) => {
                    const isSelected =
                      value.companyId === co._id ||
                      (!value.companyId &&
                        value.companyName.trim().toLowerCase() ===
                          co.name.trim().toLowerCase());
                    return (
                      <CommandItem
                        key={co._id}
                        value={`company:${co._id}:${co.name}`}
                        onSelect={() => {
                          onChange({ companyId: co._id, companyName: co.name });
                          handleOpenChange(false);
                        }}
                      >
                        <Check
                          className={cn(
                            "size-3.5 shrink-0",
                            isSelected ? "opacity-100" : "opacity-0",
                          )}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-medium">
                            {co.name}
                          </div>
                          {(co.domain || co.industry) && (
                            <div className="truncate text-[10px] text-muted-foreground">
                              {[co.domain, co.industry].filter(Boolean).join(" · ")}
                            </div>
                          )}
                        </div>
                      </CommandItem>
                    );
                  })}
                </CommandGroup>
              )}

              {trimmedQuery.length > 0 && !hasExactMatch && (
                <CommandGroup>
                  <CommandItem
                    key="__create__"
                    value={`__create__:${trimmedQuery}`}
                    onSelect={() => {
                      onChange({
                        companyId: undefined,
                        companyName: trimmedQuery,
                      });
                      handleOpenChange(false);
                    }}
                  >
                    <Plus className="size-3.5 shrink-0 text-primary" />
                    <span className="truncate text-xs">
                      Create &ldquo;{trimmedQuery}&rdquo; on save
                    </span>
                  </CommandItem>
                </CommandGroup>
              )}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>

      {hasValue && !disabled && (
        <button
          type="button"
          aria-label="Clear company"
          title="Clear company"
          onClick={(e) => {
            e.stopPropagation();
            onChange({ companyId: undefined, companyName: "" });
          }}
          className="absolute right-7 inline-flex size-5 cursor-pointer items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <X className="size-3" />
        </button>
      )}
    </div>
  );
}
