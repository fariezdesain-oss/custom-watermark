import { randomUUID } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ALLOWED_IMAGE_MIME_TYPES, MAX_PRESET_FILE_BYTES } from "@/core/constants";
import { ensureUserProfileAndSettings } from "@/server/auth/provision";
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
const INLINE_STORAGE_PREFIX = "inline/";
const uuidSchema = z.string().uuid("ID preset watermark tidak valid.");

type AllowedImageMime = (typeof ALLOWED_IMAGE_MIME_TYPES)[number];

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

export const directWatermarkFieldsSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Nama preset wajib diisi.")
    .max(80, "Nama preset maksimal 80 karakter."),
  width: z.coerce
    .number()
    .int()
    .positive("Lebar gambar harus lebih dari 0.")
    .max(MAX_PG_INT4, "Lebar gambar terlalu besar."),
  height: z.coerce
    .number()
    .int()
    .positive("Tinggi gambar harus lebih dari 0.")
    .max(MAX_PG_INT4, "Tinggi gambar terlalu besar."),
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

function isInlineStorageKey(storageKey: string): boolean {
  return storageKey.startsWith(INLINE_STORAGE_PREFIX);
}

/**
 * Verifies actual PNG/JPEG/WebP binary signature instead of trusting client MIME strings alone.
 */
function detectImageMimeFromBytes(bytes: Uint8Array): AllowedImageMime | null {
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return "image/jpeg";
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  return null;
}

type SerializableWatermarkRow = Omit<
  typeof watermarks.$inferSelect,
  "inlineData"
> & {
  inlineData?: string | null;
};

