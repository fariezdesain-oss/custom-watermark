import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  PresignResultRequest,
  QuotaUsage,
  ResultHistoryItem,
  ResultListQuery,
  ResultMediaType,
  ResultMimeType,
  ResultOutputFormat,
  ResultRow,
  WatermarkConfig,
} from "@/core/domain";
import {
  DEFAULT_WATERMARK_CONFIG,
  WatermarkConfigSchema,
} from "@/core/domain";
import { RESULT_RETENTION_DAYS, SIGNED_URL_TTL_SECONDS } from "@/shared/constants";
import { createSupabaseAdminClient, createSupabaseServerClient } from "../auth/supabase";
import { AppApiError } from "../http";
import { createQuotaService, type QuotaAndRetentionService } from "../quota";
import { createStorageBrokerFromEnv, type StorageBrokerService } from "../storage";

export interface CreatePendingResultInput {
  id: string;
  user_id: string;
  watermark_id: string | null;
  media_type: ResultMediaType;
  original_filename: string;
  output_format: ResultOutputFormat;
  mime_type: ResultMimeType;
  storage_key: string;
  thumbnail_storage_key: string | null;
  file_size_bytes: number;
  thumbnail_size_bytes: number;
  width: number | null;
  height: number | null;
  duration_seconds: number | null;
  config_snapshot: WatermarkConfig;
}

export interface MarkResultReadyPatch {
  file_size_bytes: number;
  thumbnail_storage_key: string | null;
  thumbnail_size_bytes: number;
  expires_at: string;
}

export interface ResultRepository {
  listReadyByUser(userId: string, query: ResultListQuery): Promise<ResultRow[]>;
  findByIdForUser(userId: string, resultId: string): Promise<ResultRow | null>;
  createPendingResult(input: CreatePendingResultInput): Promise<ResultRow>;
  markReady(
    userId: string,
    resultId: string,
    patch: MarkResultReadyPatch,
  ): Promise<ResultRow | null>;
  deleteResult(userId: string, resultId: string): Promise<ResultRow | null>;
}

const MS_PER_DAY = 86_400_000;

function computeDaysRemaining(expiresAtIso: string, now: Date): number {
  const expiresMs = Date.parse(expiresAtIso);
  if (!Number.isFinite(expiresMs)) return 0;
  return Math.max(0, Math.ceil((expiresMs - now.getTime()) / MS_PER_DAY));
}

function mapResultRow(raw: Record<string, unknown>): ResultRow {
  const parsedConfig = WatermarkConfigSchema.safeParse(raw.config_snapshot);
  return {
    id: String(raw.id),
    user_id: String(raw.user_id),
    watermark_id: raw.watermark_id ? String(raw.watermark_id) : null,
    media_type: raw.media_type as ResultMediaType,
    original_filename: String(raw.original_filename),
    output_format: raw.output_format as ResultOutputFormat,
    mime_type: raw.mime_type as ResultMimeType,
    storage_key: String(raw.storage_key),
    thumbnail_storage_key: raw.thumbnail_storage_key
      ? String(raw.thumbnail_storage_key)
      : null,
    file_size_bytes: Number(raw.file_size_bytes),
    thumbnail_size_bytes: Number(raw.thumbnail_size_bytes ?? 0),
    width: raw.width === null || raw.width === undefined ? null : Number(raw.width),
    height:
      raw.height === null || raw.height === undefined ? null : Number(raw.height),
    duration_seconds:
      raw.duration_seconds === null || raw.duration_seconds === undefined
        ? null
        : Number(raw.duration_seconds),
    config_snapshot: parsedConfig.success
      ? parsedConfig.data
      : DEFAULT_WATERMARK_CONFIG,
    status: raw.status as ResultRow["status"],
    created_at: String(raw.created_at),
    expires_at: String(raw.expires_at),
  };
}

