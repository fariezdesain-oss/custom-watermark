import { randomUUID } from "node:crypto";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { SIGNED_URL_TTL_SECONDS } from "@/core/constants";
import { ApiHttpError } from "@/server/http/api-response";

export type StorageFolder = "watermarks" | "results" | "thumbnails";

const MIN_SIGNED_URL_TTL = 300;
const MAX_SIGNED_URL_TTL = 900;
const ALLOWED_KEY_EXTENSIONS = new Set(["png", "jpg", "jpeg", "webp", "mp4"]);

export interface ObjectMetadata {
  exists: boolean;
  contentLength?: number;
  contentType?: string;
}

/**
 * Abstract seam for private object storage backends (R2/B2 S3 or in-memory test adapter).
 */
export interface ObjectStorageAdapter {
  createSignedUploadUrl(params: {
    key: string;
    contentType: string;
    expiresInSeconds?: number;
  }): Promise<string>;
  createSignedDownloadUrl(params: {
    key: string;
    filename?: string;
    expiresInSeconds?: number;
  }): Promise<string>;
  headObject(key: string): Promise<ObjectMetadata>;
  deleteObject(key: string): Promise<void>;
}

function clampTtl(expiresInSeconds?: number): number {
  const raw = expiresInSeconds ?? SIGNED_URL_TTL_SECONDS;
  return Math.min(MAX_SIGNED_URL_TTL, Math.max(MIN_SIGNED_URL_TTL, raw));
}

function sanitizeAttachmentFilename(filename: string): string {
  return filename.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120) || "download";
}

/**
 * Maps MIME types to safe normalized file extensions.
 */
export function mimeTypeToExtension(
  mimeType: string,
): "png" | "jpg" | "webp" | "mp4" {
  switch (mimeType) {
    case "image/png":
      return "png";
    case "image/jpeg":
      return "jpg";
    case "image/webp":
      return "webp";
    case "video/mp4":
      return "mp4";
    default:
      throw new ApiHttpError(
        400,
        "UNSUPPORTED_MIME_TYPE",
        "Format MIME file tidak didukung.",
      );
  }
}

/**
 * Generates a strictly scoped user object key: `{folder}/{userId}/{uuid}.{ext}`.
 */
export function buildUserObjectKey(
  folder: StorageFolder,
  userId: string,
  ext: string,
  objectId: string = randomUUID(),
): string {
  if (!userId || userId.includes("/") || userId.includes("..")) {
    throw new ApiHttpError(400, "INVALID_USER_ID", "Identitas akun tidak valid.");
  }
  const normalizedExt = ext.toLowerCase().replace(/^\./, "");
  if (!ALLOWED_KEY_EXTENSIONS.has(normalizedExt)) {
    throw new ApiHttpError(
      400,
      "INVALID_EXTENSION",
      "Ekstensi file tidak diizinkan.",
    );
  }
  return `${folder}/${userId}/${objectId}.${normalizedExt}`;
}

/**
 * Enforces strict multi-tenant object key prefix isolation (`{folder}/{userId}/{uuid}.{ext}`).
 */
export function assertUserOwnedStorageKey(
  storageKey: string,
  expectedFolder: StorageFolder,
  authenticatedUserId: string,
): void {
  if (!authenticatedUserId || storageKey.includes("..")) {
    throw new ApiHttpError(
      403,
      "FORBIDDEN_STORAGE_KEY",
      "Akses ke berkas storage ditolak.",
    );
  }

  const segments = storageKey.split("/");
  if (segments.length !== 3) {
    throw new ApiHttpError(
      400,
      "INVALID_STORAGE_KEY",
      "Format kunci storage tidak valid.",
    );
  }

  const [folder, ownerId, filename] = segments;
  if (folder !== expectedFolder || ownerId !== authenticatedUserId) {
    throw new ApiHttpError(
      403,
      "FORBIDDEN_STORAGE_KEY",
      "Kunci berkas tidak sesuai kepemilikan akun terautentikasi.",
    );
  }

  const filenamePattern =
    expectedFolder === "results"
      ? /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(png|jpg|jpeg|webp|mp4)$/i
      : /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(png|jpg|jpeg|webp)$/i;
  if (!filename || !filenamePattern.test(filename)) {
    throw new ApiHttpError(
      400,
      "INVALID_STORAGE_KEY",
      "Nama file storage harus memakai pola UUID yang sah.",
    );
  }
}

