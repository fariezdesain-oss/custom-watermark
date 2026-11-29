import { randomUUID } from "node:crypto";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { SupabaseClient } from "@supabase/supabase-js";
import { SIGNED_URL_TTL_SECONDS } from "@/shared/constants";
import { createSupabaseAdminClient, isSupabaseConfigured } from "../auth/supabase";
import { AppApiError } from "../http";

export type StorageFolder = "watermarks" | "results" | "thumbnails";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EXT_REGEX = /^[a-z0-9]{2,5}$/;
const MIN_SIGNED_URL_TTL_SECONDS = 300;
const MAX_SIGNED_URL_TTL_SECONDS = 900;

export interface ObjectMetadata {
  exists: boolean;
  contentLength?: number;
  contentType?: string;
}

export interface SignedUploadParams {
  key: string;
  contentType: string;
  contentLength?: number;
  ttlSeconds: number;
}

export interface SignedDownloadParams {
  key: string;
  ttlSeconds: number;
  downloadFilename?: string;
}

export interface ObjectStorageAdapter {
  createSignedUploadUrl(params: SignedUploadParams): Promise<string>;
  createSignedDownloadUrl(params: SignedDownloadParams): Promise<string>;
  headObject(key: string): Promise<ObjectMetadata | null>;
  deleteObject(key: string): Promise<void>;
}

/**
 * Normalizes and validates signed URL TTL so links always stay in 5-15 minute range.
 */
export function clampSignedUrlTtl(ttlSeconds = SIGNED_URL_TTL_SECONDS): number {
  if (!Number.isFinite(ttlSeconds)) {
    return SIGNED_URL_TTL_SECONDS;
  }
  return Math.min(
    MAX_SIGNED_URL_TTL_SECONDS,
    Math.max(MIN_SIGNED_URL_TTL_SECONDS, Math.floor(ttlSeconds)),
  );
}

function normalizeExtension(extension: string): string {
  const cleaned = extension.trim().replace(/^\./, "").toLowerCase();
  if (!EXT_REGEX.test(cleaned)) {
    throw new AppApiError(
      "INVALID_STORAGE_EXTENSION",
      "Ekstensi berkas storage tidak valid.",
      400,
    );
  }
  return cleaned;
}

