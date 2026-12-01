import { randomUUID } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { MAX_PRESET_FILE_BYTES } from "@/core/constants";
import {
  requireAuthenticatedUser,
  type AuthenticatedSession,
} from "@/server/auth/session";
import { getDb, userSettings, watermarks, type Database } from "@/server/db";
import {
  ApiHttpError,
  apiOk,
  handleRouteError,
} from "@/server/http/api-response";
import {
  assertPresetQuotaAvailable,
  getUserQuotaUsage,
  type QuotaUsage,
} from "@/server/quota/quota-service";
import {
  getStorageBroker,
  type StorageBrokerService,
} from "@/server/storage/storage-broker";

const uuidSchema = z.string().uuid("ID preset watermark tidak valid.");

export const presignWatermarkSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Nama preset wajib diisi.")
    .max(80, "Nama preset maksimal 80 karakter."),
  mime_type: z.enum(["image/png", "image/jpeg", "image/webp"]),
  file_size_bytes: z.number().int().positive("Ukuran file harus lebih dari 0."),
  width: z.number().int().positive("Lebar gambar harus lebih dari 0."),
  height: z.number().int().positive("Tinggi gambar harus lebih dari 0."),
});

export const confirmWatermarkSchema = presignWatermarkSchema.extend({
  storage_key: z.string().min(1, "storage_key wajib diisi."),
  file_size_bytes: z
    .number()
    .int()
    .positive()
    .max(MAX_PRESET_FILE_BYTES, "Ukuran file preset maksimal 10 MB."),
  set_as_default: z.boolean().optional().default(false),
});

export const updateWatermarkSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Nama preset tidak boleh kosong.")
      .max(80, "Nama preset maksimal 80 karakter.")
      .optional(),
    is_default: z.boolean().optional(),
  })
  .refine(
    (data) => data.name !== undefined || data.is_default !== undefined,
    "Sertakan minimal satu perubahan (name atau is_default).",
  );

export interface WatermarkPresetItem {
  id: string;
  name: string;
  mime_type: string;
  file_size_bytes: number;
  width: number;
  height: number;
  is_default: boolean;
  preview_url: string;
  created_at: string;
}

export interface WatermarkServiceDeps {
  db: Database;
  broker: StorageBrokerService;
  requireUser: (headers?: Headers) => Promise<AuthenticatedSession>;
}

