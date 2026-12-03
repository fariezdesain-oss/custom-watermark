import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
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
import {
  DEFAULT_CLIENT_SETTINGS,
  type ClientSettingsPayload,
  type ClientSettingsSnapshot,
} from "@/core/domain/settings-mapper";
import {
  exportImageFormatSchema,
  watermarkModeSchema,
  watermarkPositionPresetSchema,
  type WatermarkConfig,
} from "@/core/domain/watermark-config";
import { settingsToWatermarkConfig } from "@/core/domain/settings-mapper";
import { parseWatermarkConfigParam } from "@/lib/results-client";
import { ensureUserProfileAndSettings } from "@/server/auth/provision";
import {
  requireAuthenticatedUser,
  type AuthenticatedSession,
} from "@/server/auth/session";
import {
  executeAtomicBatch,
  getDb,
  profiles,
  user as authUserTable,
  userSettings,
  watermarks,
  type Database,
} from "@/server/db";
import {
  ApiHttpError,
  apiOk,
  handleRouteError,
} from "@/server/http/api-response";
import {
  getUserQuotaUsage,
  type QuotaUsage,
} from "@/server/quota/quota-service";

export const patchSettingsSchema = z
  .object({
    display_name: z
      .string()
      .trim()
      .min(2, "Nama tampilan minimal 2 karakter.")
      .max(80, "Nama tampilan maksimal 80 karakter.")
      .optional(),
    theme: z.enum(["light", "dark", "system"]).optional(),
    auto_save_results: z.boolean().optional(),
    default_watermark_id: z
      .string()
      .uuid("ID preset default tidak valid.")
      .nullable()
      .optional(),
    default_mode: watermarkModeSchema.optional(),
    default_position_preset: watermarkPositionPresetSchema.optional(),
    default_x_ratio: z.number().min(0).max(1).optional(),
    default_y_ratio: z.number().min(0).max(1).optional(),
    default_scale_percent: z
      .number()
      .min(WATERMARK_SCALE_MIN, `Ukuran watermark default minimal ${WATERMARK_SCALE_MIN}%.`)
      .max(WATERMARK_SCALE_MAX, `Ukuran watermark default maksimal ${WATERMARK_SCALE_MAX}%.`)
      .optional(),
    default_opacity: z
      .number()
      .int("Opacity harus berupa bilangan bulat.")
      .min(WATERMARK_OPACITY_MIN, `Opacity minimal ${WATERMARK_OPACITY_MIN}%.`)
      .max(WATERMARK_OPACITY_MAX, `Opacity maksimal ${WATERMARK_OPACITY_MAX}%.`)
      .optional(),
    default_margin_percent: z
      .number()
      .min(WATERMARK_MARGIN_MIN, `Margin minimal ${WATERMARK_MARGIN_MIN}%.`)
      .max(WATERMARK_MARGIN_MAX, `Margin maksimal ${WATERMARK_MARGIN_MAX}%.`)
      .optional(),
    default_rotation_deg: z
      .number()
      .min(WATERMARK_ROTATION_MIN, `Rotasi minimal ${WATERMARK_ROTATION_MIN} derajat.`)
      .max(WATERMARK_ROTATION_MAX, `Rotasi maksimal ${WATERMARK_ROTATION_MAX} derajat.`)
      .optional(),
    default_tile_spacing_percent: z
      .number()
      .min(WATERMARK_TILE_SPACING_MIN, `Jarak tile minimal ${WATERMARK_TILE_SPACING_MIN}%.`)
      .max(WATERMARK_TILE_SPACING_MAX, `Jarak tile maksimal ${WATERMARK_TILE_SPACING_MAX}%.`)
      .optional(),
    default_image_format: exportImageFormatSchema.optional(),
  })
  .refine(
    (payload) => Object.values(payload).some((val) => val !== undefined),
    "Sertakan minimal satu perubahan pengaturan.",
  );

export interface SettingsServiceDeps {
  db: Database;
  requireUser: (headers?: Headers) => Promise<AuthenticatedSession>;
}

function getDefaultDeps(): SettingsServiceDeps {
  return {
    db: getDb(),
    requireUser: (hdrs) => requireAuthenticatedUser(hdrs),
  };
}

function serializeQuota(usage: QuotaUsage) {
  return {
    used_bytes: usage.usedBytes,
    storage_quota_bytes: usage.storageQuotaBytes,
    preset_count: usage.presetCount,
    max_presets: usage.maxPresets,
  };
}

