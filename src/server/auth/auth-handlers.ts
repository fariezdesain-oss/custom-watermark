import { z } from "zod";
import {
  apiError,
  apiOk,
  extractSetCookies,
  handleRouteError,
} from "@/server/http/api-response";
import { getAuth, type AppAuth } from "./auth";
import { getAuthenticatedSession, requireAuthenticatedUser } from "./session";

export const loginPayloadSchema = z.object({
  email: z.string().trim().email("Format email tidak valid."),
  password: z.string().min(1, "Kata sandi wajib diisi."),
});

export const registerPayloadSchema = z.object({
  display_name: z
    .string()
    .trim()
    .min(2, "Nama tampilan minimal 2 karakter.")
    .max(80, "Nama tampilan maksimal 80 karakter."),
  email: z.string().trim().email("Format email tidak valid."),
  password: z
    .string()
    .min(8, "Kata sandi minimal 8 karakter.")
    .max(128, "Kata sandi maksimal 128 karakter."),
});

export const logoutPayloadSchema = z.object({
  scope: z.enum(["local", "global"]).default("local"),
});

interface AuthUserPayload {
  id: string;
  email: string;
  name?: string | null;
}

interface AuthJsonBody {
  user?: AuthUserPayload;
  code?: string;
  message?: string;
}

