"use client";

import { useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import { AnimatedThemeToggler } from "@/components/ui/animated-theme-toggler";
import { cn } from "@/lib/utils";

// El tema real solo se conoce en el navegador: hasta montar se pinta como claro para que el
// HTML del servidor y el primer render coincidan.
const noop = () => () => {};
const useMounted = () => useSyncExternalStore(noop, () => true, () => false);

/** Un clic alterna claro ↔ oscuro, con transición circular desde el botón. */
export function ThemeToggle({ className }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useMounted();
  return (
    <AnimatedThemeToggler
      theme={mounted && resolvedTheme === "dark" ? "dark" : "light"}
      onThemeChange={setTheme}
      className={cn(
        "grid size-9 place-items-center rounded-full text-foreground transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        className,
      )}
    />
  );
}
