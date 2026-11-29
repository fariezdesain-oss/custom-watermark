import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  ConfirmWatermarkRequest,
  PresignWatermarkRequest,
  QuotaUsage,
  UpdateWatermarkRequest,
  WatermarkMimeType,
  WatermarkPresetItem,
  WatermarkPresetRow,
} from "@/core/domain";
import { SIGNED_URL_TTL_SECONDS } from "@/shared/constants";
import { createSupabaseAdminClient, createSupabaseServerClient } from "../auth/supabase";
import { AppApiError } from "../http";
import { createQuotaService, type QuotaAndRetentionService } from "../quota";
import {
  assertUserOwnedStorageKey,
  createStorageBrokerFromEnv,
  type StorageBrokerService,
} from "../storage";

export interface CreateWatermarkPresetInput {
  user_id: string;
  name: string;
  storage_key: string;
  mime_type: WatermarkMimeType;
  file_size_bytes: number;
  width: number;
  height: number;
  is_default: boolean;
}

export interface WatermarkRepository {
  listByUser(userId: string): Promise<WatermarkPresetRow[]>;
  findByIdForUser(userId: string, id: string): Promise<WatermarkPresetRow | null>;
  insertPreset(input: CreateWatermarkPresetInput): Promise<WatermarkPresetRow>;
  updatePreset(
    userId: string,
    id: string,
    patch: UpdateWatermarkRequest,
  ): Promise<WatermarkPresetRow | null>;
  deletePreset(userId: string, id: string): Promise<WatermarkPresetRow | null>;
}

const MIME_TO_EXT: Record<WatermarkMimeType, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

function mapRow(raw: Record<string, unknown>): WatermarkPresetRow {
  return {
    id: String(raw.id),
    user_id: String(raw.user_id),
    name: String(raw.name),
    storage_key: String(raw.storage_key),
    mime_type: raw.mime_type as WatermarkMimeType,
    file_size_bytes: Number(raw.file_size_bytes),
    width: Number(raw.width),
    height: Number(raw.height),
    is_default: Boolean(raw.is_default),
    created_at: String(raw.created_at),
    updated_at: String(raw.updated_at),
  };
}

/**
 * Supabase Postgres repository scoped strictly by `user_id` with atomic `is_default` toggling.
 */
export class SupabaseWatermarkRepository implements WatermarkRepository {
  constructor(private readonly client: SupabaseClient) {}

  async listByUser(userId: string): Promise<WatermarkPresetRow[]> {
    const { data, error } = await this.client
      .from("watermarks")
      .select("*")
      .eq("user_id", userId)
      .order("is_default", { ascending: false })
      .order("created_at", { ascending: false });

    if (error) {
      throw new AppApiError(
        "WATERMARKS_QUERY_FAILED",
        error.message || "Gagal memuat daftar preset watermark.",
        500,
      );
    }

    return (data ?? []).map((row) => mapRow(row as Record<string, unknown>));
  }

  async findByIdForUser(
    userId: string,
    id: string,
  ): Promise<WatermarkPresetRow | null> {
    const { data, error } = await this.client
      .from("watermarks")
      .select("*")
      .eq("id", id)
      .eq("user_id", userId)
      .maybeSingle();

    if (error) {
      throw new AppApiError(
        "WATERMARKS_QUERY_FAILED",
        error.message || "Gagal memeriksa preset watermark.",
        500,
      );
    }

    return data ? mapRow(data as Record<string, unknown>) : null;
  }

  async insertPreset(
    input: CreateWatermarkPresetInput,
  ): Promise<WatermarkPresetRow> {
    if (input.is_default) {
      await this.client
        .from("watermarks")
        .update({ is_default: false })
        .eq("user_id", input.user_id)
        .eq("is_default", true);
    }

    const { data, error } = await this.client
      .from("watermarks")
      .insert(input)
      .select("*")
      .single();

    if (error || !data) {
      throw new AppApiError(
        "WATERMARK_INSERT_FAILED",
        error?.message || "Gagal menyimpan metadata preset watermark.",
        500,
      );
    }

    const created = mapRow(data as Record<string, unknown>);
    if (created.is_default) {
      await this.client
        .from("user_settings")
        .update({ default_watermark_id: created.id })
        .eq("user_id", input.user_id);
    }

    return created;
  }

  async updatePreset(
    userId: string,
    id: string,
    patch: UpdateWatermarkRequest,
  ): Promise<WatermarkPresetRow | null> {
    const existing = await this.findByIdForUser(userId, id);
    if (!existing) return null;

    if (patch.is_default === true) {
      await this.client
        .from("watermarks")
        .update({ is_default: false })
        .eq("user_id", userId)
        .eq("is_default", true)
        .neq("id", id);
    }

    const updateFields: Partial<{ name: string; is_default: boolean }> = {};
    if (patch.name !== undefined) updateFields.name = patch.name;
    if (patch.is_default !== undefined) {
      updateFields.is_default = patch.is_default;
    }

    const { data, error } = await this.client
      .from("watermarks")
      .update(updateFields)
      .eq("id", id)
      .eq("user_id", userId)
      .select("*")
      .maybeSingle();

    if (error) {
      throw new AppApiError(
        "WATERMARK_UPDATE_FAILED",
        error.message || "Gagal memperbarui preset watermark.",
        500,
      );
    }

    if (!data) return null;
    const updated = mapRow(data as Record<string, unknown>);

    if (patch.is_default === true) {
      await this.client
        .from("user_settings")
        .update({ default_watermark_id: updated.id })
        .eq("user_id", userId);
    } else if (patch.is_default === false && existing.is_default) {
      await this.client
        .from("user_settings")
        .update({ default_watermark_id: null })
        .eq("user_id", userId)
        .eq("default_watermark_id", id);
    }

    return updated;
  }