export interface S3StorageConfig {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
}

/**
 * Production S3-compatible object storage adapter for Cloudflare R2 or Backblaze B2 private buckets.
 */
export class S3CompatibleStorageAdapter implements ObjectStorageAdapter {
  private readonly client: S3Client;
  private readonly bucket: string;

  constructor(config: S3StorageConfig) {
    this.bucket = config.bucket;
    this.client = new S3Client({
      region: config.region || "auto",
      endpoint: config.endpoint,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
      forcePathStyle: true,
      requestChecksumCalculation: "WHEN_REQUIRED",
    });
  }

  async createSignedUploadUrl(params: {
    key: string;
    contentType: string;
    expiresInSeconds?: number;
  }): Promise<string> {
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: params.key,
      ContentType: params.contentType,
    });
    return getSignedUrl(this.client, command, {
      expiresIn: clampTtl(params.expiresInSeconds),
    });
  }

  async createSignedDownloadUrl(params: {
    key: string;
    filename?: string;
    expiresInSeconds?: number;
  }): Promise<string> {
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: params.key,
      ...(params.filename
        ? {
            ResponseContentDisposition: `attachment; filename="${sanitizeAttachmentFilename(params.filename)}"`,
          }
        : {}),
    });
    return getSignedUrl(this.client, command, {
      expiresIn: clampTtl(params.expiresInSeconds),
    });
  }

  async headObject(key: string): Promise<ObjectMetadata> {
    try {
      const response = await this.client.send(
        new HeadObjectCommand({
          Bucket: this.bucket,
          Key: key,
        }),
      );
      return {
        exists: true,
        contentLength: response.ContentLength,
        contentType: response.ContentType,
      };
    } catch {
      return { exists: false };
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
 * Deterministic in-memory storage adapter used in automated Vitest suites.
 */
export class InMemoryStorageAdapter implements ObjectStorageAdapter {
  private readonly objects = new Map<
    string,
    { contentLength: number; contentType: string }
  >();

  seedObject(key: string, contentLength: number, contentType: string): void {
    this.objects.set(key, { contentLength, contentType });
  }

  hasObject(key: string): boolean {
    return this.objects.has(key);
  }

  async createSignedUploadUrl(params: {
    key: string;
    contentType: string;
    expiresInSeconds?: number;
  }): Promise<string> {
    const ttl = clampTtl(params.expiresInSeconds);
    return `https://storage.local/upload/${encodeURIComponent(params.key)}?ttl=${ttl}`;
  }

  async createSignedDownloadUrl(params: {
    key: string;
    filename?: string;
    expiresInSeconds?: number;
  }): Promise<string> {
    const ttl = clampTtl(params.expiresInSeconds);
    const cd = params.filename
      ? `&download=${encodeURIComponent(sanitizeAttachmentFilename(params.filename))}`
      : "";
    return `https://storage.local/download/${encodeURIComponent(params.key)}?ttl=${ttl}${cd}`;
  }

  async headObject(key: string): Promise<ObjectMetadata> {
    const entry = this.objects.get(key);
    if (!entry) return { exists: false };
    return {
      exists: true,
      contentLength: entry.contentLength,
      contentType: entry.contentType,
    };
  }

  async deleteObject(key: string): Promise<void> {
    this.objects.delete(key);
  }
}

/**
 * Security-enforcing broker issuing strictly scoped user storage keys and short-lived signed URLs.
 */
export class StorageBrokerService {
  constructor(private readonly adapter: ObjectStorageAdapter) {}

  async issueUploadUrl(params: {
    folder: StorageFolder;
    userId: string;
    mimeType: string;
    expiresInSeconds?: number;
  }): Promise<{
    storageKey: string;
    uploadUrl: string;
    expiresInSeconds: number;
  }> {
    const ext = mimeTypeToExtension(params.mimeType);
    const storageKey = buildUserObjectKey(params.folder, params.userId, ext);
    const expiresInSeconds = clampTtl(params.expiresInSeconds);
    const uploadUrl = await this.adapter.createSignedUploadUrl({
      key: storageKey,
      contentType: params.mimeType,
      expiresInSeconds,
    });
    return { storageKey, uploadUrl, expiresInSeconds };
  }

  async issueDownloadUrl(params: {
    folder: StorageFolder;
    userId: string;
    storageKey: string;
    filename?: string;
    expiresInSeconds?: number;
  }): Promise<{ downloadUrl: string; expiresInSeconds: number }> {
    assertUserOwnedStorageKey(params.storageKey, params.folder, params.userId);
    const expiresInSeconds = clampTtl(params.expiresInSeconds);
    const downloadUrl = await this.adapter.createSignedDownloadUrl({
      key: params.storageKey,
      filename: params.filename,
      expiresInSeconds,
    });
    return { downloadUrl, expiresInSeconds };
  }

  async verifyUserObjectExists(params: {
    folder: StorageFolder;
    userId: string;
    storageKey: string;
  }): Promise<ObjectMetadata> {
    assertUserOwnedStorageKey(params.storageKey, params.folder, params.userId);
    const metadata = await this.adapter.headObject(params.storageKey);
    if (!metadata.exists) {
      throw new ApiHttpError(
        404,
        "OBJECT_NOT_FOUND",
        "File hasil unggahan tidak ditemukan di storage privat.",
      );
    }
    return metadata;
  }

  async deleteUserObject(params: {
    folder: StorageFolder;
    userId: string;
    storageKey: string;
  }): Promise<void> {
    assertUserOwnedStorageKey(params.storageKey, params.folder, params.userId);
    await this.adapter.deleteObject(params.storageKey);
  }
}

let cachedBroker: StorageBrokerService | null = null;

/**
 * Returns a memoized S3-compatible StorageBrokerService built from environment configuration,
 * or null when S3 credentials are not configured yet.
 */
export function getOptionalStorageBroker(): StorageBrokerService | null {
  if (
    !process.env.S3_ENDPOINT ||
    !process.env.S3_BUCKET ||
    !process.env.S3_ACCESS_KEY_ID ||
    !process.env.S3_SECRET_ACCESS_KEY
  ) {
    return null;
  }
  return getStorageBroker();
}

/**
 * Ensures an active StorageBrokerService exists before presigning or downloading private files.
 */
export function requireStorageBroker(
  broker: StorageBrokerService | null | undefined,
): StorageBrokerService {
  if (!broker) {
    throw new ApiHttpError(
      503,
      "STORAGE_NOT_CONFIGURED",
      "Penyimpanan objek privat (S3/R2) belum dikonfigurasi di environment server.",
    );
  }
  return broker;
}

/**
 * Returns a memoized S3-compatible StorageBrokerService built from environment configuration.
 */
export function getStorageBroker(): StorageBrokerService {
  if (cachedBroker) return cachedBroker;

  const endpoint = process.env.S3_ENDPOINT;
  const bucket = process.env.S3_BUCKET;
  const accessKeyId = process.env.S3_ACCESS_KEY_ID;
  const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY;
  const region = process.env.S3_REGION ?? "auto";

  if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) {
    throw new Error(
      "Konfigurasi object storage R2/B2 (S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY) belum diatur.",
    );
  }

  cachedBroker = new StorageBrokerService(
    new S3CompatibleStorageAdapter({
      endpoint,
      region,
      bucket,
      accessKeyId,
      secretAccessKey,
    }),
  );
  return cachedBroker;
}
