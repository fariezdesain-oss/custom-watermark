import { z } from "zod";
import { AppApiError } from "@/server/http";
import {
  createSupabaseAuthAdapter,
  createSupabaseServerClient,
} from "./supabase";

export interface AuthenticatedUser {
  id: string;
  email: string;
  display_name: string | null;
}

export interface AuthErrorInfo {
  message: string;
  status?: number;
}

export interface AuthAdapter {
  getUser(): Promise<{ user: AuthenticatedUser | null; error: AuthErrorInfo | null }>;
  signInWithPassword(
    email: string,
    password: string
  ): Promise<{ user: AuthenticatedUser | null; error: AuthErrorInfo | null }>;
  signUp(
    email: string,
    password: string,
    displayName: string
  ): Promise<{
    user: AuthenticatedUser | null;
    hasSession: boolean;
    error: AuthErrorInfo | null;
  }>;
  signOut(scope: "local" | "global"): Promise<{ error: AuthErrorInfo | null }>;
  exchangeCodeForSession(code: string): Promise<{ error: AuthErrorInfo | null }>;
}

export const LoginRequestSchema = z.object({
  email: z.string().trim().email("Format email tidak valid."),
  password: z
    .string()
    .min(8, "Kata sandi minimal 8 karakter.")
    .max(128, "Kata sandi terlalu panjang."),
});

export type LoginRequest = z.infer<typeof LoginRequestSchema>;

export const RegisterRequestSchema = z.object({
  display_name: z
    .string()
    .trim()
    .min(1, "Nama tampilan wajib diisi.")
    .max(120, "Nama tampilan maksimal 120 karakter."),
  email: z.string().trim().email("Format email tidak valid."),
  password: z
    .string()
    .min(8, "Kata sandi minimal 8 karakter.")
    .max(128, "Kata sandi terlalu panjang."),
});

export type RegisterRequest = z.infer<typeof RegisterRequestSchema>;

export const LogoutRequestSchema = z.object({
  scope: z.enum(["local", "global"]).default("local"),
});

export type LogoutRequest = z.infer<typeof LogoutRequestSchema>;

export function sanitizeNextRedirectPath(rawNext: string | null): string {
  if (!rawNext) return "/editor";
  if (!rawNext.startsWith("/") || rawNext.startsWith("//")) {
    return "/editor";
  }
  return rawNext;
}

export class AuthSessionService {
  constructor(private readonly adapter: AuthAdapter) {}

  async getOptionalAuthenticatedUser(): Promise<AuthenticatedUser | null> {
    const { user, error } = await this.adapter.getUser();
    if (error || !user) {
      return null;
    }
    return user;
  }

  async requireAuthenticatedUser(): Promise<AuthenticatedUser> {
    const user = await this.getOptionalAuthenticatedUser();
    if (!user) {
      throw new AppApiError(
        "UNAUTHORIZED",
        "Anda harus masuk ke akun terlebih dahulu.",
        401
      );
    }
    return user;
  }

  async loginWithPassword(
    input: LoginRequest
  ): Promise<{ user: AuthenticatedUser }> {
    const { user, error } = await this.adapter.signInWithPassword(
      input.email,
      input.password
    );
    if (error || !user) {
      const msg = error?.message.toLowerCase() ?? "";
      if (msg.includes("belum tersedia")) {
        throw new AppApiError(
          "AUTH_NOT_CONFIGURED",
          "Layanan autentikasi belum dikonfigurasi pada server.",
          500
        );
      }
      if (msg.includes("email not confirmed")) {
        throw new AppApiError(
          "EMAIL_NOT_CONFIRMED",
          "Email Anda belum dikonfirmasi. Silakan cek kotak masuk email.",
          401
        );
      }
      throw new AppApiError(
        "INVALID_CREDENTIALS",
        "Email atau kata sandi tidak sesuai.",
        401
      );
    }
    return { user };
  }

  async registerWithPassword(input: RegisterRequest): Promise<{
    user: AuthenticatedUser;
    requires_verification: boolean;
  }> {
    const { user, hasSession, error } = await this.adapter.signUp(
      input.email,
      input.password,
      input.display_name
    );

    if (error) {
      const msg = error.message.toLowerCase();
      if (msg.includes("belum tersedia")) {
        throw new AppApiError(
          "AUTH_NOT_CONFIGURED",
          "Layanan autentikasi belum dikonfigurasi pada server.",
          500
        );
      }
      if (msg.includes("already registered") || msg.includes("already exists")) {
        throw new AppApiError(
          "EMAIL_ALREADY_REGISTERED",
          "Email ini sudah terdaftar. Silakan masuk menggunakan akun Anda.",
          409
        );
      }
      throw new AppApiError(
        "REGISTRATION_FAILED",
        "Pendaftaran akun gagal diproses. Periksa data Anda dan coba lagi.",
        400
      );
    }

    if (!user) {
      throw new AppApiError(
        "REGISTRATION_FAILED",
        "Akun gagal dibuat. Silakan coba beberapa saat lagi.",
        500
      );
    }

    return {
      user,
      requires_verification: !hasSession,
    };
  }

  async logout(scope: "local" | "global"): Promise<void> {
    await this.requireAuthenticatedUser();
    const { error } = await this.adapter.signOut(scope);
    if (error) {
      throw new AppApiError(
        "LOGOUT_FAILED",
        "Gagal mengakhiri sesi akun. Silakan coba lagi.",
        500
      );
    }
  }

  async exchangeOAuthCode(code: string): Promise<boolean> {
    const { error } = await this.adapter.exchangeCodeForSession(code);
    return !error;
  }
}

export async function createServerAuthSessionService(): Promise<AuthSessionService> {
  const supabase = await createSupabaseServerClient();
  return new AuthSessionService(createSupabaseAuthAdapter(supabase));
}

export async function getOptionalAuthenticatedUser(): Promise<AuthenticatedUser | null> {
  const service = await createServerAuthSessionService();
  return service.getOptionalAuthenticatedUser();
}

export async function requireAuthenticatedUser(): Promise<AuthenticatedUser> {
  const service = await createServerAuthSessionService();
  return service.requireAuthenticatedUser();
}

