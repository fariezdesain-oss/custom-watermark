"use client";

import {
  createSupabaseBrowserClient,
  isSupabaseBrowserConfigured,
} from "./supabase-browser";

interface ApiErrorPayload {
  error?: {
    code?: string;
    message?: string;
  };
}

export async function readApiErrorMessage(
  response: Response,
  fallback: string
): Promise<string> {
  try {
    const data = (await response.json()) as ApiErrorPayload;
    if (data?.error?.message) {
      return data.error.message;
    }
  } catch {
    // Ignore non-JSON error body
  }
  return fallback;
}

const parseErrorMessage = readApiErrorMessage;

export async function loginWithApi(payload: {
  email: string;
  password: string;
}): Promise<void> {
  const response = await fetch("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(
      await parseErrorMessage(
        response,
        "Email atau kata sandi tidak sesuai. Silakan coba lagi."
      )
    );
  }
}

export async function registerWithApi(payload: {
  display_name: string;
  email: string;
  password: string;
}): Promise<{ requiresVerification: boolean }> {
  const response = await fetch("/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(
      await parseErrorMessage(
        response,
        "Pendaftaran akun gagal diproses. Periksa data Anda dan coba lagi."
      )
    );
  }

  const data = (await response.json()) as { requires_verification?: boolean };
  return {
    requiresVerification: Boolean(data.requires_verification),
  };
}

export async function logoutWithApi(
  scope: "local" | "global" = "local"
): Promise<void> {
  const response = await fetch("/api/auth/logout", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ scope }),
  });

  if (!response.ok) {
    throw new Error(
      await parseErrorMessage(
        response,
        "Gagal mengakhiri sesi akun. Silakan coba lagi."
      )
    );
  }
}

export async function startGoogleOAuth(nextPath = "/editor"): Promise<void> {
  if (!isSupabaseBrowserConfigured()) {
    throw new Error(
      "Login Google belum dikonfigurasi pada environment ini. Gunakan email dan kata sandi atau lanjut sebagai Tamu."
    );
  }

  const supabase = createSupabaseBrowserClient();
  if (!supabase) {
    throw new Error("Klien autentikasi Google tidak tersedia.");
  }

  const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`;
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo },
  });

  if (error) {
    throw new Error("Gagal memulai login Google. Silakan coba beberapa saat lagi.");
  }
}

