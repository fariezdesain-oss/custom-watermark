export const GOOGLE_OAUTH_UNCONFIGURED_NOTICE =
  "Login Google belum aktif (isi GOOGLE_CLIENT_ID dan GOOGLE_CLIENT_SECRET di .env.local). Gunakan Email & Kata Sandi di bawah.";

/**
 * Translates raw Better Auth social OAuth error responses into user-facing Indonesian copy.
 */
export function formatSocialAuthError(
  rawMessage: string | null | undefined,
  fallback: string,
): string {
  if (!rawMessage) {
    return fallback;
  }
  if (/provider not found/i.test(rawMessage)) {
    return GOOGLE_OAUTH_UNCONFIGURED_NOTICE;
  }
  return rawMessage;
}