function sanitizeDownloadFilename(filename: string): string {
  const stripped = filename
    .replace(/[\r\n"]/g, "")
    .replace(/[\\/]/g, "_")
    .trim();
  return stripped.length > 0 ? stripped.slice(0, 180) : "watermark-result";
}

/**
 * Generates an isolated object storage key strictly matching DB RLS & CHECK constraints:
 * `{folder}/{userId}/{uuid}.{ext}`
 */
export function buildUserStorageKey(params: {
  userId: string;
  folder: StorageFolder;
  extension: string;
  objectId?: string;
}): string {
  if (!UUID_REGEX.test(params.userId)) {
    throw new AppApiError(
      "INVALID_USER_ID",
      "ID pengguna untuk kunci storage tidak valid.",
      400,
    );
  }
  const objectId = params.objectId ?? randomUUID();
  if (!UUID_REGEX.test(objectId)) {
    throw new AppApiError(
      "INVALID_OBJECT_ID",
      "ID objek storage tidak valid.",
      400,
    );
  }
  const ext = normalizeExtension(params.extension);
  return `${params.folder}/${params.userId}/${objectId}.${ext}`;
}

/**
 * Strictly validates that a client-supplied storage key belongs to `userId` and `folder`,
 * rejecting path traversal, encoded dots, query strings, wrong folder, or foreign user IDs.
 */
export function assertUserOwnedStorageKey(
  userId: string,
  folder: StorageFolder,
  storageKey: string,
): string {
  const trimmed = storageKey.trim();
  if (
    !trimmed ||
    trimmed.includes("..") ||
    trimmed.includes("\\") ||
    trimmed.includes("?") ||
    trimmed.includes("#") ||
    /%2e/i.test(trimmed) ||
    /%2f/i.test(trimmed)
  ) {
    throw new AppApiError(
      "FORBIDDEN_STORAGE_KEY",
      "Kunci objek storage tidak valid atau dilarang.",
      403,
    );
  }

  const segments = trimmed.split("/");
  if (segments.length !== 3) {
    throw new AppApiError(
      "FORBIDDEN_STORAGE_KEY",
      "Struktur kunci objek storage tidak sesuai.",
      403,
    );
  }

  const keyFolder = segments[0];
  const keyUserId = segments[1];
  const filePart = segments[2];
  if (!filePart || keyFolder !== folder || keyUserId !== userId) {
    throw new AppApiError(
      "FORBIDDEN_STORAGE_KEY",
      "Anda tidak memiliki izin mengakses objek storage ini.",
      403,
    );
  }

  const dotIndex = filePart.lastIndexOf(".");
  if (dotIndex <= 0) {
    throw new AppApiError(
      "FORBIDDEN_STORAGE_KEY",
      "Nama objek storage tidak valid.",
      403,
    );
  }

  const uuidPart = filePart.slice(0, dotIndex);
  const extPart = filePart.slice(dotIndex + 1);
  if (!UUID_REGEX.test(uuidPart) || !EXT_REGEX.test(extPart)) {
    throw new AppApiError(
      "FORBIDDEN_STORAGE_KEY",
      "Identitas objek storage tidak valid.",
      403,
    );
  }

  return trimmed;
}

export interface S3AdapterConfig {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
}

/**
 * S3-compatible private bucket adapter (Cloudflare R2 / Backblaze B2).
 */
export class S3ObjectStorageAdapter implements ObjectStorageAdapter {
  private readonly client: S3Client;
  private readonly bucket: string;

  constructor(config: S3AdapterConfig) {
    this.bucket = config.bucket;
    this.client = new S3Client({
      endpoint: config.endpoint,
      region: config.region || "auto",
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
      forcePathStyle: true,
    });
  }

  async createSignedUploadUrl(params: SignedUploadParams): Promise<string> {
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: params.key,
      ContentType: params.contentType,
      ContentLength: params.contentLength,
    });
    return getSignedUrl(this.client, command, {
      expiresIn: clampSignedUrlTtl(params.ttlSeconds),
    });
  }

  async createSignedDownloadUrl(params: SignedDownloadParams): Promise<string> {
    const safeFilename = params.downloadFilename
      ? sanitizeDownloadFilename(params.downloadFilename)
      : undefined;

    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: params.key,
      ...(safeFilename
        ? {
            ResponseContentDisposition: `attachment; filename="${safeFilename}"`,
          }
        : {}),
    });

    return getSignedUrl(this.client, command, {
      expiresIn: clampSignedUrlTtl(params.ttlSeconds),
    });
  }

  async headObject(key: string): Promise<ObjectMetadata | null> {
    try {
      const result = await this.client.send(
        new HeadObjectCommand({
          Bucket: this.bucket,
          Key: key,
        }),
      );
      return {
        exists: true,
        contentLength:
          typeof result.ContentLength === "number"
            ? result.ContentLength
            : undefined,
        contentType: result.ContentType,
      };
    } catch (error) {
      const errObj = error as {
        name?: string;
        $metadata?: { httpStatusCode?: number };
      };
      if (
        errObj?.name === "NotFound" ||
        errObj?.$metadata?.httpStatusCode === 404
      ) {
        return null;
      }
      throw error;
    }
  }

  async deleteObject(key: string): Promise<void> {
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: key,
      }),
    );
  }
}

/**
 * Fallback private bucket adapter backed by Supabase Storage.
 */
export class SupabaseObjectStorageAdapter implements ObjectStorageAdapter {
  constructor(
    private readonly client: SupabaseClient,
    private readonly bucket: string,
  ) {}

  async createSignedUploadUrl(params: SignedUploadParams): Promise<string> {
    const { data, error } = await this.client.storage
      .from(this.bucket)
      .createSignedUploadUrl(params.key, { upsert: true });

    if (error || !data?.signedUrl) {
      throw new AppApiError(
        "STORAGE_SIGN_ERROR",
        error?.message ?? "Gagal membuat URL upload bertanda tangan.",
        502,
      );
    }
    return data.signedUrl;
  }

  async createSignedDownloadUrl(params: SignedDownloadParams): Promise<string> {
    const safeFilename = params.downloadFilename
      ? sanitizeDownloadFilename(params.downloadFilename)
      : undefined;

    const { data, error } = await this.client.storage
      .from(this.bucket)
      .createSignedUrl(params.key, clampSignedUrlTtl(params.ttlSeconds), {
        download: safeFilename ?? false,
      });

    if (error || !data?.signedUrl) {
      throw new AppApiError(
        "STORAGE_SIGN_ERROR",
        error?.message ?? "Gagal membuat URL unduhan bertanda tangan.",
        502,
      );
    }
    return data.signedUrl;
  }

  async headObject(key: string): Promise<ObjectMetadata | null> {
    const { data, error } = await this.client.storage
      .from(this.bucket)
      .info(key);

    if (error) {
      return null;
    }
    if (!data) {
      return null;
    }

    const size =
      typeof data.size === "number"
        ? data.size
        : typeof (data.metadata as { size?: unknown } | undefined)?.size ===
            "number"
          ? ((data.metadata as { size: number }).size as number)
          : undefined;
    const contentType =
      typeof data.contentType === "string" ? data.contentType : undefined;

    return {
      exists: true,
      contentLength: size,
      contentType,
    };
  }

