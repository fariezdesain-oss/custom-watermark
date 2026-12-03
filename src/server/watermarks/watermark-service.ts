import { randomUUID } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ALLOWED_IMAGE_MIME_TYPES } from "@/core/constants";
import {
  requireAuthenticatedUser,
  type AuthenticatedSession,
} from "@/server/auth/session";
import {
  executeAtomicBatch,
  getDb,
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
  assertPresetQuotaAvailable,
  getUserQuotaUsage,
  type QuotaUsage,
} from "@/server/quota/quota-service";
import {
  getOptionalStorageBroker,
  mimeTypeToExtension,
  requireStorageBroker,
  type StorageBrokerService,
} from "@/server/storage/storage-broker";

const MAX_PG_INT4 = 2_147_483_647;
const uuidSchema = z.string().uuid("ID preset watermark tidak valid.");

export const presignWatermarkSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Nama preset wajib diisi.")
    .max(80, "Nama preset maksimal 80 karakter."),
  mime_type: z.enum(["image/png", "image/jpeg", "image/webp"]),
  file_size_bytes: z.number().int().positive("Ukuran file harus lebih dari 0."),
  width: z
    .number()
    .int()
    .positive("Lebar gambar harus lebih dari 0.")
    .max(MAX_PG_INT4, "Lebar gambar terlalu besar."),
  height: z
    .number()
    .int()
    .positive("Tinggi gambar harus lebih dari 0.")
    .max(MAX_PG_INT4, "Tinggi gambar terlalu besar."),
});

