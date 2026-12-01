"use client";

import { useCallback, useEffect, useState } from "react";

export type AppTheme = "light" | "dark" | "system";

const THEME_STORAGE_KEY = "wm-studio-theme";

function isAppTheme(value: string | null): value is AppTheme {
  return value === "light" || value === "dark" || value === "system";
}

/**
 * Applies the selected theme to the root element and persists it in localStorage.
 */
export function applyThemeToDocument(theme: AppTheme): void {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.theme = theme;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage restriction errors in private browsing modes.
  }
}

/**
 * Client hook managing Light/Dark/System theme state synchronized with document root.
 */
export function useStudioTheme(initialTheme?: AppTheme) {
  const [theme, setThemeState] = useState<AppTheme>(initialTheme ?? "system");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (isAppTheme(saved)) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setThemeState(saved);
        document.documentElement.dataset.theme = saved;
        return;
      }
    } catch {
      // Ignore storage access failures.
    }
    if (initialTheme) {
      document.documentElement.dataset.theme = initialTheme;
    }
  }, [initialTheme]);

  const setTheme = useCallback((nextTheme: AppTheme) => {
    setThemeState(nextTheme);
    applyThemeToDocument(nextTheme);
  }, []);

  const toggleLightDark = useCallback(() => {
    const prefersDark =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-color-scheme: dark)")?.matches;
    const effective =
      theme === "system" ? (prefersDark ? "dark" : "light") : theme;
    const next: AppTheme = effective === "dark" ? "light" : "dark";
    setTheme(next);
    return next;
  }, [theme, setTheme]);

  return { theme, setTheme, toggleLightDark };
}
