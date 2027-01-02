import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  MENU_ITEMS,
  buildMenu,
  isToolsOpenByDefault,
  type MenuKey,
} from "./menu.ts";
import type { LiveRole } from "./types.ts";

const ALL_KEYS = Object.keys(MENU_ITEMS) as MenuKey[];
const ALL_ROLES: LiveRole[] = ["owner", "kreatif", "marketing", "sales"];

const EXISTING_SIDEBAR_PATHS = [
  "",
  "/rooms",
  "/meeting",
  "/lounge",
  "/marketing",
  "/creative-social",
  "/sales-ops",
  "/back-office",
  "/agents",
  "/knowledge",
  "/live/campaign",
  "/live/profil",
  "/live/persetujuan",
];

describe("buildMenu", () => {
  it("returns the expected main and tools order for every role", () => {
    assert.deepEqual(buildMenu("owner"), {
      main: ["home", "campaign", "approvals", "profile"],
      tools: [
        "marketing",
        "creative",
        "sales",
        "back-office",
        "projects",
        "meeting",
        "lounge",
        "ai-team",
        "vault",
      ],
    });

    assert.deepEqual(buildMenu("kreatif"), {
      main: ["home", "campaign", "creative"],
      tools: [
        "marketing",
        "sales",
        "back-office",
        "projects",
        "meeting",
        "lounge",
        "ai-team",
        "vault",
        "approvals",
        "profile",
      ],
    });

    assert.deepEqual(buildMenu("marketing"), {
      main: ["home", "campaign", "marketing", "creative"],
      tools: [
        "sales",
        "back-office",
        "projects",
        "meeting",
        "lounge",
        "ai-team",
        "vault",
        "approvals",
        "profile",
      ],
    });

    assert.deepEqual(buildMenu("sales"), {
      main: ["home", "campaign", "sales"],
      tools: [
        "marketing",
        "creative",
        "back-office",
        "projects",
        "meeting",
        "lounge",
        "ai-team",
        "vault",
        "approvals",
        "profile",
      ],
    });
  });

  it("shows only home in main and excludes session-only pages when role is null", () => {
    assert.deepEqual(buildMenu(null), {
      main: ["home"],
      tools: [
        "marketing",
        "creative",
        "sales",
        "back-office",
        "projects",
        "meeting",
        "lounge",
        "ai-team",
        "vault",
      ],
    });
  });

  it("contains every key exactly once across main and tools for every role", () => {
    for (const role of ALL_ROLES) {
      const { main, tools } = buildMenu(role);
      const combined = [...main, ...tools];
      assert.equal(combined.length, ALL_KEYS.length);
      assert.equal(new Set(combined).size, ALL_KEYS.length);
      assert.deepEqual([...combined].sort(), [...ALL_KEYS].sort());
    }
  });

  it("contains every non-session key exactly once for null role", () => {
    const { main, tools } = buildMenu(null);
    const combined = [...main, ...tools];
    const expected = ALL_KEYS.filter(
      (key) => key !== "campaign" && key !== "approvals" && key !== "profile",
    );
    assert.equal(combined.length, expected.length);
    assert.equal(new Set(combined).size, expected.length);
    assert.deepEqual([...combined].sort(), [...expected].sort());
  });
});

describe("MENU_ITEMS", () => {
  it("keeps every path from the previous sidebar", () => {
    const menuPaths = new Set(Object.values(MENU_ITEMS).map((item) => item.path));
    for (const path of EXISTING_SIDEBAR_PATHS) {
      assert.ok(menuPaths.has(path), `Missing path in MENU_ITEMS: "${path}"`);
    }
  });
});

describe("isToolsOpenByDefault", () => {
  it("is true when role is null", () => {
    assert.equal(isToolsOpenByDefault(null, "/w/ws1", "ws1"), true);
    assert.equal(isToolsOpenByDefault(null, "/w/ws1/marketing", "ws1"), true);
  });

  it("is true when pathname is a tool page or nested under a tool page", () => {
    assert.equal(isToolsOpenByDefault("owner", "/w/ws1/marketing", "ws1"), true);
    assert.equal(
      isToolsOpenByDefault("owner", "/w/ws1/marketing/projects/1", "ws1"),
      true,
    );
    assert.equal(
      isToolsOpenByDefault("kreatif", "/w/ws1/live/persetujuan", "ws1"),
      true,
    );
    assert.equal(
      isToolsOpenByDefault("marketing", "/w/ws1/sales-ops/inbox", "ws1"),
      true,
    );
  });

  it("is false for main pages and similar path prefixes", () => {
    assert.equal(isToolsOpenByDefault("owner", "/w/ws1", "ws1"), false);
    assert.equal(
      isToolsOpenByDefault("owner", "/w/ws1/live/campaign", "ws1"),
      false,
    );
    assert.equal(
      isToolsOpenByDefault("marketing", "/w/ws1/marketing", "ws1"),
      false,
    );
    assert.equal(
      isToolsOpenByDefault("owner", "/w/ws1/marketing-x", "ws1"),
      false,
    );
    assert.equal(
      isToolsOpenByDefault("owner", "/w/ws1/marketing-extra/1", "ws1"),
      false,
    );
    assert.equal(
      isToolsOpenByDefault("owner", "/w/other/marketing", "ws1"),
      false,
    );
  });
});
