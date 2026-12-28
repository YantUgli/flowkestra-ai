import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isPointInSafeTriangle } from "./safeTriangle.ts";

describe("safe triangle submenu guard", () => {
  const submenu = { left: 260, top: 400, right: 480, bottom: 680 };
  const origin = { x: 200, y: 650 };

  it("keeps submenu open while moving diagonally toward it", () => {
    assert.equal(isPointInSafeTriangle({ x: 235, y: 540 }, origin, submenu), true);
  });

  it("closes submenu when pointer moves clearly away from it", () => {
    assert.equal(isPointInSafeTriangle({ x: 120, y: 300 }, origin, submenu), false);
    assert.equal(isPointInSafeTriangle({ x: 210, y: 740 }, origin, submenu), false);
  });
});
