import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { AuthAdapter, AuthenticatedUser } from "./session";

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
}

export async function createSupabaseServerClient(): Promise<SupabaseClient | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    return null;
  }

  const cookieStore = await cookies();

  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Called inside a Server Component where setting cookies is ignored;
          // proxy.ts handles refreshing cookies on page requests.
        }
      },
    },
  });
}

export function createSupabaseAdminClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    return null;
  }

  return createClient(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

function mapSupabaseUser(user: {
  id: string;
  email?: string;
  user_metadata?: Record<string, unknown>;
} | null): AuthenticatedUser | null {
  if (!user) return null;
  const meta = user.user_metadata ?? {};
  const displayNameRaw =
    typeof meta.full_name === "string"
      ? meta.full_name
      : typeof meta.name === "string"
        ? meta.name
        : typeof meta.display_name === "string"
          ? meta.display_name
          : null;

  return {
    id: user.id,
    email: user.email ?? "",
    display_name: displayNameRaw,
  };
}

export function createSupabaseAuthAdapter(
  supabase: SupabaseClient | null
): AuthAdapter {
  return {
    async getUser() {
      if (!supabase) {
        return { user: null, error: null };
      }
      const { data, error } = await supabase.auth.getUser();
      if (error || !data.user) {
        return {
          user: null,
          error: error ? { message: error.message, status: error.status } : null,
        };
      }
      return { user: mapSupabaseUser(data.user), error: null };
    },

    async signInWithPassword(email, password) {
      if (!supabase) {
        return {
          user: null,
          error: {
            message: "Konfigurasi autentikasi Supabase belum tersedia.",
            status: 500,
          },
        };
      }
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (error || !data.user) {
        return {
          user: null,
          error: {
            message: error?.message ?? "Email atau kata sandi salah.",
            status: error?.status ?? 401,
          },
        };
      }
      return { user: mapSupabaseUser(data.user), error: null };
    },

    async signUp(email, password, displayName) {
      if (!supabase) {
        return {
          user: null,
          hasSession: false,
          error: {
            message: "Konfigurasi autentikasi Supabase belum tersedia.",
            status: 500,
          },
        };
      }
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            full_name: displayName,
            name: displayName,
            display_name: displayName,
          },
        },
      });
      if (error) {
        return {
          user: null,
          hasSession: false,
          error: {
            message: error.message,
            status: error.status,
          },
        };
      }
      return {
        user: mapSupabaseUser(data.user),
        hasSession: Boolean(data.session),
        error: null,
      };
    },

    async signOut(scope) {
      if (!supabase) {
        return { error: null };
      }
      const { error } = await supabase.auth.signOut({ scope });
      return {
        error: error ? { message: error.message, status: error.status } : null,
      };
    },

    async exchangeCodeForSession(code) {
      if (!supabase) {
        return {
          error: {
            message: "Konfigurasi autentikasi Supabase belum tersedia.",
            status: 500,
          },
        };
      }
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      return {
        error: error ? { message: error.message, status: error.status } : null,
      };
    },
  };
}