async function serializeWatermarkRow(
  row: SerializableWatermarkRow,
  userId: string,
  broker: StorageBrokerService | null,
): Promise<WatermarkPresetItem> {
  let downloadUrl = "";
  if (isInlineStorageKey(row.storageKey)) {
    downloadUrl = `/api/watermarks/${row.id}/file`;
  } else if (broker && row.storageKey) {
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

async function persistWatermarkPresetRecord(params: {
  db: Database;
  userId: string;
  name: string;
  storageKey: string;
  inlineData: string | null;
  mimeType: string;
  fileSizeBytes: number;
  width: number;
  height: number;
  setAsDefault: boolean;
}): Promise<typeof watermarks.$inferSelect> {
  const now = new Date();
  let created: typeof watermarks.$inferSelect | undefined;

  if (params.setAsDefault) {
    const newWatermarkId = randomUUID();
    const batchResults = await executeAtomicBatch(params.db, [
      params.db
        .update(watermarks)
        .set({ isDefault: false, updatedAt: now })
        .where(eq(watermarks.userId, params.userId)),
      params.db
        .insert(watermarks)
        .values({
          id: newWatermarkId,
          userId: params.userId,
          name: params.name,
          storageKey: params.storageKey,
          inlineData: params.inlineData,
          mimeType: params.mimeType,
          fileSizeBytes: params.fileSizeBytes,
          width: params.width,
          height: params.height,
          isDefault: true,
        })
        .returning(),
      params.db
        .update(userSettings)
        .set({ defaultWatermarkId: newWatermarkId, updatedAt: now })
        .where(eq(userSettings.userId, params.userId)),
    ]);
    const insertedRows = batchResults[1] as
      | Array<typeof watermarks.$inferSelect>
      | undefined;
    created = insertedRows?.[0];
  } else {
    const [inserted] = await params.db
      .insert(watermarks)
      .values({
        userId: params.userId,
        name: params.name,
        storageKey: params.storageKey,
        inlineData: params.inlineData,
        mimeType: params.mimeType,
        fileSizeBytes: params.fileSizeBytes,
        width: params.width,
        height: params.height,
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

  return created;
}

export async function handleListWatermarks(
  request: Request,
  deps?: WatermarkServiceDeps,
): Promise<NextResponse> {
  try {
    const resolved = deps ?? getDefaultDeps();
    const { user } = await resolved.requireUser(request.headers);

    const rows = await resolved.db
      .select({
        id: watermarks.id,
        userId: watermarks.userId,
        name: watermarks.name,
        storageKey: watermarks.storageKey,
        mimeType: watermarks.mimeType,
        fileSizeBytes: watermarks.fileSizeBytes,
        width: watermarks.width,
        height: watermarks.height,
        isDefault: watermarks.isDefault,
        createdAt: watermarks.createdAt,
        updatedAt: watermarks.updatedAt,
      })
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

    return apiOk(
      {
        items,
        usage: serializeQuota(usage),
        storage_mode: resolved.broker ? "object_storage" : "database",
      },
      200,
    );
  } catch (error) {
    return handleRouteError(error);
  }
}

/**
 * Handles direct preset creation into Neon PostgreSQL when object storage is not configured
 * or when clients submit multipart FormData directly to `POST /api/watermarks`.
 */
export async function handleCreateWatermarkDirect(
  request: Request,
  deps?: WatermarkServiceDeps,
): Promise<NextResponse> {
  try {
    const resolved = deps ?? getDefaultDeps();
    const { user } = await resolved.requireUser(request.headers);

    const formData = await request.formData();
    const fileEntry = formData.get("file");
    if (!(fileEntry instanceof Blob)) {
      throw new ApiHttpError(
        400,
        "MISSING_FILE",
        "File logo preset wajib disertakan.",
      );
    }

    const bytes = new Uint8Array(await fileEntry.arrayBuffer());
    if (bytes.byteLength <= 0) {
      throw new ApiHttpError(
        400,
        "INVALID_FILE_SIZE",
        "Ukuran file preset tidak boleh kosong.",
      );
    }
    if (bytes.byteLength > MAX_PRESET_FILE_BYTES) {
      throw new ApiHttpError(
        413,
        "PRESET_TOO_LARGE",
        "Ukuran file preset maksimal 10 MB.",
      );
    }

    const detectedMime = detectImageMimeFromBytes(bytes);
    if (!detectedMime) {
      throw new ApiHttpError(
        400,
        "UNSUPPORTED_MIME_TYPE",
        "File logo harus berformat gambar PNG, JPG, atau WebP yang valid.",
      );
    }

    const rawSetDefault = formData.get("set_as_default");
    const parsed = directWatermarkFieldsSchema.parse({
      name: formData.get("name"),
      width: formData.get("width"),
      height: formData.get("height"),
      set_as_default: rawSetDefault === "true" || rawSetDefault === "1",
    });

    await ensureUserProfileAndSettings(
      {
        id: user.id,
        email: user.email,
        name: user.displayName,
        image: user.image,
      },
      resolved.db,
    );

    await assertPresetQuotaAvailable(user.id, bytes.byteLength, resolved.db);

    const ext = mimeTypeToExtension(detectedMime);
    const storageKey = `${INLINE_STORAGE_PREFIX}${user.id}/${randomUUID()}.${ext}`;
    const inlineData = Buffer.from(bytes).toString("base64");

    const created = await persistWatermarkPresetRecord({
      db: resolved.db,
      userId: user.id,
      name: parsed.name,
      storageKey,
      inlineData,
      mimeType: detectedMime,
      fileSizeBytes: bytes.byteLength,
      width: parsed.width,
      height: parsed.height,
      setAsDefault: parsed.set_as_default,
    });

    const item = await serializeWatermarkRow(created, user.id, resolved.broker);
    return apiOk({ item }, 201);
  } catch (error) {
    return handleRouteError(error);
  }
}

/**
 * Streams an owner-scoped watermark preset image directly from Neon PostgreSQL (`GET /api/watermarks/[id]/file`)
 * or redirects to a short-lived signed URL when backed by object storage.
 */
export async function handleGetWatermarkFile(
  request: Request,
  watermarkId: string,
  deps?: WatermarkServiceDeps,
): Promise<NextResponse> {
  try {
    const resolved = deps ?? getDefaultDeps();
    const { user } = await resolved.requireUser(request.headers);
    const validId = uuidSchema.parse(watermarkId);

    const [row] = await resolved.db
      .select()
      .from(watermarks)
      .where(and(eq(watermarks.id, validId), eq(watermarks.userId, user.id)))
      .limit(1);

    if (!row) {
      throw new ApiHttpError(
        404,
        "WATERMARK_NOT_FOUND",
        "Preset watermark tidak ditemukan.",
      );
    }

    if (row.inlineData) {
      const buffer = Buffer.from(row.inlineData, "base64");
      return new NextResponse(buffer, {
        status: 200,
        headers: {
          "content-type": row.mimeType,
          "content-length": String(buffer.byteLength),
          "cache-control": "private, max-age=3600",
          "x-content-type-options": "nosniff",
        },
      });
    }

    if (resolved.broker && row.storageKey && !isInlineStorageKey(row.storageKey)) {
      const signed = await resolved.broker.issueDownloadUrl({
        folder: "watermarks",
        userId: user.id,
        storageKey: row.storageKey,
      });
      return NextResponse.redirect(signed.downloadUrl, 307);
    }

    throw new ApiHttpError(
      404,
      "WATERMARK_FILE_NOT_FOUND",
      "Data gambar preset tidak ditemukan.",
    );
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

      const created = await persistWatermarkPresetRecord({
        db: resolved.db,
        userId: user.id,
        name: parsed.name,
        storageKey: parsed.storage_key,
        inlineData: null,
        mimeType: parsed.mime_type,
        fileSizeBytes: actualSizeBytes,
        width: parsed.width,
        height: parsed.height,
        setAsDefault: parsed.set_as_default,
      });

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

    if (resolved.broker && !isInlineStorageKey(deleted.storageKey)) {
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
