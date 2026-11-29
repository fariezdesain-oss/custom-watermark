import { describe, expect, it } from "vitest";
import {
  DEFAULT_USER_STORAGE_QUOTA_BYTES,
  MAX_IMAGE_SOURCE_BYTES,
  MAX_PRESETS_PER_USER,
  MAX_WATERMARK_PRESET_BYTES,
  RESULT_RETENTION_DAYS,
} from "./constants";

describe("MVP Domain Constants", () => {
  it("enforces documented free-tier limits", () => {
    expect(MAX_IMAGE_SOURCE_BYTES).toBe(100 * 1024 * 1024);
    expect(MAX_WATERMARK_PRESET_BYTES).toBe(10 * 1024 * 1024);
    expect(MAX_PRESETS_PER_USER).toBe(20);
    expect(DEFAULT_USER_STORAGE_QUOTA_BYTES).toBe(250 * 1024 * 1024);
    expect(RESULT_RETENTION_DAYS).toBe(30);
  });
});

