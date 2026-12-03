import type {
  ClientSettingsPayload,
  ClientSettingsSnapshot,
} from "@/core/domain/settings-mapper";

async function parseErrorMessage(
  response: Response,
  fallback: string,
): Promise<string> {
  try {
    const body = (await response.json()) as {
      error?: { message?: string };
    };
    return body.error?.message ?? fallback;
  } catch {
    return fallback;
  }
}

export async function fetchSettingsClient(): Promise<ClientSettingsSnapshot> {
  const response = await fetch("/api/settings", {
    method: "GET",
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(
      await parseErrorMessage(response, "Gagal memuat pengaturan akun."),
    );
  }
  return (await response.json()) as ClientSettingsSnapshot;
}

export type PatchSettingsInput = Partial<ClientSettingsPayload> & {
  display_name?: string;
};

export async function patchSettingsClient(
  payload: PatchSettingsInput,
): Promise<ClientSettingsSnapshot> {
  const response = await fetch("/api/settings", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw new Error(
      await parseErrorMessage(response, "Gagal menyimpan pengaturan akun."),
    );
  }
  return (await response.json()) as ClientSettingsSnapshot;
}

export async function logoutClient(
  scope: "local" | "global",
): Promise<void> {
  const response = await fetch("/api/auth/logout", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ scope }),
  });
  if (!response.ok) {
    throw new Error(
      await parseErrorMessage(response, "Gagal keluar dari sesi akun."),
    );
  }
  if (typeof caches !== "undefined") {
    try {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith("wm-studio-shell-"))
          .map((key) => caches.delete(key)),
      );
    } catch {
      // Ignore cache cleanup errors when browser restricts Cache Storage.
    }
  }
}
