import type { LiveRole } from "./types.ts";

export type MenuKey =
  | "home"
  | "campaign"
  | "approvals"
  | "profile"
  | "marketing"
  | "creative"
  | "sales"
  | "back-office"
  | "projects"
  | "meeting"
  | "lounge"
  | "ai-team"
  | "vault";

export interface MenuItem {
  key: MenuKey;
  label: string;
  path: string; // path after /w/:id, "" for home
}

export const MENU_ITEMS: Record<MenuKey, MenuItem> = {
  home: { key: "home", label: "Beranda", path: "" },
  campaign: { key: "campaign", label: "Campaign", path: "/live/campaign" },
  approvals: { key: "approvals", label: "Persetujuan", path: "/live/persetujuan" },
  profile: { key: "profile", label: "Profil usaha", path: "/live/profil" },
  marketing: { key: "marketing", label: "Marketing", path: "/marketing" },
  creative: { key: "creative", label: "Studio konten", path: "/creative-social" },
  sales: { key: "sales", label: "Penjualan", path: "/sales-ops" },
  "back-office": {
    key: "back-office",
    label: "Penawaran & invoice",
    path: "/back-office",
  },
  projects: { key: "projects", label: "Proyek", path: "/rooms" },
  meeting: { key: "meeting", label: "Ruang rapat", path: "/meeting" },
  lounge: { key: "lounge", label: "Ruang santai", path: "/lounge" },
  "ai-team": { key: "ai-team", label: "Asisten AI", path: "/agents" },
  vault: { key: "vault", label: "Dokumen & aturan", path: "/knowledge" },
};

const MAIN_BY_ROLE: Record<LiveRole, readonly MenuKey[]> = {
  owner: ["home", "campaign", "approvals", "profile"],
  kreatif: ["home", "campaign", "creative"],
  marketing: ["home", "campaign", "marketing", "creative"],
  sales: ["home", "campaign", "sales"],
};

const TOOLS_ORDER: readonly MenuKey[] = [
  "marketing",
  "creative",
  "sales",
  "back-office",
  "projects",
  "meeting",
  "lounge",
  "ai-team",
  "vault",
  "approvals",
  "profile",
];

const SESSION_ONLY_KEYS: ReadonlySet<MenuKey> = new Set([
  "campaign",
  "approvals",
  "profile",
]);

export function buildMenu(role: LiveRole | null): {
  main: MenuKey[];
  tools: MenuKey[];
} {
  const main: MenuKey[] = role === null ? ["home"] : [...MAIN_BY_ROLE[role]];
  const mainSet = new Set<MenuKey>(main);
  const tools = TOOLS_ORDER.filter((key) => {
    if (mainSet.has(key)) return false;
    // These pages require a live campaign session.
    if (role === null && SESSION_ONLY_KEYS.has(key)) return false;
    return true;
  });
  return { main, tools };
}

export function isToolsOpenByDefault(
  role: LiveRole | null,
  pathname: string,
  workspaceId: string,
): boolean {
  if (role === null) return true;
  if (!workspaceId) return false;

  const { tools } = buildMenu(role);
  const cleanPath = pathname.split(/[?#]/)[0] ?? pathname;
  const base = `/w/${workspaceId}`;

  return tools.some((key) => {
    const prefix = `${base}${MENU_ITEMS[key].path}`;
    return cleanPath === prefix || cleanPath.startsWith(`${prefix}/`);
  });
}