function serializeSettingsRow(
  row?: typeof userSettings.$inferSelect | null,
): ClientSettingsPayload {
  if (!row) return { ...DEFAULT_CLIENT_SETTINGS };

  return {
    theme:
      row.theme === "light" || row.theme === "dark" ? row.theme : "system",
    auto_save_results: Boolean(row.autoSaveResults),
    default_watermark_id: row.defaultWatermarkId ?? null,
    default_mode: row.defaultMode === "tiling" ? "tiling" : "single",
    default_position_preset:
      watermarkPositionPresetSchema.safeParse(row.defaultPositionPreset).data ??
      DEFAULT_CLIENT_SETTINGS.default_position_preset,
    default_x_ratio: Number(row.defaultXRatio),
    default_y_ratio: Number(row.defaultYRatio),
    default_scale_percent: Number(row.defaultScalePercent),
    default_opacity: Number(row.defaultOpacity),
    default_margin_percent: Number(row.defaultMarginPercent),
    default_rotation_deg: Number(row.defaultRotationDeg),
    default_tile_spacing_percent: Number(row.defaultTileSpacingPercent),
    default_image_format:
      exportImageFormatSchema.safeParse(row.defaultImageFormat).data ?? "png",
  };
}

async function readJsonBody(request: Request): Promise<unknown> {
  const text = await request.text();
  if (!text.trim()) return {};
  return JSON.parse(text) as unknown;
}

/**
 * Loads verified user profile, settings, and storage quota snapshot cleanly.
 */
export async function loadAccountSettingsSnapshot(
  sessionUser: AuthenticatedSession["user"],
  dbClient: Database = getDb(),
): Promise<ClientSettingsSnapshot> {
  await ensureUserProfileAndSettings(
    {
      id: sessionUser.id,
      email: sessionUser.email,
      name: sessionUser.displayName,
      image: sessionUser.image,
    },
    dbClient,
  );

  const [profileRows, settingsRows, usage] = await Promise.all([
    dbClient
      .select()
      .from(profiles)
      .where(eq(profiles.id, sessionUser.id))
      .limit(1),
    dbClient
      .select()
      .from(userSettings)
      .where(eq(userSettings.userId, sessionUser.id))
      .limit(1),
    getUserQuotaUsage(sessionUser.id, dbClient),
  ]);

  const profileRow = profileRows[0];
  const settingsRow = settingsRows[0];

  return {
    profile: {
      id: sessionUser.id,
      email: profileRow?.email ?? sessionUser.email,
      display_name: profileRow?.displayName ?? sessionUser.displayName ?? null,
      avatar_url: profileRow?.avatarUrl ?? sessionUser.image ?? null,
    },
    settings: serializeSettingsRow(settingsRow),
    usage: serializeQuota(usage),
  };
}

function deriveDefaultOwnerTag(
  sessionUser: AuthenticatedSession["user"],
): string {
  const emailPrefix = sessionUser.email.split("@")[0] ?? "";
  const raw = sessionUser.displayName || emailPrefix || sessionUser.id || "";
  const normalized = raw
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, "")
    .slice(0, 8);
  return normalized || "STUDIO";
}

/**
 * Resolves initial editor config, preset id, auto-save flag, owner tag, and quota label from URL params and account defaults.
 */
export async function resolveEditorBootstrap(
  sessionUser: AuthenticatedSession["user"],
  searchParams: { preset?: string; config?: string },
  dbClient: Database = getDb(),
): Promise<{
  initialConfig?: WatermarkConfig;
  initialPresetId: string | null;
  autoSaveResults: boolean;
  quotaSummaryLabel?: string;
  defaultOwnerTag: string;
}> {
  const queryConfig = parseWatermarkConfigParam(searchParams.config);
  const queryPresetId =
    typeof searchParams.preset === "string" ? searchParams.preset : null;
  const defaultOwnerTag = deriveDefaultOwnerTag(sessionUser);

  let initialConfig: WatermarkConfig | undefined = queryConfig;
  let initialPresetId: string | null = queryPresetId;
  let autoSaveResults = false;
  let quotaSummaryLabel: string | undefined;

  try {
    const snapshot = await loadAccountSettingsSnapshot(sessionUser, dbClient);
    if (!initialConfig) {
      initialConfig = settingsToWatermarkConfig(snapshot.settings);
    }
    if (!initialPresetId && snapshot.settings.default_watermark_id) {
      initialPresetId = snapshot.settings.default_watermark_id;
    }
    autoSaveResults = snapshot.settings.auto_save_results;
    const usedMb = (snapshot.usage.used_bytes / (1024 * 1024)).toFixed(1);
    const maxMb = Math.round(snapshot.usage.storage_quota_bytes / (1024 * 1024));
    quotaSummaryLabel = `Kuota: ${usedMb} / ${maxMb} MB`;
  } catch {
    // Fallback cleanly when database connection is absent during isolated tests.
  }

  return {
    initialConfig,
    initialPresetId,
    autoSaveResults,
    quotaSummaryLabel,
    defaultOwnerTag,
  };
}

/**
 * Handles GET /api/settings returning profile, defaults, and quota usage for the active user.
 */
export async function handleGetSettings(
  request: Request,
  deps: SettingsServiceDeps = getDefaultDeps(),
): Promise<NextResponse> {
  try {
    const { user } = await deps.requireUser(request.headers);
    const snapshot = await loadAccountSettingsSnapshot(user, deps.db);
    return apiOk(snapshot, 200);
  } catch (error) {
    return handleRouteError(error);
  }
}