function buildWatermarkedFilename(
  originalFilename: string,
  format: ResultOutputFormat,
): string {
  const base =
    originalFilename
      .replace(/\.[^.]+$/, "")
      .replace(/[\\/:*?"<>|\r\n]+/g, "_")
      .trim() || "hasil";
  return `${base.slice(0, 120)}-watermark.${format}`;
}

/**
 * Supabase Postgres repository for saved watermarked results strictly isolated by `user_id`.
 */
export class SupabaseResultRepository implements ResultRepository {
  constructor(private readonly client: SupabaseClient) {}

  async listReadyByUser(
    userId: string,
    query: ResultListQuery,
  ): Promise<ResultRow[]> {
    let builder = this.client
      .from("results")
      .select("*")
      .eq("user_id", userId)
      .eq("status", "ready")
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false })
      .range(query.offset, query.offset + query.limit - 1);

    if (query.media_type) {
      builder = builder.eq("media_type", query.media_type);
    }
    if (query.q && query.q.trim().length > 0) {
      builder = builder.ilike("original_filename", `%${query.q.trim()}%`);
    }

    const { data, error } = await builder;
    if (error) {
      throw new AppApiError(
        "RESULTS_QUERY_FAILED",
        error.message || "Gagal memuat riwayat hasil tersimpan.",
        500,
      );
    }

    return (data ?? []).map((row) =>
      mapResultRow(row as Record<string, unknown>),
    );
  }

  async findByIdForUser(
    userId: string,
    resultId: string,
  ): Promise<ResultRow | null> {
    const { data, error } = await this.client
      .from("results")
      .select("*")
      .eq("id", resultId)
      .eq("user_id", userId)
      .maybeSingle();

    if (error) {
      throw new AppApiError(
        "RESULT_QUERY_FAILED",
        error.message || "Gagal memeriksa data riwayat hasil.",
        500,
      );
    }

    return data ? mapResultRow(data as Record<string, unknown>) : null;
  }

  async createPendingResult(
    input: CreatePendingResultInput,
  ): Promise<ResultRow> {
    const { data, error } = await this.client
      .from("results")
      .insert({
        ...input,
        status: "pending_upload",
      })
      .select("*")
      .single();

    if (error || !data) {
      throw new AppApiError(
        "RESULT_INSERT_FAILED",
        error?.message || "Gagal membuat entri unggahan riwayat hasil.",
        500,
      );
    }

    return mapResultRow(data as Record<string, unknown>);
  }

  async markReady(
    userId: string,
    resultId: string,
    patch: MarkResultReadyPatch,
  ): Promise<ResultRow | null> {
    const { data, error } = await this.client
      .from("results")
      .update({
        status: "ready",
        file_size_bytes: patch.file_size_bytes,
        thumbnail_storage_key: patch.thumbnail_storage_key,
        thumbnail_size_bytes: patch.thumbnail_size_bytes,
        expires_at: patch.expires_at,
      })
      .eq("id", resultId)
      .eq("user_id", userId)
      .select("*")
      .maybeSingle();

    if (error) {
      throw new AppApiError(
        "RESULT_CONFIRM_FAILED",
        error.message || "Gagal mengonfirmasi penyimpanan hasil watermark.",
        500,
      );
    }

    return data ? mapResultRow(data as Record<string, unknown>) : null;
  }

  async deleteResult(
    userId: string,
    resultId: string,
  ): Promise<ResultRow | null> {
    const { data, error } = await this.client
      .from("results")
      .delete()
      .eq("id", resultId)
      .eq("user_id", userId)
      .select("*")
      .maybeSingle();

    if (error) {
      throw new AppApiError(
        "RESULT_DELETE_FAILED",
        error.message || "Gagal menghapus riwayat hasil.",
        500,
      );
    }

    return data ? mapResultRow(data as Record<string, unknown>) : null;
  }
}

export interface ListResultsResponse {
  items: ResultHistoryItem[];
  usage: QuotaUsage;
}

export interface PresignResultResponse {
  result_id: string;
  storage_key: string;
  upload_url: string;
  thumbnail_storage_key: string | null;
  thumbnail_upload_url: string | null;
  expires_in_seconds: number;
}

/**
 * Coordinates 250 MB storage quota, 30-day retention dates, signed download URLs,
 * and private object storage cleanup for exported images/videos.
 */
export class ResultHistoryService {
  constructor(
    private readonly repo: ResultRepository,
    private readonly storage: StorageBrokerService,
    private readonly quota: QuotaAndRetentionService,
  ) {}

