import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  formatDurationSeconds,
  formatFileSizeId,
  MAX_AUDIO_BYTES,
  MAX_IMAGE_BYTES,
  validateAudioMeta,
  validateImageMeta,
} from "./copilotMedia.ts";

describe("copilot multimodal helpers", () => {
  it("formats recording duration and file sizes cleanly in Indonesian format", () => {
    assert.equal(formatDurationSeconds(0), "00:00");
    assert.equal(formatDurationSeconds(7), "00:07");
    assert.equal(formatDurationSeconds(75), "01:15");
    assert.equal(formatFileSizeId(512), "512 B");
    assert.equal(formatFileSizeId(204800), "200 KB");
    assert.equal(formatFileSizeId(1572864), "1,5 MB");
  });

  it("validates image mime types and max file size", () => {
    assert.equal(validateImageMeta({ type: "image/png", size: 1024 }).ok, true);
    assert.equal(validateImageMeta({ type: "image/webp", size: MAX_IMAGE_BYTES }).ok, true);
    assert.equal(validateImageMeta({ type: "application/pdf", size: 1024 }).ok, false);
    assert.equal(validateImageMeta({ type: "image/png", size: MAX_IMAGE_BYTES + 1 }).ok, false);
  });

  it("validates audio mime types and max file size", () => {
    assert.equal(validateAudioMeta({ type: "audio/webm", size: 4096 }).ok, true);
    assert.equal(validateAudioMeta({ type: "audio/mpeg", size: MAX_AUDIO_BYTES }).ok, true);
    assert.equal(validateAudioMeta({ type: "text/plain", size: 1024 }).ok, false);
    assert.equal(validateAudioMeta({ type: "audio/wav", size: MAX_AUDIO_BYTES + 1 }).ok, false);
  });
});
