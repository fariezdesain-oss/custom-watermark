import { and, eq, gt, lte, ne, notInArray, or, sql } from "drizzle-orm";
import {
  MAX_PRESET_COUNT,
  MAX_PRESET_FILE_BYTES,
  MAX_RESULT_SAVE_BYTES,
  USER_STORAGE_QUOTA_BYTES,
} from "@/core/constants";
import {
  getDb,
  profiles,
  results,
  watermarks,
  type Database,
} from "@/server/db";
import { ApiHttpError } from "@/server/http/api-response";
import {
  getStorageBroker,
  type StorageBrokerService,
} from "@/server/storage/storage-broker";

export interface QuotaUsage {
  usedBytes: number;
  storageQuotaBytes: number;
  presetCount: number;
  maxPresets: number;
}

/**
 * Computes exact storage quota & preset count strictly scoped to `userId`.
 */
export async function getUserQuotaUsage(
  userId: string,
  dbClient: Database = getDb(),
  now: Date = new Date(),
): Promise<QuotaUsage> {
  const [profile] = await dbClient
    .select({
      storageQuotaBytes: profiles.storageQuotaBytes,
      maxPresets: profiles.maxPresets,
    })
    .from(profiles)
    .where(eq(profiles.id, userId))
    .limit(1);

  const [watermarkAgg] = await dbClient
    .select({
      count: sql<number>`count(*)::int`,
      bytes: sql<number>`coalesce(sum(${watermarks.fileSizeBytes}), 0)::bigint`,
    })
    .from(watermarks)
    .where(eq(watermarks.userId, userId));

  const [resultAgg] = await dbClient
    .select({
      bytes: sql<number>`coalesce(sum(${results.fileSizeBytes} + ${results.thumbnailSizeBytes}), 0)::bigint`,
    })
    .from(results)
    .where(
      and(
        eq(results.userId, userId),
        or(
          eq(results.status, "ready"),
          and(eq(results.status, "pending_upload"), gt(results.expiresAt, now)),
        ),
      ),
    );

  const watermarkBytes = Number(watermarkAgg?.bytes ?? 0);
  const resultBytes = Number(resultAgg?.bytes ?? 0);

  return {
    usedBytes: watermarkBytes + resultBytes,
    storageQuotaBytes: profile?.storageQuotaBytes ?? USER_STORAGE_QUOTA_BYTES,
    presetCount: Number(watermarkAgg?.count ?? 0),
    maxPresets: profile?.maxPresets ?? MAX_PRESET_COUNT,
  };
}

/**
 * Validates preset file size (<= 10 MB), preset count (< 20), and account total quota (<= 250 MB).
 */
export async function assertPresetQuotaAvailable(
  userId: string,
  newFileSizeBytes: number,
  dbClient: Database = getDb(),
): Promise<QuotaUsage> {
  if (newFileSizeBytes <= 0) {
    throw new ApiHttpError(400, "INVALID_FILE_SIZE", "Ukuran file preset tidak valid.");
  }
  if (newFileSizeBytes > MAX_PRESET_FILE_BYTES) {
    throw new ApiHttpError(
      413,
      "PRESET_TOO_LARGE",
      "Ukuran file preset maksimal 10 MB.",
    );
  }

  const usage = await getUserQuotaUsage(userId, dbClient);
  if (usage.presetCount >= usage.maxPresets) {
    throw new ApiHttpError(
      409,
      "PRESET_LIMIT_REACHED",
      `Batas maksimal ${usage.maxPresets} preset watermark tercapai. Hapus preset lama terlebih dahulu.`,
    );
  }

  if (usage.usedBytes + newFileSizeBytes > usage.storageQuotaBytes) {
    throw new ApiHttpError(
      409,
      "STORAGE_QUOTA_EXCEEDED",
      "Kuota penyimpanan akun penuh (250 MB). Hapus riwayat atau preset lama sebelum menyimpan.",
    );
  }

  return usage;
}

/**
 * Validates saved result file size (<= 100 MB) and account total quota (<= 250 MB).
 */
export async function assertResultSaveQuotaAvailable(
  userId: string,
  fileSizeBytes: number,
  thumbnailSizeBytes: number,
  dbClient: Database = getDb(),
): Promise<QuotaUsage> {
  if (fileSizeBytes <= 0 || thumbnailSizeBytes < 0) {
    throw new ApiHttpError(400, "INVALID_FILE_SIZE", "Ukuran file hasil tidak valid.");
  }
  if (fileSizeBytes > MAX_RESULT_SAVE_BYTES) {
    throw new ApiHttpError(
      413,
      "RESULT_TOO_LARGE",
      "Ukuran file simpan maksimal 100 MB. Anda tetap dapat mengunduhnya langsung secara lokal.",
    );
  }

  const usage = await getUserQuotaUsage(userId, dbClient);
  if (
    usage.usedBytes + fileSizeBytes + thumbnailSizeBytes >
    usage.storageQuotaBytes
  ) {
    throw new ApiHttpError(
      409,
      "STORAGE_QUOTA_EXCEEDED",
      "Kuota penyimpanan akun 250 MB sudah penuh. Hapus hasil lama di Riwayat untuk menyimpan hasil baru.",
    );
  }

  return usage;
}

/**
 * Deletes expired results (>= 30 days) from private R2/B2 storage and marks records expired.
 */
export async function cleanupExpiredResults(
  now: Date = new Date(),
  dbClient: Database = getDb(),
  broker: StorageBrokerService = getStorageBroker(),
): Promise<{ cleanedCount: number; freedBytes: number }> {
  const BATCH_SIZE = 100;
  const MAX_BATCHES = 20;
  const failedIds: string[] = [];
  let cleanedCount = 0;
  let freedBytes = 0;

  for (let batch = 0; batch < MAX_BATCHES; batch += 1) {
    const conditions = [
      lte(results.expiresAt, now),
      ne(results.status, "deleted"),
      ne(results.status, "expired"),
    ];
    if (failedIds.length > 0) {
      conditions.push(notInArray(results.id, failedIds));
    }

    const expiredRows = await dbClient
      .select({
        id: results.id,
        userId: results.userId,
        storageKey: results.storageKey,
        thumbnailStorageKey: results.thumbnailStorageKey,
        fileSizeBytes: results.fileSizeBytes,
        thumbnailSizeBytes: results.thumbnailSizeBytes,
      })
      .from(results)
      .where(and(...conditions))
      .limit(BATCH_SIZE);

    if (expiredRows.length === 0) {
      break;
    }

    let cleanedInBatch = 0;
    for (const row of expiredRows) {
      const outcomes = await Promise.allSettled([
        broker.deleteUserObject({
          folder: "results",
          userId: row.userId,
          storageKey: row.storageKey,
        }),
        ...(row.thumbnailStorageKey
          ? [
              broker.deleteUserObject({
                folder: "thumbnails",
                userId: row.userId,
                storageKey: row.thumbnailStorageKey,
              }),
            ]
          : []),
      ]);

      if (!outcomes.every((o) => o.status === "fulfilled")) {
        failedIds.push(row.id);
        continue;
      }

      await dbClient
        .update(results)
        .set({ status: "expired" })
        .where(and(eq(results.id, row.id), eq(results.userId, row.userId)));

      cleanedInBatch += 1;
      cleanedCount += 1;
      freedBytes += Number(row.fileSizeBytes) + Number(row.thumbnailSizeBytes);
    }

    if (expiredRows.length < BATCH_SIZE || cleanedInBatch === 0) {
      break;
    }
  }

  return { cleanedCount, freedBytes };
}