export const confirmWatermarkSchema = presignWatermarkSchema.extend({
  storage_key: z.string().min(1, "storage_key wajib diisi."),
  file_size_bytes: z.number().int().positive("Ukuran file harus lebih dari 0."),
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
  broker: StorageBrokerService | null;
  requireUser: (headers?: Headers) => Promise<AuthenticatedSession>;
}

function getDefaultDeps(): WatermarkServiceDeps {
  return {
    db: getDb(),
    broker: getOptionalStorageBroker(),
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
  broker: StorageBrokerService | null,
): Promise<WatermarkPresetItem> {
  let downloadUrl = "";
  if (broker && row.storageKey) {
    try {
      const signed = await broker.issueDownloadUrl({
        folder: "watermarks",
        userId,
        storageKey: row.storageKey,
      });
      downloadUrl = signed.downloadUrl;
    } catch {
      downloadUrl = "";
    }
  }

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
  deps?: WatermarkServiceDeps,
): Promise<NextResponse> {
  try {
    const resolved = deps ?? getDefaultDeps();
    const { user } = await resolved.requireUser(request.headers);

    const rows = await resolved.db
      .select()
      .from(watermarks)
      .where(eq(watermarks.userId, user.id))
      .orderBy(desc(watermarks.createdAt));

    const [items, usage] = await Promise.all([
      Promise.all(
        rows.map((row) =>
          serializeWatermarkRow(row, user.id, resolved.broker),
        ),
      ),
      getUserQuotaUsage(user.id, resolved.db),
    ]);

    return apiOk({ items, usage: serializeQuota(usage) }, 200);
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function handlePresignWatermark(
  request: Request,
  deps?: WatermarkServiceDeps,
): Promise<NextResponse> {
  try {
    const resolved = deps ?? getDefaultDeps();
    const { user } = await resolved.requireUser(request.headers);
    const body = await readJsonBody(request);
    const parsed = presignWatermarkSchema.parse(body);

    await assertPresetQuotaAvailable(user.id, parsed.file_size_bytes, resolved.db);

    const broker = requireStorageBroker(resolved.broker);
    const issued = await broker.issueUploadUrl({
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
  deps?: WatermarkServiceDeps,
): Promise<NextResponse> {
  try {
    const resolved = deps ?? getDefaultDeps();
    const { user } = await resolved.requireUser(request.headers);
    const body = await readJsonBody(request);
    const parsed = confirmWatermarkSchema.parse(body);

    const broker = requireStorageBroker(resolved.broker);
    const meta = await broker.verifyUserObjectExists({
      folder: "watermarks",
      userId: user.id,
      storageKey: parsed.storage_key,
    });

    const cleanupRejectedUpload = async () => {
      try {
        const [existingOwnerRow] = await resolved.db
          .select({
            id: watermarks.id,
            storageKey: watermarks.storageKey,
          })
          .from(watermarks)
          .where(eq(watermarks.storageKey, parsed.storage_key))
          .limit(1);
        if (existingOwnerRow?.storageKey === parsed.storage_key) {
          return;
        }
      } catch {
        // Abort deletion if DB check fails so active storage objects are never deleted blindly.
        return;
      }
      await broker
        .deleteUserObject({
          folder: "watermarks",
          userId: user.id,
          storageKey: parsed.storage_key,
        })
        .catch(() => undefined);
    };

    try {
      const expectedExt = mimeTypeToExtension(parsed.mime_type);
      const actualExt = parsed.storage_key.split(".").pop()?.toLowerCase();
      if (actualExt !== expectedExt && !(expectedExt === "jpg" && actualExt === "jpeg")) {
        throw new ApiHttpError(
          400,
          "MIME_KEY_MISMATCH",
          "Ekstensi kunci storage tidak sesuai tipe MIME preset.",
        );
      }

      const uploadedMime = meta.contentType?.split(";")[0]?.trim().toLowerCase();
      if (
        uploadedMime &&
        !ALLOWED_IMAGE_MIME_TYPES.includes(
          uploadedMime as (typeof ALLOWED_IMAGE_MIME_TYPES)[number],
        )
      ) {
        throw new ApiHttpError(
          400,
          "UNSUPPORTED_MIME_TYPE",
          "Tipe file di storage tidak sesuai format logo yang diizinkan (PNG/JPG/WebP).",
        );
      }

      const actualSizeBytes =
        typeof meta.contentLength === "number"
          ? meta.contentLength
          : parsed.file_size_bytes;

      await assertPresetQuotaAvailable(user.id, actualSizeBytes, resolved.db);

      let created: typeof watermarks.$inferSelect | undefined;
      const now = new Date();
      if (parsed.set_as_default) {
        const newWatermarkId = randomUUID();
        const batchResults = await executeAtomicBatch(resolved.db, [
          resolved.db
            .update(watermarks)
            .set({ isDefault: false, updatedAt: now })
            .where(eq(watermarks.userId, user.id)),
          resolved.db
            .insert(watermarks)
            .values({
              id: newWatermarkId,
              userId: user.id,
              name: parsed.name,
              storageKey: parsed.storage_key,
              mimeType: parsed.mime_type,
              fileSizeBytes: actualSizeBytes,
              width: parsed.width,
              height: parsed.height,
              isDefault: true,
            })
            .returning(),
          resolved.db
            .update(userSettings)
            .set({ defaultWatermarkId: newWatermarkId, updatedAt: now })
            .where(eq(userSettings.userId, user.id)),
        ]);
        const insertedRows = batchResults[1] as
          | Array<typeof watermarks.$inferSelect>
          | undefined;
        created = insertedRows?.[0];
      } else {
        const [inserted] = await resolved.db
          .insert(watermarks)
          .values({
            userId: user.id,
            name: parsed.name,
            storageKey: parsed.storage_key,
            mimeType: parsed.mime_type,
            fileSizeBytes: actualSizeBytes,
            width: parsed.width,
            height: parsed.height,
            isDefault: false,
          })
          .returning();
        created = inserted;
      }

      if (!created) {
        throw new ApiHttpError(
          500,
          "CREATE_PRESET_FAILED",
          "Gagal menyimpan preset watermark.",
        );
      }

      const item = await serializeWatermarkRow(created, user.id, broker);
      return apiOk({ item }, 201);
    } catch (innerError) {
      await cleanupRejectedUpload();
      throw innerError;
    }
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
  deps?: WatermarkServiceDeps,
): Promise<NextResponse> {
  try {
    const resolved = deps ?? getDefaultDeps();
    const { user } = await resolved.requireUser(request.headers);
    const validId = uuidSchema.parse(watermarkId);
    const body = await readJsonBody(request);
    const parsed = updateWatermarkSchema.parse(body);

    const [existing] = await resolved.db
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

    const now = new Date();
    let updated: typeof watermarks.$inferSelect | undefined;

    if (parsed.is_default === true) {
      const batchResults = await executeAtomicBatch(resolved.db, [
        resolved.db
          .update(watermarks)
          .set({ isDefault: false, updatedAt: now })
          .where(eq(watermarks.userId, user.id)),
        resolved.db
          .update(watermarks)
          .set({
            ...(parsed.name !== undefined ? { name: parsed.name } : {}),
            isDefault: true,
            updatedAt: now,
          })
          .where(and(eq(watermarks.id, validId), eq(watermarks.userId, user.id)))
          .returning(),
        resolved.db
          .update(userSettings)
          .set({ defaultWatermarkId: validId, updatedAt: now })
          .where(eq(userSettings.userId, user.id)),
      ]);
      const updatedRows = batchResults[1] as
        | Array<typeof watermarks.$inferSelect>
        | undefined;
      updated = updatedRows?.[0];
    } else if (parsed.is_default === false && existing.isDefault) {
      const batchResults = await executeAtomicBatch(resolved.db, [
        resolved.db
          .update(watermarks)
          .set({
            ...(parsed.name !== undefined ? { name: parsed.name } : {}),
            isDefault: false,
            updatedAt: now,
          })
          .where(and(eq(watermarks.id, validId), eq(watermarks.userId, user.id)))
          .returning(),
        resolved.db
          .update(userSettings)
          .set({ defaultWatermarkId: null, updatedAt: now })
          .where(eq(userSettings.userId, user.id)),
      ]);
      const updatedRows = batchResults[0] as
        | Array<typeof watermarks.$inferSelect>
        | undefined;
      updated = updatedRows?.[0];
    } else {
      const [singleUpdated] = await resolved.db
        .update(watermarks)
        .set({
          ...(parsed.name !== undefined ? { name: parsed.name } : {}),
          ...(parsed.is_default !== undefined
            ? { isDefault: parsed.is_default }
            : {}),
          updatedAt: now,
        })
        .where(and(eq(watermarks.id, validId), eq(watermarks.userId, user.id)))
        .returning();
      updated = singleUpdated;
    }

    if (!updated) {
      throw new ApiHttpError(
        404,
        "WATERMARK_NOT_FOUND",
        "Preset watermark tidak ditemukan.",
      );
    }

    const item = await serializeWatermarkRow(updated, user.id, resolved.broker);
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
  deps?: WatermarkServiceDeps,
): Promise<NextResponse> {
  try {
    const resolved = deps ?? getDefaultDeps();
    const { user } = await resolved.requireUser(request.headers);
    const validId = uuidSchema.parse(watermarkId);

    const [deleted] = await resolved.db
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

    if (resolved.broker) {
      await resolved.broker
        .deleteUserObject({
          folder: "watermarks",
          userId: user.id,
          storageKey: deleted.storageKey,
        })
        .catch(() => undefined);
    }

    const usage = await getUserQuotaUsage(user.id, resolved.db);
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
