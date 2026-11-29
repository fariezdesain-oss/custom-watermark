/**
 * Domain constants and MVP limits shared across Data Plane and Control Plane.
 */
export const MAX_IMAGE_SOURCE_BYTES = 100 * 1024 * 1024; // 100 MB
export const MAX_WATERMARK_PRESET_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_PRESETS_PER_USER = 20;
export const DEFAULT_USER_STORAGE_QUOTA_BYTES = 250 * 1024 * 1024; // 250 MB (262,144,000 bytes in DB default)
export const DB_STORAGE_QUOTA_BYTES = 262_144_000;
export const MAX_SAVED_RESULT_BYTES = 100 * 1024 * 1024; // 100 MB (R2/B2)
export const RESULT_RETENTION_DAYS = 30;
export const SIGNED_URL_TTL_SECONDS = 600; // 10 menit

export const VIDEO_WARNING_BYTES = 100 * 1024 * 1024; // 100 MB
export const VIDEO_WARNING_DURATION_SECONDS = 180; // 3 menit
export const VIDEO_WARNING_MAX_DIMENSION = 1920; // > 1080p

