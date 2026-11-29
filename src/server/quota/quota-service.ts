import type { SupabaseClient } from "@supabase/supabase-js";
import type { QuotaUsage } from "@/core/domain";
import {
  DEFAULT_USER_STORAGE_QUOTA_BYTES,
  MAX_PRESETS_PER_USER,
  MAX_SAVED_RESULT_BYTES,
  MAX_WATERMARK_PRESET_BYTES,
} from "@/shared/constants";
import { AppApiError } from "../http";

export type UserQuotaSnapshot = QuotaUsage;

export interface ExpiredResultRecord {
  id: string;
  user_id: string;
  storage_key: string;
  thumbnail_storage_key: string | null;
  file_size_bytes: number;
  thumbnail_size_bytes: number;
}

export interface CleanupSummary {
  cleaned_count: number;
  freed_bytes: number;
}

export interface QuotaRepository {
  getQuotaSnapshot(userId: string): Promise<UserQuotaSnapshot>;
  listExpiredResults(nowIso: string, limit: number): Promise<ExpiredResultRecord[]>;
  markResultsExpired(resultIds: string[]): Promise<void>;
}

/**
 * Supabase Postgres repository reading storage usage RPC, profile limits, and expired results.
 */
export class SupabaseQuotaRepository implements QuotaRepository {
  constructor(private readonly client: SupabaseClient) {}

  async getQuotaSnapshot(userId: string): Promise<UserQuotaSnapshot> {
    const [{ data: profile }, { data: usageRows, error: rpcError }] =
      await Promise.all([
        this.client
          .from("profiles")
          .select("storage_quota_bytes, max_presets")
          .eq("id", userId)
          .maybeSingle(),
        this.client.rpc("get_user_storage_usage", { p_user_id: userId }),
      ]);

    if (rpcError) {
      throw new AppApiError(
        "QUOTA_QUERY_FAILED",
        rpcError.message || "Gagal memeriksa penggunaan kuota penyimpanan.",
        500,
      );
    }

    const row = Array.isArray(usageRows) ? usageRows[0] : usageRows;
    const usedBytes = Number(row?.used_bytes ?? 0);
    const presetCount = Number(row?.preset_count ?? 0);

    return {
      used_bytes: Number.isFinite(usedBytes) ? Math.max(0, usedBytes) : 0,
      storage_quota_bytes: Number(
        profile?.storage_quota_bytes ?? DEFAULT_USER_STORAGE_QUOTA_BYTES,
      ),
      preset_count: Number.isFinite(presetCount) ? Math.max(0, presetCount) : 0,
      max_presets: Number(profile?.max_presets ?? MAX_PRESETS_PER_USER),
    };
  }

  async listExpiredResults(
    nowIso: string,
    limit: number,
  ): Promise<ExpiredResultRecord[]> {
    const { data, error } = await this.client
      .from("results")
      .select(
        "id, user_id, storage_key, thumbnail_storage_key, file_size_bytes, thumbnail_size_bytes",
      )
      .eq("status", "ready")
      .lte("expires_at", nowIso)
      .order("expires_at", { ascending: true })
      .limit(limit);

    if (error) {
      throw new AppApiError(
        "CLEANUP_QUERY_FAILED",
        error.message || "Gagal mengambil daftar hasil kedaluwarsa.",
        500,
      );
    }

    return (data ?? []).map((row) => ({
      id: String(row.id),
      user_id: String(row.user_id),
      storage_key: String(row.storage_key),
      thumbnail_storage_key: row.thumbnail_storage_key
        ? String(row.thumbnail_storage_key)
        : null,
      file_size_bytes: Number(row.file_size_bytes ?? 0),
      thumbnail_size_bytes: Number(row.thumbnail_size_bytes ?? 0),
    }));
  }

  async markResultsExpired(resultIds: string[]): Promise<void> {
    if (resultIds.length === 0) return;

    const { error } = await this.client
      .from("results")
      .update({ status: "expired" })
      .in("id", resultIds);

    if (error) {
      throw new AppApiError(
        "CLEANUP_UPDATE_FAILED",
        error.message || "Gagal menandai hasil kedaluwarsa di basis data.",
        500,
      );
    }
  }
}