function getDefaultDeps(): WatermarkServiceDeps {
  return {
    db: getDb(),
    broker: getStorageBroker(),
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

async function serializeWatermarkRow(
  row: typeof watermarks.$inferSelect,
  userId: string,
  broker: StorageBrokerService,
): Promise<WatermarkPresetItem> {
  const { downloadUrl } = await broker.issueDownloadUrl({
    folder: "watermarks",
    userId,
    storageKey: row.storageKey,
  });

  return {
    id: row.id,
    name: row.name,
    mime_type: row.mimeType,
    file_size_bytes: Number(row.fileSizeBytes),
    width: row.width,
    height: row.height,
    is_default: row.isDefault,
    preview_url: downloadUrl,
    created_at: row.createdAt.toISOString(),
  };
}

async function readJsonBody(request: Request): Promise<unknown> {
  const text = await request.text();
  if (!text.trim()) return {};
  return JSON.parse(text) as unknown;
}

export async function handleListWatermarks(
  request: Request,
  deps: WatermarkServiceDeps = getDefaultDeps(),
): Promise<NextResponse> {
  try {
    const { user } = await deps.requireUser(request.headers);

    const rows = await deps.db
      .select()
      .from(watermarks)
      .where(eq(watermarks.userId, user.id))
      .orderBy(desc(watermarks.createdAt));

    const [items, usage] = await Promise.all([
      Promise.all(
        rows.map((row) => serializeWatermarkRow(row, user.id, deps.broker)),
      ),
      getUserQuotaUsage(user.id, deps.db),
    ]);

    return apiOk({ items, usage: serializeQuota(usage) }, 200);
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function handlePresignWatermark(
  request: Request,
  deps: WatermarkServiceDeps = getDefaultDeps(),
): Promise<NextResponse> {
  try {
    const { user } = await deps.requireUser(request.headers);
    const body = await readJsonBody(request);
    const parsed = presignWatermarkSchema.parse(body);

    await assertPresetQuotaAvailable(user.id, parsed.file_size_bytes, deps.db);

    const issued = await deps.broker.issueUploadUrl({
      folder: "watermarks",
      userId: user.id,
      mimeType: parsed.mime_type,
    });

    return apiOk(
      {
        upload_token: randomUUID(),
        storage_key: issued.storageKey,
        upload_url: issued.uploadUrl,
        expires_in_seconds: issued.expiresInSeconds,
      },
      200,
    );
  } catch (error) {
    if (error instanceof SyntaxError) {
      return handleRouteError(
        new ApiHttpError(400, "INVALID_JSON", "Format JSON request tidak valid."),
      );
    }
    return handleRouteError(error);
  }
}

export async function handleConfirmWatermark(
  request: Request,
  deps: WatermarkServiceDeps = getDefaultDeps(),
): Promise<NextResponse> {
  try {
    const { user } = await deps.requireUser(request.headers);
    const body = await readJsonBody(request);
    const parsed = confirmWatermarkSchema.parse(body);

    await assertPresetQuotaAvailable(user.id, parsed.file_size_bytes, deps.db);
    await deps.broker.verifyUserObjectExists({
      folder: "watermarks",
      userId: user.id,
      storageKey: parsed.storage_key,
    });

    if (parsed.set_as_default) {
      await deps.db
        .update(watermarks)
        .set({ isDefault: false, updatedAt: new Date() })
        .where(eq(watermarks.userId, user.id));
    }

    const [created] = await deps.db
      .insert(watermarks)
      .values({
        userId: user.id,
        name: parsed.name,
        storageKey: parsed.storage_key,
        mimeType: parsed.mime_type,
        fileSizeBytes: parsed.file_size_bytes,
        width: parsed.width,
        height: parsed.height,
        isDefault: parsed.set_as_default,
      })
      .returning();

    if (!created) {
      throw new ApiHttpError(
        500,
        "CREATE_PRESET_FAILED",
        "Gagal menyimpan preset watermark.",
      );
    }

    if (parsed.set_as_default) {
      await deps.db
        .update(userSettings)
        .set({ defaultWatermarkId: created.id, updatedAt: new Date() })
        .where(eq(userSettings.userId, user.id));
    }

    const item = await serializeWatermarkRow(created, user.id, deps.broker);
    return apiOk({ item }, 201);
  } catch (error) {
    if (error instanceof SyntaxError) {
      return handleRouteError(
        new ApiHttpError(400, "INVALID_JSON", "Format JSON request tidak valid."),
      );
    }
    return handleRouteError(error);
  }
}

export async function handleUpdateWatermark(
  request: Request,
  watermarkId: string,
  deps: WatermarkServiceDeps = getDefaultDeps(),
): Promise<NextResponse> {
  try {
    const { user } = await deps.requireUser(request.headers);
    const validId = uuidSchema.parse(watermarkId);
    const body = await readJsonBody(request);
    const parsed = updateWatermarkSchema.parse(body);

    const [existing] = await deps.db
      .select()
      .from(watermarks)
      .where(and(eq(watermarks.id, validId), eq(watermarks.userId, user.id)))
      .limit(1);

    if (!existing) {
      throw new ApiHttpError(
        404,
        "WATERMARK_NOT_FOUND",
        "Preset watermark tidak ditemukan.",
      );
    }

    if (parsed.is_default === true) {
      await deps.db
        .update(watermarks)
        .set({ isDefault: false, updatedAt: new Date() })
        .where(eq(watermarks.userId, user.id));
    }

    const [updated] = await deps.db
      .update(watermarks)
      .set({
        ...(parsed.name !== undefined ? { name: parsed.name } : {}),
        ...(parsed.is_default !== undefined
          ? { isDefault: parsed.is_default }
          : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(watermarks.id, validId), eq(watermarks.userId, user.id)))
      .returning();

    if (!updated) {
      throw new ApiHttpError(
        404,
        "WATERMARK_NOT_FOUND",
        "Preset watermark tidak ditemukan.",
      );
    }

    if (parsed.is_default === true) {
      await deps.db
        .update(userSettings)
        .set({ defaultWatermarkId: updated.id, updatedAt: new Date() })
        .where(eq(userSettings.userId, user.id));
    } else if (parsed.is_default === false && existing.isDefault) {
      await deps.db
        .update(userSettings)
        .set({ defaultWatermarkId: null, updatedAt: new Date() })
        .where(eq(userSettings.userId, user.id));
    }

    const item = await serializeWatermarkRow(updated, user.id, deps.broker);
    return apiOk({ item }, 200);
  } catch (error) {
    if (error instanceof SyntaxError) {
      return handleRouteError(
        new ApiHttpError(400, "INVALID_JSON", "Format JSON request tidak valid."),
      );
    }
    return handleRouteError(error);
  }
}

export async function handleDeleteWatermark(
  request: Request,
  watermarkId: string,
  deps: WatermarkServiceDeps = getDefaultDeps(),
): Promise<NextResponse> {
  try {
    const { user } = await deps.requireUser(request.headers);
    const validId = uuidSchema.parse(watermarkId);

    const [deleted] = await deps.db
      .delete(watermarks)
      .where(and(eq(watermarks.id, validId), eq(watermarks.userId, user.id)))
      .returning();

    if (!deleted) {
      throw new ApiHttpError(
        404,
        "WATERMARK_NOT_FOUND",
        "Preset watermark tidak ditemukan.",
      );
    }

    await deps.broker
      .deleteUserObject({
        folder: "watermarks",
        userId: user.id,
        storageKey: deleted.storageKey,
      })
      .catch(() => undefined);

    const usage = await getUserQuotaUsage(user.id, deps.db);
    return apiOk(
      {
        deleted_id: deleted.id,
        usage: serializeQuota(usage),
      },
      200,
    );
  } catch (error) {
    return handleRouteError(error);
  }
}
