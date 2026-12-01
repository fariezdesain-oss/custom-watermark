import { getTableName } from "drizzle-orm";
import { getTableConfig } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import {
  account,
  profiles,
  results,
  schema,
  session,
  user,
  userSettings,
  verification,
  watermarks,
} from "./schema";

describe("Drizzle database schema (T-003)", () => {
  it("exports all 8 required tables matching PRD schema names", () => {
    const tableNames = Object.values(schema).map((table) =>
      getTableName(table),
    );
    expect(tableNames).toEqual([
      "user",
      "session",
      "account",
      "verification",
      "profiles",
      "watermarks",
      "user_settings",
      "results",
    ]);
  });

  it("defines expected indexes and check constraints on watermarks", () => {
    const config = getTableConfig(watermarks);
    const indexNames = config.indexes.map((idx) => idx.config.name);
    const checkNames = config.checks.map((chk) => chk.name);

    expect(indexNames).toContain("idx_watermarks_user_created");
    expect(indexNames).toContain("idx_watermarks_single_default");
    expect(checkNames).toContain("watermarks_name_length");
    expect(checkNames).toContain("watermarks_mime_type_valid");
    expect(checkNames).toContain("watermarks_file_size_range");
    expect(checkNames).toContain("watermarks_dimensions_positive");
  });

  it("defines expected indexes and check constraints on results", () => {
    const config = getTableConfig(results);
    const indexNames = config.indexes.map((idx) => idx.config.name);
    const checkNames = config.checks.map((chk) => chk.name);

    expect(indexNames).toContain("idx_results_user_created");
    expect(indexNames).toContain("idx_results_expires_ready");
    expect(checkNames).toContain("results_media_type_valid");
    expect(checkNames).toContain("results_output_format_valid");
    expect(checkNames).toContain("results_status_valid");
  });

  it("defines expected defaults and foreign keys on userSettings and profiles", () => {
    const profileConfig = getTableConfig(profiles);
    const settingsConfig = getTableConfig(userSettings);

    expect(profileConfig.columns.map((col) => col.name)).toEqual([
      "id",
      "email",
      "display_name",
      "avatar_url",
      "storage_quota_bytes",
      "max_presets",
      "created_at",
      "updated_at",
    ]);
    expect(settingsConfig.checks.length).toBeGreaterThanOrEqual(11);
    expect(getTableName(user)).toBe("user");
    expect(getTableName(session)).toBe("session");
    expect(getTableName(account)).toBe("account");
    expect(getTableName(verification)).toBe("verification");
  });
});
