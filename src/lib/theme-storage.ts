export type AppTheme = "light" | "dark" | "system";

export const THEME_STORAGE_KEY = "wm-studio-theme";

export function isAppTheme(value: string | null): value is AppTheme {
  return value === "light" || value === "dark" || value === "system";
}

export function resolveEffectiveTheme(
  theme: AppTheme,
  prefersDarkFallback = false,
): "light" | "dark" {
  if (theme === "dark") return "dark";
  if (theme === "light") return "light";
  if (typeof window !== "undefined" && window.matchMedia) {
    return window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  }
  return prefersDarkFallback ? "dark" : "light";
}

/**
 * Applies theme attribute and colorScheme on `<html>` with optional localStorage persistence.
 */
export function applyThemeToDocument(
  theme: AppTheme,
  options?: { persistStorage?: boolean },
): void {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = resolveEffectiveTheme(theme);

  if (options?.persistStorage !== false) {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore private mode storage restriction errors.
    }
  }
}
