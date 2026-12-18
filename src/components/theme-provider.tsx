"use client";

import { ThemeProvider } from "next-themes";
import type { ReactNode } from "react";

/** Tema claro, oscuro o el del sistema. La clave es la de la versión Nuxt: nadie pierde su preferencia. */
export function AppThemeProvider({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange storageKey="nuxt-color-mode">
      {children}
    </ThemeProvider>
  );
}
