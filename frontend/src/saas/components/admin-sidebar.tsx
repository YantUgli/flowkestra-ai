import { useState, type ReactNode } from "react";
import { useAuthActions } from "@convex-dev/auth/react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  ALargeSmall,
  ArrowLeft,
  Building2,
  ChevronDown,
  ChevronsUpDown,
  LayoutDashboard,
  LogOut,
  Moon,
  Receipt,
  ScrollText,
  Settings,
  Sparkles,
  Sun,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar.tsx";
import { SignInButton } from "@/components/ui/signin.tsx";
import { useTheme } from "@/components/providers/theme-context.ts";
import { useAuth } from "@/hooks/use-auth.ts";
import { useFontScale } from "@/hooks/use-font-scale.ts";

export type AdminSection =
  | "overview"
  | "businesses"
  | "orders"
  | "plans"
  | "builder-gaps"
  | "audit"
  | "settings";

type AdminNavItem = {
  id: AdminSection;
  label: string;
  icon: LucideIcon;
};

type AdminNavGroup = {
  key: string;
  label: string;
  items: AdminNavItem[];
};

const OVERVIEW_ITEM: AdminNavItem = {
  id: "overview",
  label: "Overview",
  icon: LayoutDashboard,
};

const NAV_GROUPS: AdminNavGroup[] = [
  {
    key: "customers-billing",
    label: "Customers & Billing",
    items: [
      { id: "businesses", label: "Businesses", icon: Building2 },
      { id: "orders", label: "Orders", icon: Receipt },
      { id: "plans", label: "Plans & Credits", icon: Sparkles },
    ],
  },
  {
    key: "system",
    label: "System",
    items: [
      { id: "builder-gaps", label: "Builder Gaps", icon: Wrench },
      { id: "audit", label: "Activity Log", icon: ScrollText },
      { id: "settings", label: "Platform Config", icon: Settings },
    ],
  },
];

const COLLAPSED_STORAGE_KEY = "omni-cowork:admin-sidebar-collapsed-groups-v1";

const navButtonClasses =
  "h-8 cursor-pointer rounded-lg px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground data-[active=true]:bg-sidebar-accent data-[active=true]:text-sidebar-accent-foreground data-[active=true]:font-semibold data-[active=true]:shadow-[inset_2px_0_0_var(--primary)] [&>svg]:size-3.5";

