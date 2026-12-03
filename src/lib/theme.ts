"use client";

import { useCallback, useEffect, useState } from "react";
import { useOptionalThemeContext } from "@/components/theme/ThemeProvider";
import {
  THEME_STORAGE_KEY,
  applyThemeToDocument,
  isAppTheme,
  resolveEffectiveTheme,
  type AppTheme,
} from "./theme-storage";

export type { AppTheme };
export { applyThemeToDocument };

/**
 * Client hook managing Light/Dark/System theme state synced with ThemeProvider & localStorage.
 */
export function useStudioTheme(initialTheme?: AppTheme) {
  const ctx = useOptionalThemeContext();
  const [fallbackTheme, setFallbackTheme] = useState<AppTheme>(
    initialTheme ?? "system",
  );
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMounted(true);
    if (ctx) return;
    try {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (isAppTheme(saved)) {
        setFallbackTheme(saved);
        applyThemeToDocument(saved, { persistStorage: false });
        return;
      }
    } catch {
      // Ignore storage access failures.
    }
    if (initialTheme) {
      applyThemeToDocument(initialTheme, { persistStorage: false });
    }
  }, [ctx, initialTheme]);

  const setLocalTheme = useCallback(
    (nextTheme: AppTheme, options?: { syncServer?: boolean }) => {
      if (ctx) {
        ctx.setTheme(nextTheme, options);
        return;
      }
      setFallbackTheme(nextTheme);
      applyThemeToDocument(nextTheme);
    },
    [ctx],
  );

  const toggleLightDark = useCallback(() => {
    if (ctx) {
      return ctx.toggleLightDark();
    }
    const effective = resolveEffectiveTheme(fallbackTheme);
    const next: AppTheme = effective === "dark" ? "light" : "dark";
    setLocalTheme(next);
    return next;
  }, [ctx, fallbackTheme, setLocalTheme]);

  return {
    theme: ctx ? ctx.theme : fallbackTheme,
    resolvedTheme: ctx
      ? ctx.resolvedTheme
      : mounted
        ? resolveEffectiveTheme(fallbackTheme)
        : "light",
    setTheme: setLocalTheme,
    toggleLightDark,
  };
}