/**
 * Enforces per-user preset/storage quotas (20 presets, 10 MB preset, 100 MB result, 250 MB quota)
 * and performs 30-day retention cleanup across object storage + database.
 */
export class QuotaAndRetentionService {
  constructor(private readonly repository: QuotaRepository) {}

  async getUsage(userId: string): Promise<QuotaUsage> {
    return this.repository.getQuotaSnapshot(userId);
  }

  async assertCanUploadPreset(
    userId: string,
    fileSizeBytes: number,
  ): Promise<QuotaUsage> {
    if (fileSizeBytes <= 0) {
      throw new AppApiError(
        "INVALID_FILE_SIZE",
        "Ukuran berkas watermark tidak valid.",
        400,
      );
    }
    if (fileSizeBytes > MAX_WATERMARK_PRESET_BYTES) {
      throw new AppApiError(
        "PAYLOAD_TOO_LARGE",
        "Ukuran gambar watermark maksimal 10 MB per preset.",
        413,
      );
    }

    const usage = await this.repository.getQuotaSnapshot(userId);
    if (usage.preset_count >= usage.max_presets) {
      throw new AppApiError(
        "PRESET_LIMIT_EXCEEDED",
        `Batas maksimal ${usage.max_presets} preset watermark telah tercapai. Hapus preset lama terlebih dahulu.`,
        409,
      );
    }
    if (usage.used_bytes + fileSizeBytes > usage.storage_quota_bytes) {
      throw new AppApiError(
        "STORAGE_QUOTA_EXCEEDED",
        "Kuota penyimpanan akun 250 MB penuh. Hapus hasil atau preset lama untuk melanjutkan.",
        409,
      );
    }

    return usage;
  }

  async assertCanSaveResult(
    userId: string,
    fileSizeBytes: number,
    thumbnailSizeBytes = 0,
  ): Promise<QuotaUsage> {
    if (fileSizeBytes <= 0 || thumbnailSizeBytes < 0) {
      throw new AppApiError(
        "INVALID_FILE_SIZE",
        "Ukuran berkas hasil watermark tidak valid.",
        400,
      );
    }
    if (fileSizeBytes > MAX_SAVED_RESULT_BYTES) {
      throw new AppApiError(
        "PAYLOAD_TOO_LARGE",
        "Ukuran hasil watermark yang disimpan ke akun maksimal 100 MB.",
        413,
      );
    }

    const usage = await this.repository.getQuotaSnapshot(userId);
    const totalNeeded = fileSizeBytes + thumbnailSizeBytes;
    if (usage.used_bytes + totalNeeded > usage.storage_quota_bytes) {
      throw new AppApiError(
        "STORAGE_QUOTA_EXCEEDED",
        "Kuota penyimpanan akun 250 MB tidak mencukupi untuk menyimpan hasil ini.",
        409,
      );
    }

    return usage;
  }

  async cleanupExpiredResults(options: {
    deleteObjectByKey: (key: string) => Promise<void>;
    now?: Date;
    batchSize?: number;
  }): Promise<CleanupSummary> {
    const nowIso = (options.now ?? new Date()).toISOString();
    const limit = Math.max(1, Math.min(500, options.batchSize ?? 100));
    const expiredRows = await this.repository.listExpiredResults(nowIso, limit);

    if (expiredRows.length === 0) {
      return { cleaned_count: 0, freed_bytes: 0 };
    }

    const cleanedIds: string[] = [];
    let freedBytes = 0;

    for (const row of expiredRows) {
      await options.deleteObjectByKey(row.storage_key);
      if (row.thumbnail_storage_key) {
        await options.deleteObjectByKey(row.thumbnail_storage_key);
      }
      cleanedIds.push(row.id);
      freedBytes += row.file_size_bytes + row.thumbnail_size_bytes;
    }

    await this.repository.markResultsExpired(cleanedIds);

    return {
      cleaned_count: cleanedIds.length,
      freed_bytes: freedBytes,
    };
  }
}

export function createQuotaService(
  client: SupabaseClient,
): QuotaAndRetentionService {
  return new QuotaAndRetentionService(new SupabaseQuotaRepository(client));
}

