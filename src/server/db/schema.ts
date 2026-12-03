import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import {
  MAX_PRESET_COUNT,
  MAX_PRESET_FILE_BYTES,
  USER_STORAGE_QUOTA_BYTES,
  WATERMARK_MARGIN_MAX,
  WATERMARK_MARGIN_MIN,
  WATERMARK_OPACITY_MAX,
  WATERMARK_OPACITY_MIN,
  WATERMARK_ROTATION_MAX,
  WATERMARK_ROTATION_MIN,
  WATERMARK_SCALE_MAX,
  WATERMARK_SCALE_MIN,
  WATERMARK_TILE_SPACING_MAX,
  WATERMARK_TILE_SPACING_MIN,
} from "@/core/constants";

/**
 * Snapshot of watermark placement and appearance settings stored alongside saved results.
 */
export interface WatermarkConfigSnapshot {
  mode: "single" | "tiling";
  positionPreset: string;
  xRatio: number;
  yRatio: number;
  scalePercent: number;
  opacity: number;
  marginPercent: number;
  rotationDeg: number;
  tileSpacingPercent: number;
}

// --- Better Auth core tables ---

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const session = pgTable("session", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  token: text("token").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
});

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at", {
    withTimezone: true,
  }),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at", {
    withTimezone: true,
  }),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// --- Watermark Studio domain tables ---

export const profiles = pgTable(
  "profiles",
  {
    id: text("id")
      .primaryKey()
      .references(() => user.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    displayName: text("display_name"),
    avatarUrl: text("avatar_url"),
    storageQuotaBytes: bigint("storage_quota_bytes", { mode: "number" })
      .notNull()
      .default(USER_STORAGE_QUOTA_BYTES),
    maxPresets: integer("max_presets").notNull().default(MAX_PRESET_COUNT),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check("profiles_quota_positive", sql`${table.storageQuotaBytes} > 0`),
    check("profiles_max_presets_positive", sql`${table.maxPresets} > 0`),
  ],
);

export const watermarks = pgTable(
  "watermarks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    storageKey: text("storage_key").notNull().unique(),
    mimeType: text("mime_type").notNull(),
    fileSizeBytes: bigint("file_size_bytes", { mode: "number" }).notNull(),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    isDefault: boolean("is_default").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("idx_watermarks_user_created").on(
      table.userId,
      sql`${table.createdAt} DESC`,
    ),
    uniqueIndex("idx_watermarks_single_default")
      .on(table.userId)
      .where(sql`${table.isDefault} = true`),
    check(
      "watermarks_name_length",
      sql`char_length(${table.name}) BETWEEN 1 AND 80`,
    ),
    check(
      "watermarks_mime_type_valid",
      sql`${table.mimeType} IN ('image/png', 'image/jpeg', 'image/webp')`,
    ),
    check(
      "watermarks_file_size_range",
      sql`${table.fileSizeBytes} > 0 AND ${table.fileSizeBytes} <= ${sql.raw(String(MAX_PRESET_FILE_BYTES))}`,
    ),
    check(
      "watermarks_dimensions_positive",
      sql`${table.width} > 0 AND ${table.height} > 0`,
    ),
  ],
);

