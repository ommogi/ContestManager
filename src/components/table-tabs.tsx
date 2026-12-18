"use client";

import { useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { fillChain } from "@/components/fill-layout";
import { cn } from "@/lib/utils";

export type TableTab = {
  value: string;
  label: ReactNode;
  content: ReactNode;
  /** Prefijo de URL de la tabla de la pestaña: si la URL trae sus claves, se abre esa pestaña. */
  urlPrefix?: string;
};

/**
 * Varias tablas de una página en pestañas, para que cada una tenga todo el alto disponible.
 * La pestaña elegida se refleja en `?vista=` (sin recargar), como la página de cada tabla.
 */
export function TableTabs({ tabs, param = "vista", className }: { tabs: TableTab[]; param?: string; className?: string }) {
  const searchParams = useSearchParams();
  const [value, setValue] = useState(() => {
    const fromUrl = searchParams.get(param);
    if (fromUrl && tabs.some((t) => t.value === fromUrl)) return fromUrl;
    const keys = [...searchParams.keys()];
    return tabs.find((t) => t.urlPrefix && keys.some((k) => k.startsWith(t.urlPrefix!)))?.value ?? tabs[0]?.value ?? "";
  });

  const select = (next: string) => {
    setValue(next);
    const qs = new URLSearchParams(window.location.search);
    if (next === tabs[0]?.value) qs.delete(param);
    else qs.set(param, next);
    const s = qs.toString();
    window.history.replaceState(window.history.state, "", s ? `${window.location.pathname}?${s}` : window.location.pathname);
  };

  return (
    <Tabs value={value} onValueChange={select} className={cn("gap-3", fillChain, className)}>
      {/* En móviles estrechos las pestañas se desplazan; la página no se ensancha. */}
      <div className="-mx-4 shrink-0 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <TabsList>
        {tabs.map((t) => (
          <TabsTrigger key={t.value} value={t.value} className="px-3">
            {t.label}
          </TabsTrigger>
        ))}
        </TabsList>
      </div>
      {tabs.map((t) => (
        <TabsContent key={t.value} value={t.value} className={cn("min-w-0", fillChain)}>
          {t.content}
        </TabsContent>
      ))}
    </Tabs>
  );
}
