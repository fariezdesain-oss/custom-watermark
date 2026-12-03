import { randomUUID, timingSafeEqual } from "node:crypto";
import { and, desc, eq, gt, ilike, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  MAX_RESULT_SAVE_BYTES,
  PENDING_UPLOAD_TTL_MINUTES,
  RESULT_RETENTION_DAYS,
} from "@/core/constants";
import { watermarkConfigSchema } from "@/core/domain/watermark-config";
import {
  requireAuthenticatedUser,
  type AuthenticatedSession,
} from "@/server/auth/session";
import {
  getDb,
  results,
  watermarks,
  type Database,
} from "@/server/db";
import {
  ApiHttpError,
  apiOk,
  handleRouteError,
} from "@/server/http/api-response";
import {
  assertResultSaveQuotaAvailable,
  cleanupExpiredResults,
  getUserQuotaUsage,
  type QuotaUsage,
} from "@/server/quota/quota-service";
import {
  assertUserOwnedStorageKey,
  getOptionalStorageBroker,
  requireStorageBroker,
  type StorageBrokerService,
} from "@/server/storage/storage-broker";

const MAX_PG_INT4 = 2_147_483_647;
const MAX_THUMBNAIL_BYTES = 5 * 1024 * 1024;
const uuidSchema = z.string().uuid("ID hasil tidak valid.");
const DAY_MS = 24 * 60 * 60 * 1000;

export const listResultsQuerySchema = z.object({
  media_type: z.enum(["image", "video"]).optional(),
  q: z.string().trim().max(120).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(24),
  offset: z.coerce.number().int().min(0).max(100_000).default(0),
});

export const presignResultSchema = z
  .object({
    media_type: z.enum(["image", "video"]),
    original_filename: z
      .string()
      .trim()
      .min(1, "Nama file wajib diisi.")
      .max(180, "Nama file maksimal 180 karakter."),
    output_format: z.enum(["jpg", "png", "webp", "mp4"]),
    mime_type: z.enum(["image/jpeg", "image/png", "image/webp", "video/mp4"]),
    file_size_bytes: z
      .number()
      .int()
      .positive("Ukuran file harus lebih dari 0."),
    thumbnail_size_bytes: z
      .number()
      .int()
      .min(0, "Ukuran thumbnail tidak valid.")
      .max(MAX_THUMBNAIL_BYTES, "Thumbnail maksimal 5 MB.")
      .optional()
      .default(0),
    thumbnail_mime_type: z
      .enum(["image/webp", "image/png"])
      .optional()
      .default("image/webp"),
    width: z.number().int().positive().max(MAX_PG_INT4).nullable().optional(),
    height: z.number().int().positive().max(MAX_PG_INT4).nullable().optional(),
    duration_seconds: z
      .number()
      .finite()
      .nonnegative()
      .max(99_999_999)
      .nullable()
      .optional(),
    watermark_id: uuidSchema.nullable().optional(),
    config_snapshot: watermarkConfigSchema,
  })
  .superRefine((val, ctx) => {
    if (val.media_type === "video") {
      if (val.output_format !== "mp4" || val.mime_type !== "video/mp4") {
        ctx.addIssue({
          code: "custom",
          message: "Hasil video wajib menggunakan format MP4 (video/mp4).",
          path: ["mime_type"],
        });
      }
      return;
    }

    const expectedMimeByFormat: Record<string, string> = {
      jpg: "image/jpeg",
      png: "image/png",
      webp: "image/webp",
    };
    if (
      val.output_format === "mp4" ||
      expectedMimeByFormat[val.output_format] !== val.mime_type
    ) {
      ctx.addIssue({
        code: "custom",
        message: "Format gambar dan tipe MIME hasil harus sesuai (JPG/PNG/WebP).",
        path: ["mime_type"],
      });
    }
  });

export const confirmResultSchema = z.object({
  result_id: uuidSchema,
});

export interface ResultHistoryItem {
  id: string;
  watermark_id: string | null;
  media_type: "image" | "video";
  original_filename: string;
  output_format: string;
  file_size_bytes: number;
  width: number | null;
  height: number | null;
  duration_seconds: number | null;
  config_snapshot: unknown;
  thumbnail_url: string;
  created_at: string;
  expires_at: string;
  days_remaining: number;
}

export interface ResultServiceDeps {
  db: Database;
  broker: StorageBrokerService | null;
  requireUser: (headers?: Headers) => Promise<AuthenticatedSession>;
  now: () => Date;
  cronSecret?: string;
}