export const userSettings = pgTable(
  "user_settings",
  {
    userId: text("user_id")
      .primaryKey()
      .references(() => profiles.id, { onDelete: "cascade" }),
    theme: text("theme").notNull().default("system"),
    autoSaveResults: boolean("auto_save_results").notNull().default(false),
    defaultWatermarkId: uuid("default_watermark_id").references(
      () => watermarks.id,
      { onDelete: "set null" },
    ),
    defaultMode: text("default_mode").notNull().default("single"),
    defaultPositionPreset: text("default_position_preset")
      .notNull()
      .default("bottom-right"),
    defaultXRatio: numeric("default_x_ratio", { precision: 6, scale: 4 })
      .notNull()
      .default("0.9000"),
    defaultYRatio: numeric("default_y_ratio", { precision: 6, scale: 4 })
      .notNull()
      .default("0.9000"),
    defaultScalePercent: numeric("default_scale_percent", {
      precision: 5,
      scale: 2,
    })
      .notNull()
      .default("22.00"),
    defaultOpacity: integer("default_opacity").notNull().default(78),
    defaultMarginPercent: numeric("default_margin_percent", {
      precision: 5,
      scale: 2,
    })
      .notNull()
      .default("4.00"),
    defaultRotationDeg: numeric("default_rotation_deg", {
      precision: 5,
      scale: 2,
    })
      .notNull()
      .default("0.00"),
    defaultTileSpacingPercent: numeric("default_tile_spacing_percent", {
      precision: 5,
      scale: 2,
    })
      .notNull()
      .default("24.00"),
    defaultImageFormat: text("default_image_format").notNull().default("png"),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "user_settings_theme_valid",
      sql`${table.theme} IN ('light', 'dark', 'system')`,
    ),
    check(
      "user_settings_mode_valid",
      sql`${table.defaultMode} IN ('single', 'tiling')`,
    ),
    check(
      "user_settings_position_valid",
      sql`${table.defaultPositionPreset} IN ('top-left', 'top-center', 'top-right', 'middle-left', 'center', 'middle-right', 'bottom-left', 'bottom-center', 'bottom-right', 'custom')`,
    ),
    check(
      "user_settings_x_ratio_range",
      sql`${table.defaultXRatio} >= 0 AND ${table.defaultXRatio} <= 1`,
    ),
    check(
      "user_settings_y_ratio_range",
      sql`${table.defaultYRatio} >= 0 AND ${table.defaultYRatio} <= 1`,
    ),
    check(
      "user_settings_scale_range",
      sql`${table.defaultScalePercent} >= ${sql.raw(String(WATERMARK_SCALE_MIN))} AND ${table.defaultScalePercent} <= ${sql.raw(String(WATERMARK_SCALE_MAX))}`,
    ),
    check(
      "user_settings_opacity_range",
      sql`${table.defaultOpacity} BETWEEN ${sql.raw(String(WATERMARK_OPACITY_MIN))} AND ${sql.raw(String(WATERMARK_OPACITY_MAX))}`,
    ),
    check(
      "user_settings_margin_range",
      sql`${table.defaultMarginPercent} >= ${sql.raw(String(WATERMARK_MARGIN_MIN))} AND ${table.defaultMarginPercent} <= ${sql.raw(String(WATERMARK_MARGIN_MAX))}`,
    ),
    check(
      "user_settings_rotation_range",
      sql`${table.defaultRotationDeg} >= ${sql.raw(String(WATERMARK_ROTATION_MIN))} AND ${table.defaultRotationDeg} <= ${sql.raw(String(WATERMARK_ROTATION_MAX))}`,
    ),
    check(
      "user_settings_tile_spacing_range",
      sql`${table.defaultTileSpacingPercent} >= ${sql.raw(String(WATERMARK_TILE_SPACING_MIN))} AND ${table.defaultTileSpacingPercent} <= ${sql.raw(String(WATERMARK_TILE_SPACING_MAX))}`,
    ),
    check(
      "user_settings_image_format_valid",
      sql`${table.defaultImageFormat} IN ('jpg', 'png', 'webp')`,
    ),
  ],
);

export const results = pgTable(
  "results",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    watermarkId: uuid("watermark_id").references(() => watermarks.id, {
      onDelete: "set null",
    }),
    mediaType: text("media_type").notNull(),
    originalFilename: text("original_filename").notNull(),
    outputFormat: text("output_format").notNull(),
    mimeType: text("mime_type").notNull(),
    storageKey: text("storage_key").notNull().unique(),
    thumbnailStorageKey: text("thumbnail_storage_key").unique(),
    fileSizeBytes: bigint("file_size_bytes", { mode: "number" }).notNull(),
    thumbnailSizeBytes: bigint("thumbnail_size_bytes", { mode: "number" })
      .notNull()
      .default(0),
    width: integer("width"),
    height: integer("height"),
    durationSeconds: numeric("duration_seconds", { precision: 10, scale: 2 }),
    configSnapshot: jsonb("config_snapshot")
      .$type<WatermarkConfigSnapshot>()
      .notNull(),
    status: text("status").notNull().default("ready"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true })
      .notNull()
      .default(sql`now() + interval '30 days'`),
  },
  (table) => [
    index("idx_results_user_created").on(
      table.userId,
      sql`${table.createdAt} DESC`,
    ),
    index("idx_results_expires_ready")
      .on(table.expiresAt)
      .where(sql`${table.status} = 'ready'`),
    check(
      "results_media_type_valid",
      sql`${table.mediaType} IN ('image', 'video')`,
    ),
    check(
      "results_filename_length",
      sql`char_length(${table.originalFilename}) BETWEEN 1 AND 255`,
    ),
    check(
      "results_output_format_valid",
      sql`${table.outputFormat} IN ('jpg', 'png', 'webp', 'mp4')`,
    ),
    check(
      "results_file_size_positive",
      sql`${table.fileSizeBytes} > 0`,
    ),
    check(
      "results_thumbnail_size_nonnegative",
      sql`${table.thumbnailSizeBytes} >= 0`,
    ),
    check(
      "results_status_valid",
      sql`${table.status} IN ('pending_upload', 'ready', 'expired', 'deleted')`,
    ),
  ],
);

export const schema = {
  user,
  session,
  account,
  verification,
  profiles,
  watermarks,
  userSettings,
  results,
};
