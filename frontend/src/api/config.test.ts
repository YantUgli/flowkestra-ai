import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getApiUrl, normalizeApiBaseUrl } from "./config.ts";

describe("api config", () => {
  it("falls back to localhost when env is empty", () => {
    assert.equal(normalizeApiBaseUrl(""), "http://localhost:8000");
    assert.equal(normalizeApiBaseUrl("   "), "http://localhost:8000");
  });

  it("strips trailing slashes and builds normalized endpoint URLs", () => {
    assert.equal(normalizeApiBaseUrl("https://api.example.com///"), "https://api.example.com");
    assert.equal(
      getApiUrl("/api/v1/sehat", "https://api.example.com/"),
      "https://api.example.com/api/v1/sehat",
    );
    assert.equal(
      getApiUrl("api/v1/demo", "https://api.example.com"),
      "https://api.example.com/api/v1/demo",
    );
  });
});
