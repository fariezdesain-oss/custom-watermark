"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  THEME_STORAGE_KEY,
  applyThemeToDocument,
  isAppTheme,
  resolveEffectiveTheme,
  type AppTheme,
} from "@/lib/theme-storage";

const AUTHENTICATED_PREFIXES = ["/editor", "/presets", "/history", "/settings"];

export const THEME_INIT_SCRIPT = `(function(){try{var k=${JSON.stringify(THEME_STORAGE_KEY)};var t=window.localStorage.getItem(k);var v=(t==='light'||t==='dark'||t==='system')?t:'system';var d=document.documentElement;d.dataset.theme=v;var dark=(v==='dark')||(v==='system'&&window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches);d.style.colorScheme=dark?'dark':'light';}catch(e){}})();`;

export interface ThemeContextValue {
  theme: AppTheme;
  resolvedTheme: "light" | "dark";
  setTheme: (nextTheme: AppTheme, options?: { syncServer?: boolean }) => void;
  toggleLightDark: () => AppTheme;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function isWorkspacePathname(pathname: string): boolean {
  return AUTHENTICATED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

async function syncThemePreferenceToProfile(nextTheme: AppTheme): Promise<void> {
  if (typeof window === "undefined") return;
  const onWorkspace = isWorkspacePathname(window.location.pathname);

  if (!onWorkspace) {
    try {
      const sessRes = await fetch("/api/auth/session", { cache: "no-store" });
      if (!sessRes.ok) return;
      const sess = (await sessRes.json()) as { authenticated?: boolean };
      if (!sess.authenticated) return;
    } catch {
      return;
    }
  }

  try {
    await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ theme: nextTheme }),
    });
  } catch {
    // Keep local preference active even if offline.
  }
}

export interface ThemeProviderProps {
  children: ReactNode;
  initialTheme?: AppTheme;
}

/**
 * Global Light/Dark/System ThemeProvider syncing localStorage and authenticated `/api/settings`.
 */
export function ThemeProvider({
  children,
  initialTheme = "system",
}: ThemeProviderProps) {
  const [theme, setThemeState] = useState<AppTheme>(initialTheme);
  const [systemDark, setSystemDark] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    try {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (isAppTheme(saved)) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setThemeState(saved);
        applyThemeToDocument(saved, { persistStorage: false });
      } else {
        applyThemeToDocument(initialTheme, { persistStorage: false });
        if (isWorkspacePathname(window.location.pathname)) {
          void fetch("/api/settings", { cache: "no-store" })
            .then((res) => (res.ok ? res.json() : null))
            .then((payload: { settings?: { theme?: string } } | null) => {
              if (!active) return;
              const serverTheme = payload?.settings?.theme ?? null;
              if (isAppTheme(serverTheme)) {
                setThemeState(serverTheme);
                applyThemeToDocument(serverTheme, { persistStorage: true });
              }
            })
            .catch(() => undefined);
        }
      }
    } catch {
      applyThemeToDocument(initialTheme, { persistStorage: false });
    }

    const media = window.matchMedia?.("(prefers-color-scheme: dark)");
    if (media) {
      setSystemDark(media.matches);
      const onMediaChange = (event: MediaQueryListEvent) => {
        setSystemDark(event.matches);
        const current = window.localStorage.getItem(THEME_STORAGE_KEY);
        if (!current || current === "system") {
          document.documentElement.style.colorScheme = event.matches
            ? "dark"
            : "light";
        }
      };
      media.addEventListener?.("change", onMediaChange);
      return () => {
        active = false;
        media.removeEventListener?.("change", onMediaChange);
      };
    }
    return () => {
      active = false;
    };
  }, [initialTheme]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === THEME_STORAGE_KEY && isAppTheme(event.newValue)) {
        setThemeState(event.newValue);
        applyThemeToDocument(event.newValue, { persistStorage: false });
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const setTheme = useCallback(
    (nextTheme: AppTheme, options?: { syncServer?: boolean }) => {
      setThemeState(nextTheme);
      applyThemeToDocument(nextTheme, { persistStorage: true });
      if (options?.syncServer !== false) {
        void syncThemePreferenceToProfile(nextTheme);
      }
    },
    [],
  );

  const toggleLightDark = useCallback((): AppTheme => {
    const effective = resolveEffectiveTheme(theme, systemDark);
    const next: AppTheme = effective === "dark" ? "light" : "dark";
    setTheme(next, { syncServer: true });
    return next;
  }, [setTheme, systemDark, theme]);

  const resolvedTheme = resolveEffectiveTheme(theme, systemDark);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      resolvedTheme,
      setTheme,
      toggleLightDark,
    }),
    [resolvedTheme, setTheme, theme, toggleLightDark],
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useOptionalThemeContext(): ThemeContextValue | null {
  return useContext(ThemeContext);
}
