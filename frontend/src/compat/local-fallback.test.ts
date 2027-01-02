import assert from "node:assert/strict";
import test from "node:test";
import { isFallbackEligibleError, isLocalToken, LOCAL_TOKEN_PREFIX } from "./store.ts";
import { isBackgroundCall, toDoc } from "./rpc-helpers.ts";

test("isLocalToken identifies local fallback tokens only", () => {
  assert.equal(isLocalToken(`${LOCAL_TOKEN_PREFIX}usr_123`), true);
  assert.equal(isLocalToken("eyJhbGciOiJIUzI1NiJ9.abc"), false);
  assert.equal(isLocalToken(null), false);
  assert.equal(isLocalToken(""), false);
});

test("isFallbackEligibleError allows 404/network and rejects 401/422", () => {
  assert.equal(isFallbackEligibleError(new TypeError("Failed to fetch")), true);
  assert.equal(isFallbackEligibleError({ status: 404 }), true);
  assert.equal(isFallbackEligibleError({ status: 405 }), true);
  assert.equal(isFallbackEligibleError({ status: 502 }), true);
  assert.equal(isFallbackEligibleError({ status: 503 }), true);
  assert.equal(isFallbackEligibleError({ isLocalMode: true }), true);
  assert.equal(isFallbackEligibleError({ status: 400 }), false);
  assert.equal(isFallbackEligibleError({ status: 401 }), false);
  assert.equal(isFallbackEligibleError({ status: 403 }), false);
  assert.equal(isFallbackEligibleError({ status: 409 }), false);
  assert.equal(isFallbackEligibleError({ status: 422 }), false);
});

test("toDoc maps snake_case to camelCase and sets _id", () => {
  const doc = toDoc({ id: "ws_1", workspace_name: "Demo", created_at: "2027-01-01T00:00:00Z" });
  assert.equal(doc._id, "ws_1");
  assert.equal(doc.workspaceName, "Demo");
  assert.equal(typeof doc._creationTime, "number");
});

test("only automatic calls may be skipped quietly", () => {
  assert.equal(isBackgroundCall("crm:markConversationRead"), true);
  assert.equal(isBackgroundCall("crm:markConversationUnread"), false);
  assert.equal(isBackgroundCall("channels:recordTestSend"), false);
  assert.equal(isBackgroundCall("marketing:focusCampaignInChat"), false);
});
