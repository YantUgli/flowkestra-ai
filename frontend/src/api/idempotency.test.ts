import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createIdempotencyGuard, makeIdempotencyKey } from "./idempotency.ts";

describe("idempotency guard", () => {
  it("blocks duplicate taps inside the window and allows retries after it expires", () => {
    const guard = createIdempotencyGuard(1000);
    assert.equal(guard.tryAcquire("submit-brief:1", 100), true);
    assert.equal(guard.tryAcquire("submit-brief:1", 400), false);
    assert.equal(guard.tryAcquire("submit-brief:2", 450), true);
    assert.equal(guard.tryAcquire("submit-brief:1", 1200), true);
  });

  it("generates distinct prefixed keys", () => {
    const first = makeIdempotencyKey("Approve Brief");
    const second = makeIdempotencyKey("Approve Brief");
    assert.ok(first.startsWith("approve-brief-"));
    assert.notEqual(first, second);
  });
});
