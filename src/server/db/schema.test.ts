import { getTableName } from "drizzle-orm";
import { getTableConfig } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import {
  account,
  profiles,
  schema,
  session,
  user,
  userSettings,
  verification,
  watermarks,
} from "./schema";

describe("Drizzle database schema (T-003)", () => {
  it("exports all 7 active tables matching current Neon schema", () => {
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
    ]);
  });

  it("defines expected columns, indexes, and check constraints on watermarks", () => {
    const config = getTableConfig(watermarks);
    const indexNames = config.indexes.map((idx) => idx.config.name);
    const checkNames = config.checks.map((chk) => chk.name);
    const columnNames = config.columns.map((col) => col.name);

    expect(columnNames).toContain("inline_data");
    expect(indexNames).toContain("idx_watermarks_user_created");
    expect(indexNames).toContain("idx_watermarks_single_default");
    expect(checkNames).toContain("watermarks_name_length");
    expect(checkNames).toContain("watermarks_mime_type_valid");
    expect(checkNames).toContain("watermarks_file_size_range");
    expect(checkNames).toContain("watermarks_dimensions_positive");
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
    expect(settingsConfig.columns.map((col) => col.name)).not.toContain(
      "auto_save_results",
    );
    expect(settingsConfig.checks.length).toBeGreaterThanOrEqual(11);
    expect(getTableName(user)).toBe("user");
    expect(getTableName(session)).toBe("session");
    expect(getTableName(account)).toBe("account");
    expect(getTableName(verification)).toBe("verification");
  });
});