  private async toHistoryItem(
    userId: string,
    row: ResultRow,
    now: Date,
  ): Promise<ResultHistoryItem> {
    let thumbnailUrl: string | null = null;
    if (row.thumbnail_storage_key) {
      const signedThumb = await this.storage.issueSignedDownloadUrl({
        userId,
        folder: "thumbnails",
        storageKey: row.thumbnail_storage_key,
        ttlSeconds: SIGNED_URL_TTL_SECONDS,
      });
      thumbnailUrl = signedThumb.url;
    }

    return {
      id: row.id,
      media_type: row.media_type,
      original_filename: row.original_filename,
      output_format: row.output_format,
      file_size_bytes: row.file_size_bytes,
      width: row.width,
      height: row.height,
      duration_seconds: row.duration_seconds,
      config_snapshot: row.config_snapshot,
      thumbnail_url: thumbnailUrl,
      created_at: row.created_at,
      expires_at: row.expires_at,
      days_remaining: computeDaysRemaining(row.expires_at, now),
    };
  }

  async listResults(
    userId: string,
    query: ResultListQuery,
    now = new Date(),
  ): Promise<ListResultsResponse> {
    const [rows, usage] = await Promise.all([
      this.repo.listReadyByUser(userId, query),
      this.quota.getUsage(userId),
    ]);

    const items = await Promise.all(
      rows.map((row) => this.toHistoryItem(userId, row, now)),
    );

    return { items, usage };
  }

  async presignResultUpload(
    userId: string,
    input: PresignResultRequest,
  ): Promise<PresignResultResponse> {
    await this.quota.assertCanSaveResult(
      userId,
      input.file_size_bytes,
      input.thumbnail_size_bytes,
    );

    const resultId = randomUUID();
    const mainUpload = await this.storage.issueSignedUploadUrl({
      userId,
      folder: "results",
      extension: input.output_format,
      contentType: input.mime_type,
      contentLength: input.file_size_bytes,
      objectId: resultId,
      ttlSeconds: SIGNED_URL_TTL_SECONDS,
    });

    const thumbUpload =
      input.thumbnail_size_bytes > 0
        ? await this.storage.issueSignedUploadUrl({
            userId,
            folder: "thumbnails",
            extension: "webp",
            contentType: "image/webp",
            contentLength: input.thumbnail_size_bytes,
            objectId: resultId,
            ttlSeconds: SIGNED_URL_TTL_SECONDS,
          })
        : null;

    await this.repo.createPendingResult({
      id: resultId,
      user_id: userId,
      watermark_id: input.watermark_id ?? null,
      media_type: input.media_type,
      original_filename: input.original_filename,
      output_format: input.output_format,
      mime_type: input.mime_type,
      storage_key: mainUpload.storageKey,
      thumbnail_storage_key: thumbUpload?.storageKey ?? null,
      file_size_bytes: input.file_size_bytes,
      thumbnail_size_bytes: thumbUpload ? input.thumbnail_size_bytes : 0,
      width: input.width ?? null,
      height: input.height ?? null,
      duration_seconds: input.duration_seconds ?? null,
      config_snapshot: input.config_snapshot,
    });

    return {
      result_id: resultId,
      storage_key: mainUpload.storageKey,
      upload_url: mainUpload.uploadUrl,
      thumbnail_storage_key: thumbUpload?.storageKey ?? null,
      thumbnail_upload_url: thumbUpload?.uploadUrl ?? null,
      expires_in_seconds: mainUpload.expiresInSeconds,
    };
  }