function getDefaultDeps(): ResultServiceDeps {
  return {
    db: getDb(),
    broker: getOptionalStorageBroker(),
    requireUser: (hdrs) => requireAuthenticatedUser(hdrs),
    now: () => new Date(),
    cronSecret: process.env.CRON_SECRET,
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

async function readJsonBody(request: Request): Promise<unknown> {
  const text = await request.text();
  if (!text.trim()) return {};
  return JSON.parse(text) as unknown;
}

function sanitizeDownloadFilename(
  originalFilename: string,
  outputFormat: string,
): string {
  const stripped = originalFilename
    .replace(/\.[^.]+$/, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  const base = stripped || "watermark-result";
  return `${base}-watermarked.${outputFormat}`;
}

async function serializeResultRow(
  row: typeof results.$inferSelect,
  userId: string,
  broker: StorageBrokerService | null,
  nowDate: Date,
): Promise<ResultHistoryItem> {
  let thumbnailUrl = "";
  if (broker && row.thumbnailStorageKey && row.thumbnailSizeBytes > 0) {
    try {
      const signed = await broker.issueDownloadUrl({
        folder: "thumbnails",
        userId,
        storageKey: row.thumbnailStorageKey,
      });
      thumbnailUrl = signed.downloadUrl;
    } catch {
      thumbnailUrl = "";
    }
  }

  const remainingMs = Math.max(0, row.expiresAt.getTime() - nowDate.getTime());
  const daysRemaining = Math.max(0, Math.ceil(remainingMs / DAY_MS));

  return {
    id: row.id,
    watermark_id: row.watermarkId ?? null,
    media_type: row.mediaType === "video" ? "video" : "image",
    original_filename: row.originalFilename,
    output_format: row.outputFormat,
    file_size_bytes: Number(row.fileSizeBytes),
    width: row.width ?? null,
    height: row.height ?? null,
    duration_seconds:
      row.durationSeconds === null || row.durationSeconds === undefined
        ? null
        : Number(row.durationSeconds),
    config_snapshot: row.configSnapshot,
    thumbnail_url: thumbnailUrl,
    created_at: row.createdAt.toISOString(),
    expires_at: row.expiresAt.toISOString(),
    days_remaining: daysRemaining,
  };
}

function escapeIlikePattern(value: string): string {
  return value.replace(/[%_\\]/g, "\\$&");
}

function verifyBearerToken(
  authorizationHeader: string | null,
  expectedSecret: string | undefined,
): boolean {
  if (!expectedSecret || expectedSecret.trim().length === 0) {
    return false;
  }
  if (!authorizationHeader || !authorizationHeader.startsWith("Bearer ")) {
    return false;
  }
  const provided = authorizationHeader.slice("Bearer ".length).trim();
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expectedSecret.trim(), "utf8");
  if (a.length !== b.length) {
    return false;
  }
  return timingSafeEqual(a, b);
}

/**
 * Lists saved results owned by the authenticated user with media_type/search/pagination.
 */
export async function handleListResults(
  request: Request,
  deps?: ResultServiceDeps,
): Promise<NextResponse> {
  try {
    const resolved = deps ?? getDefaultDeps();
    const { user } = await resolved.requireUser(request.headers);
    const url = new URL(request.url);
    const parsedQuery = listResultsQuerySchema.parse({
      media_type: url.searchParams.get("media_type") || undefined,
      q: url.searchParams.get("q") || undefined,
      limit: url.searchParams.get("limit") || undefined,
      offset: url.searchParams.get("offset") || undefined,
    });

    const nowDate = resolved.now();
    const conditions = [
      eq(results.userId, user.id),
      eq(results.status, "ready"),
      gt(results.expiresAt, nowDate),
    ];

    if (parsedQuery.media_type) {
      conditions.push(eq(results.mediaType, parsedQuery.media_type));
    }

    if (parsedQuery.q && parsedQuery.q.length > 0) {
      conditions.push(
        ilike(results.originalFilename, `%${escapeIlikePattern(parsedQuery.q)}%`),
      );
    }

    const [rows, totalRow, usage] = await Promise.all([
      resolved.db
        .select()
        .from(results)
        .where(and(...conditions))
        .orderBy(desc(results.createdAt))
        .limit(parsedQuery.limit)
        .offset(parsedQuery.offset),
      resolved.db
        .select({ count: sql<number>`count(*)::int` })
        .from(results)
        .where(and(...conditions)),
      getUserQuotaUsage(user.id, resolved.db),
    ]);

    const items = await Promise.all(
      rows.map((row) =>
        serializeResultRow(row, user.id, resolved.broker, nowDate),
      ),
    );

    return apiOk(
      {
        items,
        total: Number(totalRow[0]?.count ?? items.length),
        usage: serializeQuota(usage),
      },
      200,
    );
  } catch (error) {
    return handleRouteError(error);
  }
}

/**
 * Issues short-lived presigned upload URLs for result & optional WebP thumbnail after quota checks.
 */
export async function handlePresignResult(
  request: Request,
  deps?: ResultServiceDeps,
): Promise<NextResponse> {
  try {
    const resolved = deps ?? getDefaultDeps();
    const { user } = await resolved.requireUser(request.headers);
    const body = await readJsonBody(request);
    const parsed = presignResultSchema.parse(body);

    await assertResultSaveQuotaAvailable(
      user.id,
      parsed.file_size_bytes,
      parsed.thumbnail_size_bytes,
      resolved.db,
    );

    let verifiedWatermarkId: string | null = null;
    if (parsed.watermark_id) {
      const [ownedPreset] = await resolved.db
        .select({ id: watermarks.id })
        .from(watermarks)
        .where(
          and(
            eq(watermarks.id, parsed.watermark_id),
            eq(watermarks.userId, user.id),
          ),
        )
        .limit(1);

      if (!ownedPreset) {
        throw new ApiHttpError(
          404,
          "PRESET_NOT_FOUND",
          "Preset watermark tidak ditemukan pada akun Anda.",
        );
      }
      verifiedWatermarkId = ownedPreset.id;
    }

    const broker = requireStorageBroker(resolved.broker);
    const hasThumbnail = parsed.thumbnail_size_bytes > 0;
    const resultUpload = await broker.issueUploadUrl({
      folder: "results",
      userId: user.id,
      mimeType: parsed.mime_type,
    });
    const thumbUpload = hasThumbnail
      ? await broker.issueUploadUrl({
          folder: "thumbnails",
          userId: user.id,
          mimeType: parsed.thumbnail_mime_type,
        })
      : null;

    assertUserOwnedStorageKey(resultUpload.storageKey, "results", user.id);
    if (thumbUpload) {
      assertUserOwnedStorageKey(thumbUpload.storageKey, "thumbnails", user.id);
    }

    const nowDate = resolved.now();
    const pendingExpiresAt = new Date(
      nowDate.getTime() + PENDING_UPLOAD_TTL_MINUTES * 60 * 1000,
    );
    const resultId = randomUUID();

    await resolved.db.insert(results).values({
      id: resultId,
      userId: user.id,
      watermarkId: verifiedWatermarkId,
      mediaType: parsed.media_type,
      originalFilename: parsed.original_filename,
      outputFormat: parsed.output_format,
      mimeType: parsed.mime_type,
      storageKey: resultUpload.storageKey,
      thumbnailStorageKey: thumbUpload?.storageKey ?? null,
      fileSizeBytes: parsed.file_size_bytes,
      thumbnailSizeBytes: parsed.thumbnail_size_bytes,
      width: parsed.width ?? null,
      height: parsed.height ?? null,
      durationSeconds:
        parsed.duration_seconds !== null && parsed.duration_seconds !== undefined
          ? String(parsed.duration_seconds)
          : null,
      configSnapshot: parsed.config_snapshot,
      status: "pending_upload",
      createdAt: nowDate,
      expiresAt: pendingExpiresAt,
    });

    return apiOk(
      {
        result_id: resultId,
        storage_key: resultUpload.storageKey,
        upload_url: resultUpload.uploadUrl,
        thumbnail_storage_key: thumbUpload?.storageKey ?? null,
        thumbnail_upload_url: thumbUpload?.uploadUrl ?? "",
        thumbnail_mime_type: parsed.thumbnail_mime_type,
        expires_in_seconds: resultUpload.expiresInSeconds,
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

/**
 * Verifies uploaded result object in private storage, marks result ready, and sets +30 days expiry.
 */
export async function handleConfirmResult(
  request: Request,
  deps?: ResultServiceDeps,
): Promise<NextResponse> {
  try {
    const resolved = deps ?? getDefaultDeps();
    const { user } = await resolved.requireUser(request.headers);
    const body = await readJsonBody(request);
    const parsed = confirmResultSchema.parse(body);

    const [existing] = await resolved.db
      .select()
      .from(results)
      .where(
        and(eq(results.id, parsed.result_id), eq(results.userId, user.id)),
      )
      .limit(1);

    if (!existing || existing.status === "deleted" || existing.status === "expired") {
      throw new ApiHttpError(
        404,
        "RESULT_NOT_FOUND",
        "Riwayat hasil tidak ditemukan.",
      );
    }

    if (existing.status !== "pending_upload") {
      throw new ApiHttpError(
        409,
        "RESULT_ALREADY_CONFIRMED",
        "Riwayat hasil ini sudah pernah dikonfirmasi.",
      );
    }

    const broker = requireStorageBroker(resolved.broker);
    assertUserOwnedStorageKey(existing.storageKey, "results", user.id);
    const resultMeta = await broker.verifyUserObjectExists({
      folder: "results",
      userId: user.id,
      storageKey: existing.storageKey,
    });

    const cleanupRejectedResult = async () => {
      await Promise.allSettled([
        broker.deleteUserObject({
          folder: "results",
          userId: user.id,
          storageKey: existing.storageKey,
        }),
        ...(existing.thumbnailStorageKey
          ? [
              broker.deleteUserObject({
                folder: "thumbnails",
                userId: user.id,
                storageKey: existing.thumbnailStorageKey,
              }),
            ]
          : []),
      ]);
      await resolved.db
        .delete(results)
        .where(and(eq(results.id, existing.id), eq(results.userId, user.id)))
        .catch(() => undefined);
    };

    let actualFileBytes = Number(existing.fileSizeBytes);
    let actualThumbBytes = Number(existing.thumbnailSizeBytes);

    try {
      const uploadedMime = resultMeta.contentType?.split(";")[0]?.trim().toLowerCase();
      if (uploadedMime && uploadedMime !== existing.mimeType) {
        throw new ApiHttpError(
          400,
          "MIME_MISMATCH",
          "Tipe file hasil yang diunggah tidak sesuai format yang didaftarkan.",
        );
      }

      if (typeof resultMeta.contentLength === "number") {
        if (resultMeta.contentLength <= 0) {
          throw new ApiHttpError(400, "INVALID_FILE_SIZE", "File hasil di storage kosong.");
        }
        if (resultMeta.contentLength > MAX_RESULT_SAVE_BYTES) {
          throw new ApiHttpError(
            413,
            "RESULT_TOO_LARGE",
            "Ukuran file hasil di storage melebihi batas 100 MB.",
          );
        }
        actualFileBytes = resultMeta.contentLength;
      }

      if (existing.thumbnailStorageKey && existing.thumbnailSizeBytes > 0) {
        assertUserOwnedStorageKey(
          existing.thumbnailStorageKey,
          "thumbnails",
          user.id,
        );
        const thumbMeta = await broker.verifyUserObjectExists({
          folder: "thumbnails",
          userId: user.id,
          storageKey: existing.thumbnailStorageKey,
        });
        const thumbMime = thumbMeta.contentType?.split(";")[0]?.trim().toLowerCase();
        if (thumbMime && thumbMime !== "image/webp" && thumbMime !== "image/png") {
          throw new ApiHttpError(
            400,
            "INVALID_THUMBNAIL_MIME",
            "Format thumbnail di storage tidak didukung.",
          );
        }
        if (typeof thumbMeta.contentLength === "number") {
          if (thumbMeta.contentLength > MAX_THUMBNAIL_BYTES) {
            throw new ApiHttpError(
              413,
              "THUMBNAIL_TOO_LARGE",
              "Ukuran thumbnail di storage melebihi 5 MB.",
            );
          }
          actualThumbBytes = thumbMeta.contentLength;
        }
      }

      const reservedBytes =
        Number(existing.fileSizeBytes) + Number(existing.thumbnailSizeBytes);
      const actualTotalBytes = actualFileBytes + actualThumbBytes;
      if (actualTotalBytes > reservedBytes) {
        const usageBefore = await getUserQuotaUsage(user.id, resolved.db);
        const projected = usageBefore.usedBytes - reservedBytes + actualTotalBytes;
        if (projected > usageBefore.storageQuotaBytes) {
          throw new ApiHttpError(
            409,
            "STORAGE_QUOTA_EXCEEDED",
            "Kuota penyimpanan akun 250 MB tidak mencukupi untuk ukuran file aktual.",
          );
        }
      }
    } catch (innerError) {
      await cleanupRejectedResult();
      throw innerError;
    }

    const nowDate = resolved.now();
    const expiresAt = new Date(
      nowDate.getTime() + RESULT_RETENTION_DAYS * DAY_MS,
    );

    const [updated] = await resolved.db
      .update(results)
      .set({
        status: "ready",
        fileSizeBytes: actualFileBytes,
        thumbnailSizeBytes: actualThumbBytes,
        expiresAt,
      })
      .where(
        and(eq(results.id, existing.id), eq(results.userId, user.id)),
      )
      .returning();

    const row = updated ?? {
      ...existing,
      status: "ready",
      fileSizeBytes: actualFileBytes,
      thumbnailSizeBytes: actualThumbBytes,
      expiresAt,
    };
    const [item, usage] = await Promise.all([
      serializeResultRow(row, user.id, broker, nowDate),
      getUserQuotaUsage(user.id, resolved.db),
    ]);

    return apiOk({ item, usage: serializeQuota(usage) }, 201);
  } catch (error) {
    if (error instanceof SyntaxError) {
      return handleRouteError(
        new ApiHttpError(400, "INVALID_JSON", "Format JSON request tidak valid."),
      );
    }
    return handleRouteError(error);
  }
}

/**
 * Issues a short-lived signed attachment URL to re-download an owned saved result.
 */
export async function handleDownloadResult(
  request: Request,
  resultId: string,
  deps?: ResultServiceDeps,
): Promise<NextResponse> {
  try {
    const resolved = deps ?? getDefaultDeps();
    const { user } = await resolved.requireUser(request.headers);
    const id = uuidSchema.parse(resultId);
    const nowDate = resolved.now();

    const [row] = await resolved.db
      .select()
      .from(results)
      .where(
        and(
          eq(results.id, id),
          eq(results.userId, user.id),
          eq(results.status, "ready"),
        ),
      )
      .limit(1);

    if (!row) {
      throw new ApiHttpError(
        404,
        "RESULT_NOT_FOUND",
        "Riwayat hasil tidak ditemukan.",
      );
    }

    if (row.expiresAt.getTime() <= nowDate.getTime()) {
      throw new ApiHttpError(
        404,
        "RESULT_EXPIRED",
        "Masa simpan hasil (30 hari) telah berakhir.",
      );
    }

    const filename = sanitizeDownloadFilename(
      row.originalFilename,
      row.outputFormat,
    );

    const broker = requireStorageBroker(resolved.broker);
    const issued = await broker.issueDownloadUrl({
      folder: "results",
      userId: user.id,
      storageKey: row.storageKey,
      filename,
    });

    return apiOk(
      {
        download_url: issued.downloadUrl,
        filename,
        expires_in_seconds: issued.expiresInSeconds,
      },
      200,
    );
  } catch (error) {
    return handleRouteError(error);
  }
}

/**
 * Deletes an owned result record and its associated private storage objects (result + thumbnail).
 */
export async function handleDeleteResult(
  request: Request,
  resultId: string,
  deps?: ResultServiceDeps,
): Promise<NextResponse> {
  try {
    const resolved = deps ?? getDefaultDeps();
    const { user } = await resolved.requireUser(request.headers);
    const id = uuidSchema.parse(resultId);

    const [row] = await resolved.db
      .select()
      .from(results)
      .where(and(eq(results.id, id), eq(results.userId, user.id)))
      .limit(1);

    if (!row || row.status === "deleted") {
      throw new ApiHttpError(
        404,
        "RESULT_NOT_FOUND",
        "Riwayat hasil tidak ditemukan.",
      );
    }

    if (resolved.broker) {
      await Promise.allSettled([
        resolved.broker.deleteUserObject({
          folder: "results",
          userId: user.id,
          storageKey: row.storageKey,
        }),
        ...(row.thumbnailStorageKey
          ? [
              resolved.broker.deleteUserObject({
                folder: "thumbnails",
                userId: user.id,
                storageKey: row.thumbnailStorageKey,
              }),
            ]
          : []),
      ]);
    }

    await resolved.db
      .delete(results)
      .where(and(eq(results.id, id), eq(results.userId, user.id)));

    const usage = await getUserQuotaUsage(user.id, resolved.db);
    return apiOk({ deleted_id: id, usage: serializeQuota(usage) }, 200);
  } catch (error) {
    return handleRouteError(error);
  }
}

/**
 * Protected scheduled cleanup endpoint that purges expired (> 30 days) results and storage objects.
 */
export async function handleCronCleanup(
  request: Request,
  deps?: ResultServiceDeps,
): Promise<NextResponse> {
  try {
    const resolved = deps ?? getDefaultDeps();
    const authorized = verifyBearerToken(
      request.headers.get("authorization"),
      resolved.cronSecret,
    );
    if (!authorized) {
      throw new ApiHttpError(
        401,
        "UNAUTHORIZED_CRON",
        "Token otorisasi cron cleanup tidak valid.",
      );
    }

    const broker = requireStorageBroker(resolved.broker);
    const result = await cleanupExpiredResults(
      resolved.now(),
      resolved.db,
      broker,
    );

    return apiOk(
      {
        cleaned_count: result.cleanedCount,
        freed_bytes: result.freedBytes,
      },
      200,
    );
  } catch (error) {
    return handleRouteError(error);
  }
}