  async deleteObject(key: string): Promise<void> {
    const { error } = await this.client.storage.from(this.bucket).remove([key]);
    if (error) {
      throw new AppApiError(
        "STORAGE_DELETE_ERROR",
        error.message || "Gagal menghapus objek dari storage.",
        502,
      );
    }
  }
}

export interface IssuedSignedUpload {
  storageKey: string;
  uploadUrl: string;
  expiresInSeconds: number;
}

export interface IssuedSignedDownload {
  url: string;
  expiresInSeconds: number;
}

/**
 * Deep module enforcing user-scoped storage keys and issuing short-lived private signed URLs.
 */
export class StorageBrokerService {
  constructor(private readonly adapter: ObjectStorageAdapter) {}

  async issueSignedUploadUrl(params: {
    userId: string;
    folder: StorageFolder;
    extension: string;
    contentType: string;
    contentLength?: number;
    objectId?: string;
    ttlSeconds?: number;
  }): Promise<IssuedSignedUpload> {
    const expiresInSeconds = clampSignedUrlTtl(params.ttlSeconds);
    const storageKey = buildUserStorageKey({
      userId: params.userId,
      folder: params.folder,
      extension: params.extension,
      objectId: params.objectId,
    });
    const uploadUrl = await this.adapter.createSignedUploadUrl({
      key: storageKey,
      contentType: params.contentType,
      contentLength: params.contentLength,
      ttlSeconds: expiresInSeconds,
    });

    return {
      storageKey,
      uploadUrl,
      expiresInSeconds,
    };
  }

  async issueSignedDownloadUrl(params: {
    userId: string;
    folder: StorageFolder;
    storageKey: string;
    downloadFilename?: string;
    ttlSeconds?: number;
  }): Promise<IssuedSignedDownload> {
    const verifiedKey = assertUserOwnedStorageKey(
      params.userId,
      params.folder,
      params.storageKey,
    );
    const expiresInSeconds = clampSignedUrlTtl(params.ttlSeconds);
    const url = await this.adapter.createSignedDownloadUrl({
      key: verifiedKey,
      ttlSeconds: expiresInSeconds,
      downloadFilename: params.downloadFilename,
    });

    return {
      url,
      expiresInSeconds,
    };
  }

  async headOwnedObject(
    userId: string,
    folder: StorageFolder,
    storageKey: string,
  ): Promise<ObjectMetadata | null> {
    const verifiedKey = assertUserOwnedStorageKey(userId, folder, storageKey);
    return this.adapter.headObject(verifiedKey);
  }

  async deleteOwnedObject(
    userId: string,
    folder: StorageFolder,
    storageKey: string,
  ): Promise<void> {
    const verifiedKey = assertUserOwnedStorageKey(userId, folder, storageKey);
    await this.adapter.deleteObject(verifiedKey);
  }

  /**
   * Privileged system-level object removal (used exclusively by cron retention cleanup).
   */
  async deleteSystemObject(storageKey: string): Promise<void> {
    await this.adapter.deleteObject(storageKey);
  }
}

export function isS3Configured(): boolean {
  return Boolean(
    process.env.S3_ENDPOINT?.trim() &&
      process.env.S3_BUCKET?.trim() &&
      process.env.S3_ACCESS_KEY_ID?.trim() &&
      process.env.S3_SECRET_ACCESS_KEY?.trim(),
  );
}

/**
 * Instantiates StorageBrokerService from environment (`s3` or fallback `supabase`).
 */
export function createStorageBrokerFromEnv(
  supabaseClientOverride?: SupabaseClient | null,
): StorageBrokerService {
  const driver = (process.env.STORAGE_DRIVER ?? "s3").trim().toLowerCase();

  if (driver === "s3" && isS3Configured()) {
    return new StorageBrokerService(
      new S3ObjectStorageAdapter({
        endpoint: process.env.S3_ENDPOINT!.trim(),
        region: process.env.S3_REGION?.trim() || "auto",
        bucket: process.env.S3_BUCKET!.trim(),
        accessKeyId: process.env.S3_ACCESS_KEY_ID!.trim(),
        secretAccessKey: process.env.S3_SECRET_ACCESS_KEY!.trim(),
      }),
    );
  }

  const bucket =
    process.env.SUPABASE_STORAGE_BUCKET?.trim() || "custom-watermark-private";
  const client =
    supabaseClientOverride ??
    (isSupabaseConfigured() ? createSupabaseAdminClient() : null);

  if (!client) {
    throw new AppApiError(
      "STORAGE_NOT_CONFIGURED",
      "Layanan penyimpanan privat belum dikonfigurasi pada server.",
      503,
    );
  }

  return new StorageBrokerService(
    new SupabaseObjectStorageAdapter(client, bucket),
  );
}
