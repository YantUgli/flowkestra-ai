import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildDecodeFrame,
  computeCarouselDepthPose,
  computeFanOutTransform,
  computeRubberBandOffset,
  computeToastStackPose,
  resolveMotionEnabled,
  splitOdometerTokens,
} from "./motionPhysics.ts";

describe("motionPhysics pure helpers", () => {
  it("splits formatted rupiah and percent strings into odometer digit and static tokens", () => {
    const tokens = splitOdometerTokens("Rp7.430");
    assert.deepEqual(tokens, [
      { kind: "static", char: "R" },
      { kind: "static", char: "p" },
      { kind: "digit", digit: 7 },
      { kind: "static", char: "." },
      { kind: "digit", digit: 4 },
      { kind: "digit", digit: 3 },
      { kind: "digit", digit: 0 },
    ]);
  });

  it("applies linear offset inside threshold and asymptotic resistance beyond it", () => {
    assert.equal(computeRubberBandOffset(48, 72, 108), 48);
    assert.equal(computeRubberBandOffset(-60, 72, 108), -60);
    const overPos = computeRubberBandOffset(200, 72, 108);
    const overNeg = computeRubberBandOffset(-200, 72, 108);
    assert.ok(overPos > 72 && overPos < 108);
    assert.ok(overNeg < -72 && overNeg > -108);
  });

  it("computes collapsed overlap vs fanned-out arc transforms with stagger", () => {
    const collapsed = computeFanOutTransform(2, 5, false);
    const expandedLeft = computeFanOutTransform(0, 5, true);
    const expandedRight = computeFanOutTransform(4, 5, true);
    assert.equal(collapsed.x, -16);
    assert.equal(collapsed.rotateDeg, 0);
    assert.ok(expandedLeft.x < 0 && expandedLeft.rotateDeg < 0);
    assert.ok(expandedRight.x > 0 && expandedRight.rotateDeg > 0);
    assert.ok(expandedRight.delayMs > expandedLeft.delayMs);
  });

  it("computes shortest circular depth poses for 3-card carousel", () => {
    const center = computeCarouselDepthPose(0, 0, 3);
    const right = computeCarouselDepthPose(1, 0, 3);
    const left = computeCarouselDepthPose(2, 0, 3);
    assert.equal(center.scale, 1);
    assert.equal(center.rotateYDeg, 0);
    assert.equal(right.offset, 1);
    assert.equal(left.offset, -1);
    assert.ok(right.translateXPct > 0 && left.translateXPct < 0);
    assert.ok(center.zIndex > right.zIndex);
  });

  it("stacks toasts tightly when collapsed and spreads vertically when expanded", () => {
    const backCollapsed = computeToastStackPose(2, false);
    const backExpanded = computeToastStackPose(2, true);
    assert.ok(backCollapsed.scale < 1 && backCollapsed.opacity < 1);
    assert.equal(backExpanded.scale, 1);
    assert.equal(backExpanded.opacity, 1);
    assert.ok(backExpanded.translateY < backCollapsed.translateY);
  });

  it("preserves punctuation during decode and snaps cleanly at progress 1", () => {
    const mid = buildDecodeFrame("Omzet 10%", 0.4, 3);
    assert.equal(mid.length, "Omzet 10%".length);
    assert.equal(mid[5], " ");
    assert.equal(mid[8], "%");
    assert.equal(buildDecodeFrame("Omzet 10%", 1, 3), "Omzet 10%");
  });

  it("resolves motion preference overrides cleanly against OS reduced-motion", () => {
    assert.equal(resolveMotionEnabled("system", false), true);
    assert.equal(resolveMotionEnabled("system", true), false);
    assert.equal(resolveMotionEnabled("full", true), true);
    assert.equal(resolveMotionEnabled("reduced", false), false);
  });
});
