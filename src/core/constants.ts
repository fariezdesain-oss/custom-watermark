export const MAX_IMAGE_UPLOAD_BYTES = 100 * 1024 * 1024;
export const MAX_PRESET_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_PRESET_COUNT = 20;
export const MAX_RESULT_SAVE_BYTES = 100 * 1024 * 1024;
export const USER_STORAGE_QUOTA_BYTES = 262_144_000;
export const RESULT_RETENTION_DAYS = 30;
export const SIGNED_URL_TTL_SECONDS = 600;

export const ALLOWED_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export const ALLOWED_VIDEO_MIME_TYPES = [
  "video/mp4",
  "video/webm",
  "video/quicktime",
] as const;
