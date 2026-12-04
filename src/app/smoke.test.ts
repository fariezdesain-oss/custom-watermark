import { describe, expect, it } from "vitest";
import {
  MAX_IMAGE_UPLOAD_BYTES,
  MAX_PRESET_COUNT,
  MAX_PRESET_FILE_BYTES,
  USER_STORAGE_QUOTA_BYTES,
} from "@/core/constants";

describe("core platform constants", () => {
  it("matches MVP storage and upload limits from PRD", () => {
    expect(MAX_IMAGE_UPLOAD_BYTES).toBe(100 * 1024 * 1024);
    expect(MAX_PRESET_FILE_BYTES).toBe(10 * 1024 * 1024);
    expect(MAX_PRESET_COUNT).toBe(20);
    expect(USER_STORAGE_QUOTA_BYTES).toBe(262_144_000);
  });
});
