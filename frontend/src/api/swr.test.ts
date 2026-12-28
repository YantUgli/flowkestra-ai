import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createSwrStore } from "./swr.ts";

describe("stale-while-revalidate store", () => {
  it("returns cached stale entry and refreshes data in background", async () => {
    const store = createSwrStore();
    store.set("brief:1", { versi: 1 }, 0);
    assert.equal(store.isStale("brief:1", 5000, 1000), false);
    assert.equal(store.isStale("brief:1", 5000, 6000), true);

    let notified = 0;
    const updated = await store.revalidate(
      "brief:1",
      async () => {
        await Promise.resolve();
        return { versi: 2 };
      },
      {
        maxAgeMs: 0,
        onUpdate: (entry) => {
          notified = entry.data.versi;
        },
      },
    );

    assert.deepEqual(updated.data, { versi: 2 });
    assert.equal(notified, 2);
    assert.deepEqual(store.get<{ versi: number }>("brief:1")?.data, { versi: 2 });
  });
});
