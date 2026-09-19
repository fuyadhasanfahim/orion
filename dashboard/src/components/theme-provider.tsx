"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";

/**
 * Centralizes light/dark/system theme state. Uses `data-theme` (not `class`)
 * to match the `:root[data-theme="dark"]` selectors in globals.css.
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <NextThemesProvider
      attribute="data-theme"
      defaultTheme="system"
      enableSystem
      storageKey="orion-theme"
      disableTransitionOnChange
    >
      {children}
    </NextThemesProvider>
  );
}
