import { eq, sql } from "drizzle-orm";
import {
  MAX_PRESET_COUNT,
  MAX_PRESET_FILE_BYTES,
  USER_STORAGE_QUOTA_BYTES,
} from "@/core/constants";
import {
  getDb,
  profiles,
  watermarks,
  type Database,
} from "@/server/db";
import { ApiHttpError } from "@/server/http/api-response";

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

  const watermarkBytes = Number(watermarkAgg?.bytes ?? 0);

  return {
    usedBytes: watermarkBytes,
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
      "Kuota penyimpanan akun penuh (250 MB). Hapus preset lama terlebih dahulu.",
    );
  }

  return usage;
}