  async deletePreset(
    userId: string,
    id: string,
  ): Promise<WatermarkPresetRow | null> {
    const { data, error } = await this.client
      .from("watermarks")
      .delete()
      .eq("id", id)
      .eq("user_id", userId)
      .select("*")
      .maybeSingle();

    if (error) {
      throw new AppApiError(
        "WATERMARK_DELETE_FAILED",
        error.message || "Gagal menghapus preset watermark.",
        500,
      );
    }

    return data ? mapRow(data as Record<string, unknown>) : null;
  }
}

export interface ListWatermarksResponse {
  items: WatermarkPresetItem[];
  usage: QuotaUsage;
}

export interface PresignWatermarkResponse {
  upload_token: string;
  storage_key: string;
  upload_url: string;
  expires_in_seconds: number;
}

/**
 * Coordinates preset quota validation, private signed URLs, and Postgres metadata CRUD.
 */
export class WatermarkPresetService {
  constructor(
    private readonly repo: WatermarkRepository,
    private readonly storage: StorageBrokerService,
    private readonly quota: QuotaAndRetentionService,
  ) {}

  private async toPresetItem(
    userId: string,
    row: WatermarkPresetRow,
  ): Promise<WatermarkPresetItem> {
    const signed = await this.storage.issueSignedDownloadUrl({
      userId,
      folder: "watermarks",
      storageKey: row.storage_key,
      ttlSeconds: SIGNED_URL_TTL_SECONDS,
    });

    return {
      id: row.id,
      name: row.name,
      mime_type: row.mime_type,
      file_size_bytes: row.file_size_bytes,
      width: row.width,
      height: row.height,
      is_default: row.is_default,
      preview_url: signed.url,
      created_at: row.created_at,
    };
  }

  async listPresets(userId: string): Promise<ListWatermarksResponse> {
    const [rows, usage] = await Promise.all([
      this.repo.listByUser(userId),
      this.quota.getUsage(userId),
    ]);

    const items = await Promise.all(
      rows.map((row) => this.toPresetItem(userId, row)),
    );

    return { items, usage };
  }

  async presignPresetUpload(
    userId: string,
    input: PresignWatermarkRequest,
  ): Promise<PresignWatermarkResponse> {
    await this.quota.assertCanUploadPreset(userId, input.file_size_bytes);
    const ext = MIME_TO_EXT[input.mime_type];

    const signed = await this.storage.issueSignedUploadUrl({
      userId,
      folder: "watermarks",
      extension: ext,
      contentType: input.mime_type,
      contentLength: input.file_size_bytes,
      ttlSeconds: SIGNED_URL_TTL_SECONDS,
    });

    return {
      upload_token: randomUUID(),
      storage_key: signed.storageKey,
      upload_url: signed.uploadUrl,
      expires_in_seconds: signed.expiresInSeconds,
    };
  }

  async confirmPresetUpload(
    userId: string,
    input: ConfirmWatermarkRequest,
  ): Promise<{ item: WatermarkPresetItem }> {
    const verifiedKey = assertUserOwnedStorageKey(
      userId,
      "watermarks",
      input.storage_key,
    );

    const head = await this.storage.headOwnedObject(
      userId,
      "watermarks",
      verifiedKey,
    );
    if (!head || !head.exists) {
      throw new AppApiError(
        "UPLOAD_NOT_FOUND",
        "Berkas watermark belum selesai diunggah ke storage privat.",
        400,
      );
    }

    const effectiveBytes =
      typeof head.contentLength === "number" && head.contentLength > 0
        ? head.contentLength
        : input.file_size_bytes;

    await this.quota.assertCanUploadPreset(userId, effectiveBytes);

    const created = await this.repo.insertPreset({
      user_id: userId,
      name: input.name,
      storage_key: verifiedKey,
      mime_type: input.mime_type,
      file_size_bytes: effectiveBytes,
      width: input.width,
      height: input.height,
      is_default: Boolean(input.set_as_default),
    });

    return {
      item: await this.toPresetItem(userId, created),
    };
  }

  async updatePreset(
    userId: string,
    presetId: string,
    patch: UpdateWatermarkRequest,
  ): Promise<{ item: WatermarkPresetItem }> {
    const updated = await this.repo.updatePreset(userId, presetId, patch);
    if (!updated) {
      throw new AppApiError(
        "PRESET_NOT_FOUND",
        "Preset watermark tidak ditemukan.",
        404,
      );
    }

    return {
      item: await this.toPresetItem(userId, updated),
    };
  }

  async deletePreset(
    userId: string,
    presetId: string,
  ): Promise<{ deleted_id: string; usage: QuotaUsage }> {
    const removed = await this.repo.deletePreset(userId, presetId);
    if (!removed) {
      throw new AppApiError(
        "PRESET_NOT_FOUND",
        "Preset watermark tidak ditemukan.",
        404,
      );
    }

    await this.storage.deleteOwnedObject(
      userId,
      "watermarks",
      removed.storage_key,
    );
    const usage = await this.quota.getUsage(userId);

    return {
      deleted_id: removed.id,
      usage,
    };
  }
}

export async function createWatermarkPresetService(): Promise<WatermarkPresetService> {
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
  return new WatermarkPresetService(
    new SupabaseWatermarkRepository(dbClient),
    storage,
    quota,
  );
}

