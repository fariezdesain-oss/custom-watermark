import { NextResponse } from "next/server";
import { ZodError } from "zod";

/**
 * Typed HTTP error mapped directly to the uniform JSON API error envelope.
 */
export class ApiHttpError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiHttpError";
    this.status = status;
    this.code = code;
  }
}

export interface ApiErrorEnvelope {
  error: {
    code: string;
    message: string;
  };
}

/**
 * Extracts all Set-Cookie values from a Fetch Response safely across runtimes.
 */
export function extractSetCookies(source: Response): string[] {
  const headers = source.headers as Headers & {
    getSetCookie?: () => string[];
  };
  if (typeof headers.getSetCookie === "function") {
    return headers.getSetCookie();
  }
  const single = source.headers.get("set-cookie");
  return single ? [single] : [];
}

/**
 * Appends Set-Cookie headers from an upstream/Better Auth response onto a NextResponse.
 */
export function applySetCookies(
  target: NextResponse,
  setCookies: readonly string[],
): NextResponse {
  for (const cookie of setCookies) {
    if (cookie) {
      target.headers.append("set-cookie", cookie);
    }
  }
  return target;
}

/**
 * Builds a uniform JSON success response.
 */
export function apiOk<T>(
  data: T,
  status = 200,
  setCookies: readonly string[] = [],
): NextResponse<T> {
  const response = NextResponse.json(data, { status });
  return applySetCookies(response, setCookies) as NextResponse<T>;
}

/**
 * Builds a uniform JSON error response matching PRD contract.
 */
export function apiError(
  status: number,
  code: string,
  message: string,
  setCookies: readonly string[] = [],
): NextResponse<ApiErrorEnvelope> {
  const response = NextResponse.json<ApiErrorEnvelope>(
    { error: { code, message } },
    { status },
  );
  return applySetCookies(response, setCookies) as NextResponse<ApiErrorEnvelope>;
}

interface BetterAuthLikeError {
  statusCode?: number;
  status?: number | string;
  body?: {
    code?: string;
    message?: string;
  };
  message?: string;
}

function isBetterAuthLikeError(error: unknown): error is BetterAuthLikeError {
  return (
    typeof error === "object" &&
    error !== null &&
    ("statusCode" in error || "body" in error)
  );
}

/**
 * Converts unknown thrown errors into consistent PRD API error responses.
 */
export function handleRouteError(error: unknown): NextResponse<ApiErrorEnvelope> {
  if (error instanceof ApiHttpError) {
    return apiError(error.status, error.code, error.message);
  }

  if (error instanceof ZodError) {
    const firstIssue = error.issues[0];
    const message =
      firstIssue?.message ?? "Data yang dikirim tidak valid. Periksa kembali isian Anda.";
    return apiError(400, "VALIDATION_ERROR", message);
  }

  if (isBetterAuthLikeError(error)) {
    const rawStatus =
      typeof error.statusCode === "number"
        ? error.statusCode
        : typeof error.status === "number"
          ? error.status
          : 400;
    const code = error.body?.code ?? "AUTH_ERROR";
    if (code === "USER_ALREADY_EXISTS" || code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL") {
      return apiError(
        409,
        "EMAIL_ALREADY_REGISTERED",
        "Email sudah terdaftar. Silakan masuk dengan akun Anda.",
      );
    }
    if (rawStatus === 401 || code === "INVALID_EMAIL_OR_PASSWORD") {
      return apiError(401, "INVALID_CREDENTIALS", "Email atau kata sandi tidak sesuai.");
    }
    return apiError(
      rawStatus >= 400 && rawStatus < 600 ? rawStatus : 400,
      code,
      error.body?.message ?? error.message ?? "Permintaan autentikasi gagal diproses.",
    );
  }

  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof (error as { code?: unknown }).code === "string"
  ) {
    const pgCode = (error as { code: string }).code;
    if (pgCode === "23505") {
      return apiError(409, "CONFLICT", "Data atau kunci penyimpanan sudah terdaftar.");
    }
    if (pgCode === "22003" || pgCode === "22P02" || pgCode === "23514") {
      return apiError(400, "VALIDATION_ERROR", "Nilai input berada di luar batas tipe data.");
    }
  }

  return apiError(
    500,
    "INTERNAL_SERVER_ERROR",
    "Terjadi gangguan pada server. Silakan coba lagi beberapa saat lagi.",
  );
}