/**
 * Handles PATCH /api/settings updating display name, default watermark config, auto-save, and theme.
 */
export async function handlePatchSettings(
  request: Request,
  deps: SettingsServiceDeps = getDefaultDeps(),
): Promise<NextResponse> {
  try {
    const { user } = await deps.requireUser(request.headers);
    const body = await readJsonBody(request);
    const parsed = patchSettingsSchema.parse(body);

    await ensureUserProfileAndSettings(
      {
        id: user.id,
        email: user.email,
        name: user.displayName,
        image: user.image,
      },
      deps.db,
    );

    if (
      parsed.default_watermark_id !== undefined &&
      parsed.default_watermark_id !== null
    ) {
      const [owned] = await deps.db
        .select({ id: watermarks.id })
        .from(watermarks)
        .where(
          and(
            eq(watermarks.id, parsed.default_watermark_id),
            eq(watermarks.userId, user.id),
          ),
        )
        .limit(1);

      if (!owned) {
        throw new ApiHttpError(
          404,
          "PRESET_NOT_FOUND",
          "Preset watermark default tidak ditemukan pada akun Anda.",
        );
      }
    }

    const now = new Date();
    if (parsed.display_name !== undefined) {
      await Promise.all([
        deps.db
          .update(profiles)
          .set({ displayName: parsed.display_name, updatedAt: now })
          .where(eq(profiles.id, user.id)),
        deps.db
          .update(authUserTable)
          .set({ name: parsed.display_name, updatedAt: now })
          .where(eq(authUserTable.id, user.id)),
      ]);
    }

    const settingsUpdate: Partial<typeof userSettings.$inferInsert> = {
      updatedAt: now,
    };

    if (parsed.theme !== undefined) settingsUpdate.theme = parsed.theme;
    if (parsed.auto_save_results !== undefined) {
      settingsUpdate.autoSaveResults = parsed.auto_save_results;
    }
    if (parsed.default_watermark_id !== undefined) {
      settingsUpdate.defaultWatermarkId = parsed.default_watermark_id;
    }
    if (parsed.default_mode !== undefined) {
      settingsUpdate.defaultMode = parsed.default_mode;
    }
    if (parsed.default_position_preset !== undefined) {
      settingsUpdate.defaultPositionPreset = parsed.default_position_preset;
    }
    if (parsed.default_x_ratio !== undefined) {
      settingsUpdate.defaultXRatio = parsed.default_x_ratio.toFixed(4);
    }
    if (parsed.default_y_ratio !== undefined) {
      settingsUpdate.defaultYRatio = parsed.default_y_ratio.toFixed(4);
    }
    if (parsed.default_scale_percent !== undefined) {
      settingsUpdate.defaultScalePercent =
        parsed.default_scale_percent.toFixed(2);
    }
    if (parsed.default_opacity !== undefined) {
      settingsUpdate.defaultOpacity = parsed.default_opacity;
    }
    if (parsed.default_margin_percent !== undefined) {
      settingsUpdate.defaultMarginPercent =
        parsed.default_margin_percent.toFixed(2);
    }
    if (parsed.default_rotation_deg !== undefined) {
      settingsUpdate.defaultRotationDeg = parsed.default_rotation_deg.toFixed(2);
    }
    if (parsed.default_tile_spacing_percent !== undefined) {
      settingsUpdate.defaultTileSpacingPercent =
        parsed.default_tile_spacing_percent.toFixed(2);
    }
    if (parsed.default_image_format !== undefined) {
      settingsUpdate.defaultImageFormat = parsed.default_image_format;
    }

    const updateQueries: unknown[] = [
      deps.db
        .update(userSettings)
        .set(settingsUpdate)
        .where(eq(userSettings.userId, user.id)),
    ];

    if (parsed.default_watermark_id !== undefined) {
      updateQueries.push(
        deps.db
          .update(watermarks)
          .set({ isDefault: false, updatedAt: now })
          .where(eq(watermarks.userId, user.id)),
      );
      if (parsed.default_watermark_id !== null) {
        updateQueries.push(
          deps.db
            .update(watermarks)
            .set({ isDefault: true, updatedAt: now })
            .where(
              and(
                eq(watermarks.id, parsed.default_watermark_id),
                eq(watermarks.userId, user.id),
              ),
            ),
        );
      }
    }

    await executeAtomicBatch(deps.db, updateQueries);

    const snapshot = await loadAccountSettingsSnapshot(
      {
        ...user,
        displayName: parsed.display_name ?? user.displayName,
      },
      deps.db,
    );

    return apiOk(snapshot, 200);
  } catch (error) {
    if (error instanceof SyntaxError) {
      return handleRouteError(
        new ApiHttpError(400, "INVALID_JSON", "Format JSON request tidak valid."),
      );
    }
    return handleRouteError(error);
  }
}
