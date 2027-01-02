import { useEffect, useState, type ReactNode } from "react";
import { useAuthActions } from "@convex-dev/auth/react";
import { useQuery } from "convex/react";
import { Link, NavLink, useLocation, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import {
  ALargeSmall,
  Bot,
  Brain,
  Briefcase,
  ChevronDown,
  ChevronsUpDown,
  Coffee,
  FolderKanban,
  Home,
  LogOut,
  Megaphone,
  Moon,
  Palette,
  Presentation,
  Receipt,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  User,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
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
import { useFontScale } from "@/hooks/use-font-scale.ts";
import WhatsappReceivingToggle from "@/components/whatsapp-receiving-toggle.tsx";
import { SUPPORT_ITEM } from "@/lib/agent-nav.ts";
import { useAuth } from "@/hooks/use-auth.ts";
import { isModuleEffectivelyVisible } from "@/convex/lib/workspace_settings.ts";
import { useOptionalWorkspaceSession } from "../_lib/workspace-session-context.tsx";
import { useLiveSession } from "@/live/use-live.ts";
import RoleSwitcher from "../../live/role-switcher.tsx";
import WorkspaceCommandBar from "./command-bar.tsx";
import WorkspaceSwitcher from "./workspace-switcher.tsx";

type NavLinkItem = {
  to: string;
  label: string;
  icon: LucideIcon;
  badge?: string;
};

type NavGroup = {
  key: string;
  label: string;
  links: NavLinkItem[];
};

const HOME_LINK: NavLinkItem = { to: "", label: "Home", icon: Home };

const NAV_GROUPS: NavGroup[] = [
  {
    key: "workrooms",
    label: "Workrooms",
    links: [
      { to: "/rooms", label: "Projects", icon: FolderKanban },
      { to: "/meeting", label: "Meeting Room", icon: Presentation },
      { to: "/lounge", label: "The Lounge", icon: Coffee },
    ],
  },
  {
    key: "departments",
    label: "Departments",
    links: [
      { to: "/marketing", label: "Marketing", icon: Megaphone },
      { to: "/creative-social", label: "Creative & Social Media", icon: Palette },
      { to: "/sales-ops", label: "Sales & Ops", icon: Briefcase },
      { to: "/back-office", label: "Back Office", icon: Receipt },
    ],
  },
  {
    key: "ai-office",
    label: "AI Office",
    links: [
      { to: "/agents", label: "AI Team", icon: Bot },
      { to: "/knowledge", label: "Company Vault", icon: Brain },
    ],
  },
];

const COLLAPSED_STORAGE_KEY = "omni-cowork:sidebar-collapsed-groups-v2";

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

function isMacPlatform(): boolean {
  if (typeof navigator === "undefined") return false;
  const platform =
    (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData
      ?.platform ??
    navigator.platform ??
    navigator.userAgent;
  return /mac|iphone|ipad|ipod/i.test(platform);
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

const navButtonClasses =
  "h-9 cursor-pointer rounded-lg px-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground data-[active=true]:bg-sidebar-accent data-[active=true]:font-medium data-[active=true]:text-sidebar-accent-foreground data-[active=true]:shadow-[inset_2px_0_0_var(--primary)]";

export default function WorkspaceSidebar() {
  const { workspaceId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { signOut } = useAuthActions();
  const { resolvedTheme, setTheme } = useTheme();
  const { setOpenMobile } = useSidebar();
  const [signingOut, setSigningOut] = useState(false);
  const [commandBarOpen, setCommandBarOpen] = useState(false);
  const isMac = isMacPlatform();
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>(
    loadCollapsedGroups,
  );
  const wsId = workspaceId as Id<"workspaces">;
  const liveSession = useLiveSession();
  const session = useOptionalWorkspaceSession();
  const queriedWorkspace = useQuery(
    api.workspaces.get,
    !session && wsId ? { workspaceId: wsId } : "skip",
  );
  const workspace = session ? session.workspace : queriedWorkspace;
  const defaults = useQuery(
    api.workspaces.getDefaults,
    wsId ? { workspaceId: wsId } : "skip",
  );
  const brandData = useQuery(
    api.documents.getBrandAndTemplates,
    wsId ? { workspaceId: wsId } : "skip",
  );
  const billing = useQuery(api.billing.get, wsId ? { workspaceId: wsId } : "skip");
  const adminAccess = useQuery(api.saas.admin.getAdminAccess, {});
  const isPlatformAdmin = Boolean(adminAccess?.isAdmin);
  const builderGapCounts = useQuery(
    api.builder_gaps.getOpenCount,
    isPlatformAdmin ? {} : "skip",
  );
  const openBuilderGaps = builderGapCounts?.openCount ?? 0;
  const closeMobile = () => setOpenMobile(false);

  const [isDarkDom, setIsDarkDom] = useState(() =>
    typeof document !== "undefined" ? document.documentElement.classList.contains("dark") : true,
  );
  useEffect(() => {
    if (typeof document === "undefined") return;
    const obs = new MutationObserver(() => {
      setIsDarkDom(document.documentElement.classList.contains("dark"));
    });
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => obs.disconnect();
  }, []);

  const clientBrandName =
    brandData?.brandKit?.companyName?.trim() || workspace?.name?.trim() || "Omnicorp.";
  const lightLogo =
    brandData?.brandKit?.logoLightUrl?.trim() || brandData?.brandKit?.logoUrl?.trim() || "";
  const darkLogo = brandData?.brandKit?.logoDarkUrl?.trim() || "";
  const clientLogoUrl = isDarkDom ? darkLogo || lightLogo : lightLogo || darkLogo;
  const clientAccent = brandData?.brandKit?.accentColor || "#2563eb";
  const isDarkTheme = resolvedTheme === "dark";
  const {
    fontScale,
    canDecrease: canDecreaseFont,
    canIncrease: canIncreaseFont,
    decrease: decreaseFont,
    increase: increaseFont,
    reset: resetFont,
  } = useFontScale();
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

  const handleSignOut = async () => {
    if (signingOut) return;
    try {
      setSigningOut(true);
      await signOut();
      if (typeof window !== "undefined" && window.location.pathname.startsWith("/w/")) {
        window.location.assign("/");
      }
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
        {/* Slim top bar matching TopBar height (h-12) with quiet branding + WhatsApp On/Off pill */}
        <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-sidebar-border/70 px-3">
          <div className="flex min-w-0 items-center gap-1.5 opacity-55">
            <svg
              viewBox="0 0 16 16"
              fill="none"
              aria-hidden="true"
              className="size-3 shrink-0 text-muted-foreground"
            >
              <circle cx="8" cy="8" r="5.5" stroke="currentColor" strokeWidth="1.6" />
              <circle cx="8" cy="8" r="1.5" fill="currentColor" />
            </svg>
            <span className="truncate text-[10px] font-light tracking-[0.2em] text-muted-foreground uppercase">
              GROWTH AGENT
            </span>
          </div>
          {wsId && (
            <div className="shrink-0">
              <WhatsappReceivingToggle workspaceId={wsId} />
            </div>
          )}
        </div>

        {/* Single merged company logo + name + workspace switcher */}
        <div className="space-y-2 px-2.5 pt-3 pb-1.5">
          <WorkspaceSwitcher
            workspaceId={wsId}
            brandName={clientBrandName}
            logoUrl={clientLogoUrl}
            accentColor={clientAccent}
            onNavigate={closeMobile}
          />
          {wsId && (
            <button
              type="button"
              onClick={() => setCommandBarOpen(true)}
              aria-label="Open quick search"
              className="flex h-8 w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-sidebar-border/70 bg-background/40 px-2.5 text-xs text-muted-foreground transition-colors hover:border-border hover:bg-foreground/5 hover:text-foreground"
            >
              <span className="flex min-w-0 items-center gap-2">
                <Search className="size-3.5 shrink-0 opacity-75" aria-hidden="true" />
                <span className="truncate">Search</span>
              </span>
              <kbd className="shrink-0 rounded border border-border/70 bg-muted/60 px-1.5 py-0.5 font-mono text-[10px] font-medium text-muted-foreground">
                {isMac ? "⌘K" : "Ctrl+K"}
              </kbd>
            </button>
          )}
        </div>
      </SidebarHeader>

      <SidebarContent className="gap-0 pb-2">
        {/* Top Anchor: Home */}
        <SidebarGroup className="px-2.5 py-1">
          <SidebarMenu>
            <SidebarMenuItem>
              <NavLink
                to={`/w/${wsId}`}
                end
                className="block w-full"
                onClick={closeMobile}
              >
                {({ isActive }) => (
                  <SidebarMenuButton
                    isActive={isActive}
                    tooltip={HOME_LINK.label}
                    className={navButtonClasses}
                    asChild
                  >
                    <span className="flex w-full items-center gap-2.5">
                      <HOME_LINK.icon />
                      <span className="flex-1 truncate">{HOME_LINK.label}</span>
                    </span>
                  </SidebarMenuButton>
                )}
              </NavLink>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroup>

        {liveSession && wsId && (
          <SidebarGroup className="px-2.5 py-0 pt-4">
            <SidebarGroupLabel className="h-7 px-2 text-[11px] font-medium text-muted-foreground/85">
              Campaign
            </SidebarGroupLabel>
            <SidebarGroupContent className="pt-0.5">
              <SidebarMenu className="gap-0.5">
                {[
                  { to: "/live/campaign", label: "Campaign", icon: Megaphone },
                  { to: "/live/profil", label: "Profil perusahaan", icon: Briefcase },
                  { to: "/live/persetujuan", label: "Persetujuan", icon: ShieldCheck },
                ].map((link) => (
                  <SidebarMenuItem key={link.to}>
                    <NavLink
                      to={`/w/${wsId}${link.to}`}
                      className="block w-full"
                      onClick={closeMobile}
                    >
                      {({ isActive }) => (
                        <SidebarMenuButton
                          isActive={isActive}
                          tooltip={link.label}
                          className={navButtonClasses}
                          asChild
                        >
                          <span className="flex w-full items-center gap-2.5">
                            <link.icon />
                            <span className="flex-1 truncate">{link.label}</span>
                          </span>
                        </SidebarMenuButton>
                      )}
                    </NavLink>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
              <RoleSwitcher />
            </SidebarGroupContent>
          </SidebarGroup>
        )}

        {/* Workrooms → Departments → AI Office */}
        {NAV_GROUPS.map((group) => {
          const enabledModules = defaults?.enabledModules;
          const enabledTabs = defaults?.enabledTabs;
          const visibleLinks = group.links.filter((link) => {
            if (group.key === "workrooms" && link.to === "/lounge") {
              return isModuleEffectivelyVisible(enabledModules, enabledTabs, "lounge");
            }
            if (group.key === "departments") {
              if (link.to === "/marketing") {
                return isModuleEffectivelyVisible(enabledModules, enabledTabs, "marketing");
              }
              if (link.to === "/creative-social") {
                return isModuleEffectivelyVisible(enabledModules, enabledTabs, "creativeSocial");
              }
              if (link.to === "/sales-ops") {
                return isModuleEffectivelyVisible(enabledModules, enabledTabs, "salesOps");
              }
              if (link.to === "/back-office") {
                return isModuleEffectivelyVisible(enabledModules, enabledTabs, "backOffice");
              }
            }
            return true;
          });
          if (visibleLinks.length === 0) return null;
          return (
            <CollapsibleSidebarSection
              key={group.key}
              label={group.label}
              count={visibleLinks.length}
              open={!collapsedGroups[group.key]}
              onOpenChange={(open) => setGroupOpen(group.key, open)}
            >
              <SidebarMenu className="gap-0.5">
                {visibleLinks.map((link) => (
                  <SidebarMenuItem key={link.to}>
                    <NavLink
                      to={`/w/${wsId}${link.to}`}
                      className="block w-full"
                      onClick={closeMobile}
                    >
                      {({ isActive }) => (
                        <SidebarMenuButton
                          isActive={isActive}
                          tooltip={link.label}
                          className={navButtonClasses}
                          asChild
                        >
                          <span className="flex w-full items-center gap-2.5">
                            <link.icon />
                            <span className="flex-1 truncate">{link.label}</span>
                            {link.badge && (
                              <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                                {link.badge}
                              </span>
                            )}
                          </span>
                        </SidebarMenuButton>
                      )}
                    </NavLink>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </CollapsibleSidebarSection>
          );
        })}

        {/* Quiet bottom utility links */}
        <SidebarGroup className="mt-auto border-t border-sidebar-border/60 px-2.5 py-2">
          <SidebarMenu className="gap-0.5">
            <SidebarMenuItem>
              <NavLink
                to={`/w/${wsId}/settings`}
                className="block w-full"
                onClick={closeMobile}
              >
                {({ isActive }) => (
                  <SidebarMenuButton
                    isActive={isActive}
                    tooltip="Settings"
                    className="h-8 cursor-pointer rounded-lg px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground data-[active=true]:bg-sidebar-accent data-[active=true]:text-sidebar-accent-foreground data-[active=true]:shadow-[inset_2px_0_0_var(--primary)] [&>svg]:size-3.5"
                    asChild
                  >
                    <span className="flex w-full items-center gap-2.5">
                      <Settings />
                      <span className="flex-1 truncate">Settings</span>
                    </span>
                  </SidebarMenuButton>
                )}
              </NavLink>
            </SidebarMenuItem>
            <SidebarMenuItem>
              <SidebarMenuButton
                isActive={location.pathname.endsWith("/support")}
                tooltip={SUPPORT_ITEM.label}
                className="h-8 cursor-pointer rounded-lg px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground data-[active=true]:bg-sidebar-accent data-[active=true]:text-sidebar-accent-foreground data-[active=true]:shadow-[inset_2px_0_0_var(--primary)] [&>svg]:size-3.5"
                onClick={() => {
                  closeMobile();
                  navigate(`/w/${wsId}/support`);
                }}
              >
                <SUPPORT_ITEM.icon />
                <span className="flex-1 truncate">{SUPPORT_ITEM.label}</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="min-h-[6.375rem] justify-end gap-2 border-t border-sidebar-border/60 px-2.5 pt-2 pb-3">
        {wsId && billing?.plan === "free" && (
          <Link
            to={`/w/${wsId}/settings?tab=billing`}
            onClick={closeMobile}
            className="flex items-center justify-between rounded-lg border border-border/70 bg-muted/40 px-2.5 py-1.5 text-[11px] font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:bg-primary/10 hover:text-foreground"
          >
            <span>Free Plan</span>
            <span className="font-semibold text-primary">Upgrade →</span>
          </Link>
        )}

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
                onSelect={() => {
                  closeMobile();
                  navigate(`/w/${wsId}/account`);
                }}
              >
                <User className="size-4 text-muted-foreground" />
                <span>My Account</span>
              </DropdownMenuItem>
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
              {isPlatformAdmin && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    className="cursor-pointer justify-between gap-2.5"
                    onSelect={() => {
                      closeMobile();
                      navigate("/admin?section=builder-gaps");
                    }}
                  >
                    <span className="flex items-center gap-2.5">
                      <Wrench className="size-4 text-muted-foreground" />
                      <span>Builder Gap Inbox</span>
                    </span>
                    {openBuilderGaps > 0 && (
                      <span className="rounded-full bg-primary/15 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-primary tabular-nums">
                        {openBuilderGaps > 99 ? "99+" : openBuilderGaps}
                      </span>
                    )}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    className="cursor-pointer gap-2.5"
                    onSelect={() => {
                      closeMobile();
                      navigate("/admin");
                    }}
                  >
                    <ShieldCheck className="size-4 text-muted-foreground" />
                    <span>Platform Admin</span>
                  </DropdownMenuItem>
                </>
              )}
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
      {wsId && (
        <WorkspaceCommandBar
          workspaceId={wsId}
          enabledModules={defaults?.enabledModules}
          enabledTabs={defaults?.enabledTabs}
          open={commandBarOpen}
          onOpenChange={setCommandBarOpen}
          onNavigate={closeMobile}
        />
      )}
    </Sidebar>
  );
}
