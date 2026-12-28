import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  computeNextThemePreference,
  computeRadialClipRadius,
  resolveTheme,
} from "./theme.ts";

describe("theme mode helpers", () => {
  it("resolves explicit overrides and falls back to system preference", () => {
    assert.equal(resolveTheme("system", false), "light");
    assert.equal(resolveTheme("system", true), "dark");
    assert.equal(resolveTheme("light", true), "light");
    assert.equal(resolveTheme("dark", false), "dark");
  });

  it("switches to literal override when diverging from OS and clears back to system when matching OS", () => {
    // OS is light -> user turns dark (store "dark") -> toggles again (back to "system")
    assert.equal(computeNextThemePreference("light", false), "dark");
    assert.equal(computeNextThemePreference("dark", false), "system");

    // OS is dark -> user turns light (store "light") -> toggles again (back to "system")
    assert.equal(computeNextThemePreference("dark", true), "light");
    assert.equal(computeNextThemePreference("light", true), "system");
  });

  it("computes the exact farthest corner radius for circular reveal clip-path", () => {
    assert.equal(computeRadialClipRadius(0, 0, 1200, 900), 1500);
    assert.equal(Math.round(computeRadialClipRadius(1100, 30, 1200, 800)), 1343);
  });
});