function loadCollapsedGroups(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(COLLAPSED_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

function getInitials(nameOrEmail: string): string {
  const parts = nameOrEmail
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return nameOrEmail.slice(0, 2).toUpperCase() || "ME";
}

function CollapsibleSidebarSection({
  label,
  count,
  open,
  onOpenChange,
  children,
}: {
  label: string;
  count: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}) {
  return (
    <Collapsible open={open} onOpenChange={onOpenChange} className="group/collapsible">
      <SidebarGroup className="px-2.5 py-0 pt-4">
        <SidebarGroupLabel
          asChild
          className="h-7 cursor-pointer justify-between rounded-md px-2 text-[11px] font-medium text-muted-foreground/85 transition-colors hover:bg-foreground/5 hover:text-foreground"
        >
          <CollapsibleTrigger
            type="button"
            aria-label={`Toggle ${label} section`}
          >
            <span className="flex min-w-0 items-center gap-2">
              <span className="truncate">{label}</span>
              {!open && (
                <span className="rounded-full bg-foreground/8 px-1.5 text-[10px] font-medium text-muted-foreground">
                  {count}
                </span>
              )}
            </span>
            <ChevronDown className="!size-3.5 shrink-0 text-muted-foreground opacity-0 transition-all duration-150 group-hover/collapsible:opacity-70 group-data-[state=closed]/collapsible:-rotate-90 group-data-[state=closed]/collapsible:opacity-70 focus-visible:opacity-70" />
          </CollapsibleTrigger>
        </SidebarGroupLabel>
        <CollapsibleContent className="pt-0.5">
          <SidebarGroupContent>{children}</SidebarGroupContent>
        </CollapsibleContent>
      </SidebarGroup>
    </Collapsible>
  );
}

export function AdminSidebar({
  activeSection,
  onSelectSection,
  brandName,
  pendingApprovals = 0,
  openBuilderGaps = 0,
}: {
  activeSection: AdminSection;
  onSelectSection: (section: AdminSection) => void;
  brandName?: string;
  pendingApprovals?: number;
  openBuilderGaps?: number;
}) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { signOut } = useAuthActions();
  const { resolvedTheme, setTheme } = useTheme();
  const { setOpenMobile } = useSidebar();
  const [signingOut, setSigningOut] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>(
    loadCollapsedGroups,
  );
  const closeMobile = () => setOpenMobile(false);

  const isDarkTheme = resolvedTheme === "dark";
  const {
    fontScale,
    canDecrease: canDecreaseFont,
    canIncrease: canIncreaseFont,
    decrease: decreaseFont,
    increase: increaseFont,
    reset: resetFont,
  } = useFontScale();

  const resolvedBrandName = brandName?.trim() || "Flowkestra";
  const displayName = user?.profile.name?.trim() || user?.profile.email || "Account";
  const firstName = displayName.split(/\s+/)[0] || displayName;

  const setGroupOpen = (groupKey: string, open: boolean) => {
    setCollapsedGroups((prev) => {
      const next = { ...prev, [groupKey]: !open };
      try {
        localStorage.setItem(COLLAPSED_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage write failures (e.g. private browsing quota).
      }
      return next;
    });
  };

  const handleSelect = (section: AdminSection) => {
    closeMobile();
    onSelectSection(section);
  };

  const handleSignOut = async () => {
    if (signingOut) return;
    try {
      setSigningOut(true);
      await signOut();
    } catch (err) {
      console.error("Sign out error:", err);
      toast.error("Could not sign out");
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <Sidebar>
      <SidebarHeader className="gap-0 p-0">
        <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-sidebar-border/70 px-3">
          <button
            type="button"
            onClick={() => handleSelect("overview")}
            className="flex min-w-0 cursor-pointer items-center gap-2 text-left"
          >
            <img
              src="/brand/fk-logo-symbol-multicolor.svg"
              alt=""
              width={20}
              height={20}
              className="size-5 shrink-0 object-contain"
            />
            <span className="truncate text-xs font-semibold tracking-tight text-foreground">
              {resolvedBrandName}
            </span>
          </button>
          <span className="shrink-0 rounded-md bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">
            Admin
          </span>
        </div>
      </SidebarHeader>

      <SidebarContent className="gap-0 pb-2">
        {/* Top Anchor: Overview */}
        <SidebarGroup className="px-2.5 py-1 pt-2.5">
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                isActive={activeSection === OVERVIEW_ITEM.id}
                tooltip={OVERVIEW_ITEM.label}
                className={navButtonClasses}
                onClick={() => handleSelect(OVERVIEW_ITEM.id)}
              >
                <OVERVIEW_ITEM.icon />
                <span className="flex-1 truncate">{OVERVIEW_ITEM.label}</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroup>

        {/* Customers & Billing → System */}
        {NAV_GROUPS.map((group) => (
          <CollapsibleSidebarSection
            key={group.key}
            label={group.label}
            count={group.items.length}
            open={!collapsedGroups[group.key]}
            onOpenChange={(open) => setGroupOpen(group.key, open)}
          >
            <SidebarMenu className="gap-0.5">
              {group.items.map((item) => {
                const badgeCount =
                  item.id === "orders"
                    ? pendingApprovals
                    : item.id === "builder-gaps"
                      ? openBuilderGaps
                      : 0;
                const showBadge = badgeCount > 0;
                const badgeLabel = badgeCount > 99 ? "99+" : String(badgeCount);
                return (
                  <SidebarMenuItem key={item.id}>
                    <SidebarMenuButton
                      isActive={activeSection === item.id}
                      tooltip={item.label}
                      className={navButtonClasses}
                      onClick={() => handleSelect(item.id)}
                    >
                      <item.icon />
                      <span className="flex-1 truncate">{item.label}</span>
                      {showBadge && (
                        <span className="shrink-0 rounded-full bg-primary/15 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-primary tabular-nums">
                          {badgeLabel}
                        </span>
                      )}
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </CollapsibleSidebarSection>
        ))}

        {/* Quiet bottom utility link */}
        <SidebarGroup className="mt-auto border-t border-sidebar-border/60 px-2.5 py-2">
          <SidebarMenu className="gap-0.5">
            <SidebarMenuItem>
              <SidebarMenuButton
                tooltip="Back to App"
                className={navButtonClasses}
                onClick={() => {
                  closeMobile();
                  navigate("/");
                }}
              >
                <ArrowLeft />
                <span className="flex-1 truncate">Back to App</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="gap-2 border-t border-sidebar-border/60 p-2">
        {user ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Account menu"
                className="flex w-full min-w-0 cursor-pointer items-center gap-2.5 rounded-lg px-2 py-2 text-left transition-colors hover:bg-foreground/5"
              >
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-foreground/12 text-[11px] font-semibold text-foreground">
                  {getInitials(displayName)}
                </span>
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
                  {displayName}
                </span>
                <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="start" sideOffset={6} className="w-56">
              <DropdownMenuLabel className="font-normal text-muted-foreground">
                Signed in as <span className="font-semibold text-foreground">{firstName}</span>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="cursor-pointer gap-2.5"
                onSelect={() => setTheme(isDarkTheme ? "light" : "dark")}
              >
                {isDarkTheme ? (
                  <Sun className="size-4 text-muted-foreground" />
                ) : (
                  <Moon className="size-4 text-muted-foreground" />
                )}
                <span>{isDarkTheme ? "Light mode" : "Dark mode"}</span>
              </DropdownMenuItem>
              <div
                className="flex items-center justify-between gap-2 px-2 py-1.5 text-sm"
                role="group"
                aria-label="Text size"
              >
                <span className="flex items-center gap-2.5 text-foreground">
                  <ALargeSmall className="size-4 text-muted-foreground" />
                  <span>Text size</span>
                </span>
                <div className="inline-flex items-center rounded-md border border-border/80 bg-muted/40 p-0.5">
                  <button
                    type="button"
                    disabled={!canDecreaseFont}
                    onClick={decreaseFont}
                    aria-label="Decrease text size"
                    title="Smaller text"
                    className="flex h-6 w-6 cursor-pointer items-center justify-center rounded text-[11px] font-semibold text-foreground transition-colors hover:bg-foreground/10 disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    A−
                  </button>
                  <button
                    type="button"
                    onClick={resetFont}
                    disabled={fontScale === 100}
                    aria-label={`Text size ${fontScale} percent. Click to reset to 100 percent`}
                    title={fontScale === 100 ? "Default size" : "Reset to 100%"}
                    className="h-6 min-w-10 cursor-pointer rounded px-1 text-center text-[11px] font-medium text-muted-foreground tabular-nums transition-colors hover:bg-foreground/10 hover:text-foreground disabled:cursor-default disabled:hover:bg-transparent disabled:hover:text-muted-foreground"
                  >
                    {fontScale}%
                  </button>
                  <button
                    type="button"
                    disabled={!canIncreaseFont}
                    onClick={increaseFont}
                    aria-label="Increase text size"
                    title="Larger text"
                    className="flex h-6 w-6 cursor-pointer items-center justify-center rounded text-[11px] font-semibold text-foreground transition-colors hover:bg-foreground/10 disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    A+
                  </button>
                </div>
              </div>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="destructive"
                disabled={signingOut}
                className="cursor-pointer gap-2.5"
                onSelect={() => void handleSignOut()}
              >
                <LogOut className="size-4" />
                <span>{signingOut ? "Signing Out..." : "Sign Out"}</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          <SignInButton variant="ghost" size="sm" className="justify-start" />
        )}
      </SidebarFooter>
    </Sidebar>
  );
}
