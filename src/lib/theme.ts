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

  useEffect(() => {
    if (ctx) return;
    try {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (isAppTheme(saved)) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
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
    (nextTheme: AppTheme) => {
      if (ctx) {
        ctx.setTheme(nextTheme);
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
      : resolveEffectiveTheme(fallbackTheme),
    setTheme: setLocalTheme,
    toggleLightDark,
  };
}