async function readJsonSafely<T>(response: Response): Promise<T | null> {
  try {
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

async function readRequestJsonOrEmpty(
  request: Request,
  options?: { allowEmpty?: boolean },
): Promise<unknown> {
  const contentType = request.headers.get("content-type")?.toLowerCase() ?? "";
  if (!contentType.includes("application/json")) {
    throw new UnsupportedMediaTypeError();
  }
  const raw = await request.text();
  if (!raw.trim()) {
    if (options?.allowEmpty) {
      return {};
    }
    throw new SyntaxError("Empty JSON body");
  }
  return JSON.parse(raw) as unknown;
}

class UnsupportedMediaTypeError extends Error {
  constructor() {
    super("Content-Type harus application/json.");
    this.name = "UnsupportedMediaTypeError";
  }
}

function mapFailedAuthResponse(
  response: Response,
  body: AuthJsonBody | null,
  fallbackStatus: number,
  fallbackCode: string,
  fallbackMessage: string,
) {
  const setCookies = extractSetCookies(response);
  const code = body?.code ?? fallbackCode;
  if (
    code === "USER_ALREADY_EXISTS" ||
    code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL"
  ) {
    return apiError(
      409,
      "EMAIL_ALREADY_REGISTERED",
      "Email sudah terdaftar. Silakan masuk dengan akun Anda.",
      setCookies,
    );
  }
  if (response.status === 401 || code === "INVALID_EMAIL_OR_PASSWORD") {
    return apiError(
      401,
      "INVALID_CREDENTIALS",
      "Email atau kata sandi tidak sesuai.",
      setCookies,
    );
  }
  return apiError(
    response.status >= 400 ? response.status : fallbackStatus,
    code,
    body?.message ?? fallbackMessage,
    setCookies,
  );
}

/**
 * Handles GET /api/auth/session without failing for anonymous visitors.
 */
export async function handleGetSession(
  request: Request,
  authInstance?: AppAuth,
) {
  try {
    const session = await getAuthenticatedSession(request.headers, authInstance);
    if (!session) {
      return apiOk({ authenticated: false, user: null }, 200);
    }
    return apiOk(
      {
        authenticated: true,
        user: {
          id: session.user.id,
          email: session.user.email,
          display_name: session.user.displayName,
        },
      },
      200,
    );
  } catch (error) {
    return handleRouteError(error);
  }
}

/**
 * Handles POST /api/auth/login via Better Auth email/password sign-in.
 */
export async function handleLogin(
  request: Request,
  authInstance?: AppAuth,
) {
  try {
    const resolvedAuth = authInstance ?? getAuth();
    const rawBody = await readRequestJsonOrEmpty(request);
    const parsed = loginPayloadSchema.parse(rawBody);

    const authResponse = await resolvedAuth.api.signInEmail({
      body: {
        email: parsed.email,
        password: parsed.password,
      },
      headers: request.headers,
      asResponse: true,
    });

    const data = await readJsonSafely<AuthJsonBody>(authResponse);
    if (!authResponse.ok || !data?.user) {
      return mapFailedAuthResponse(
        authResponse,
        data,
        401,
        "INVALID_CREDENTIALS",
        "Email atau kata sandi tidak sesuai.",
      );
    }

    return apiOk(
      {
        user: {
          id: data.user.id,
          email: data.user.email,
          display_name: data.user.name ?? null,
        },
      },
      200,
      extractSetCookies(authResponse),
    );
  } catch (error) {
    if (error instanceof UnsupportedMediaTypeError) {
      return apiError(415, "UNSUPPORTED_MEDIA_TYPE", error.message);
    }
    if (error instanceof SyntaxError) {
      return apiError(400, "INVALID_JSON", "Format JSON request tidak valid.");
    }
    return handleRouteError(error);
  }
}

/**
 * Handles POST /api/auth/register via Better Auth email/password sign-up.
 */
export async function handleRegister(
  request: Request,
  authInstance?: AppAuth,
) {
  try {
    const resolvedAuth = authInstance ?? getAuth();
    const rawBody = await readRequestJsonOrEmpty(request);
    const parsed = registerPayloadSchema.parse(rawBody);

    const authResponse = await resolvedAuth.api.signUpEmail({
      body: {
        name: parsed.display_name,
        email: parsed.email,
        password: parsed.password,
      },
      headers: request.headers,
      asResponse: true,
    });

    const data = await readJsonSafely<AuthJsonBody>(authResponse);
    if (!authResponse.ok || !data?.user) {
      return mapFailedAuthResponse(
        authResponse,
        data,
        400,
        "REGISTER_FAILED",
        "Pendaftaran akun gagal diproses.",
      );
    }

    return apiOk(
      {
        user: {
          id: data.user.id,
          email: data.user.email,
          display_name: data.user.name ?? parsed.display_name,
        },
        requires_verification: false,
      },
      201,
      extractSetCookies(authResponse),
    );
  } catch (error) {
    if (error instanceof UnsupportedMediaTypeError) {
      return apiError(415, "UNSUPPORTED_MEDIA_TYPE", error.message);
    }
    if (error instanceof SyntaxError) {
      return apiError(400, "INVALID_JSON", "Format JSON request tidak valid.");
    }
    return handleRouteError(error);
  }
}

/**
 * Handles POST /api/auth/logout with `local` (current session) or `global` (revokeSessions).
 */
export async function handleLogout(
  request: Request,
  authInstance?: AppAuth,
) {
  try {
    const resolvedAuth = authInstance ?? getAuth();
    await requireAuthenticatedUser(request.headers, resolvedAuth);
    const rawBody = await readRequestJsonOrEmpty(request, { allowEmpty: true });
    const { scope } = logoutPayloadSchema.parse(rawBody);

    const setCookies: string[] = [];

    if (scope === "global") {
      const revokeResponse = await resolvedAuth.api.revokeSessions({
        headers: request.headers,
        asResponse: true,
      });
      setCookies.push(...extractSetCookies(revokeResponse));
      if (!revokeResponse.ok) {
        return apiError(
          revokeResponse.status >= 400 ? revokeResponse.status : 502,
          "LOGOUT_REVOKE_FAILED",
          "Gagal mencabut seluruh sesi aktif.",
          setCookies,
        );
      }
    }

    const signOutResponse = await resolvedAuth.api.signOut({
      headers: request.headers,
      asResponse: true,
    });
    setCookies.push(...extractSetCookies(signOutResponse));
    if (!signOutResponse.ok) {
      return apiError(
        signOutResponse.status >= 400 ? signOutResponse.status : 502,
        "LOGOUT_FAILED",
        "Gagal menutup sesi masuk.",
        setCookies,
      );
    }

    return apiOk({ ok: true }, 200, setCookies);
  } catch (error) {
    if (error instanceof UnsupportedMediaTypeError) {
      return apiError(415, "UNSUPPORTED_MEDIA_TYPE", error.message);
    }
    if (error instanceof SyntaxError) {
      return apiError(400, "INVALID_JSON", "Format JSON request tidak valid.");
    }
    return handleRouteError(error);
  }
}