  async confirmResultUpload(
    userId: string,
    resultId: string,
    now = new Date(),
  ): Promise<{ item: ResultHistoryItem; usage: QuotaUsage }> {
    const existing = await this.repo.findByIdForUser(userId, resultId);
    if (!existing) {
      throw new AppApiError(
        "RESULT_NOT_FOUND",
        "Entri hasil watermark tidak ditemukan.",
        404,
      );
    }

    const headMain = await this.storage.headOwnedObject(
      userId,
      "results",
      existing.storage_key,
    );
    if (!headMain || !headMain.exists) {
      throw new AppApiError(
        "UPLOAD_NOT_FOUND",
        "Berkas hasil watermark belum ditemukan di storage privat.",
        400,
      );
    }

    const verifiedMainBytes =
      typeof headMain.contentLength === "number" && headMain.contentLength > 0
        ? headMain.contentLength
        : existing.file_size_bytes;

    let verifiedThumbKey = existing.thumbnail_storage_key;
    let verifiedThumbBytes = existing.thumbnail_size_bytes;

    if (verifiedThumbKey) {
      const headThumb = await this.storage.headOwnedObject(
        userId,
        "thumbnails",
        verifiedThumbKey,
      );
      if (!headThumb || !headThumb.exists) {
        verifiedThumbKey = null;
        verifiedThumbBytes = 0;
      } else if (
        typeof headThumb.contentLength === "number" &&
        headThumb.contentLength > 0
      ) {
        verifiedThumbBytes = headThumb.contentLength;
      }
    }

    const createdMs = Date.parse(existing.created_at);
    const baseMs = Number.isFinite(createdMs) ? createdMs : now.getTime();
    const expiresAt = new Date(
      baseMs + RESULT_RETENTION_DAYS * MS_PER_DAY,
    ).toISOString();

    const updated = await this.repo.markReady(userId, resultId, {
      file_size_bytes: verifiedMainBytes,
      thumbnail_storage_key: verifiedThumbKey,
      thumbnail_size_bytes: verifiedThumbBytes,
      expires_at: expiresAt,
    });

    if (!updated) {
      throw new AppApiError(
        "RESULT_NOT_FOUND",
        "Gagal mengonfirmasi entri hasil watermark.",
        404,
      );
    }

    const [item, usage] = await Promise.all([
      this.toHistoryItem(userId, updated, now),
      this.quota.getUsage(userId),
    ]);

    return { item, usage };
  }

  async issueDownloadUrl(
    userId: string,
    resultId: string,
  ): Promise<{
    download_url: string;
    filename: string;
    expires_in_seconds: number;
  }> {
    const row = await this.repo.findByIdForUser(userId, resultId);
    if (!row || row.status !== "ready") {
      throw new AppApiError(
        "RESULT_NOT_FOUND",
        "Hasil watermark tidak ditemukan atau sudah kedaluwarsa.",
        404,
      );
    }

    const filename = buildWatermarkedFilename(
      row.original_filename,
      row.output_format,
    );
    const signed = await this.storage.issueSignedDownloadUrl({
      userId,
      folder: "results",
      storageKey: row.storage_key,
      downloadFilename: filename,
      ttlSeconds: SIGNED_URL_TTL_SECONDS,
    });

    return {
      download_url: signed.url,
      filename,
      expires_in_seconds: signed.expiresInSeconds,
    };
  }

  async deleteResult(
    userId: string,
    resultId: string,
  ): Promise<{ deleted_id: string; usage: QuotaUsage }> {
    const removed = await this.repo.deleteResult(userId, resultId);
    if (!removed) {
      throw new AppApiError(
        "RESULT_NOT_FOUND",
        "Hasil watermark tidak ditemukan.",
        404,
      );
    }

    await this.storage.deleteOwnedObject(
      userId,
      "results",
      removed.storage_key,
    );
    if (removed.thumbnail_storage_key) {
      await this.storage.deleteOwnedObject(
        userId,
        "thumbnails",
        removed.thumbnail_storage_key,
      );
    }

    const usage = await this.quota.getUsage(userId);
    return {
      deleted_id: removed.id,
      usage,
    };
  }
}

export async function createResultHistoryService(): Promise<ResultHistoryService> {
  const dbClient =
    createSupabaseAdminClient() ?? (await createSupabaseServerClient());
  if (!dbClient) {
    throw new AppApiError(
      "SERVICE_UNAVAILABLE",
      "Layanan Supabase belum dikonfigurasi pada server.",
      503,
    );
  }

  const storage = createStorageBrokerFromEnv(dbClient);
  const quota = createQuotaService(dbClient);
  return new ResultHistoryService(
    new SupabaseResultRepository(dbClient),
    storage,
    quota,
  );
}

