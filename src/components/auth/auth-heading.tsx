import type { ReactNode } from "react";
import { BRAND_LOGO_URL } from "~~/shared/brand-assets";

export function AuthHeading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 text-center">
      {/* eslint-disable-next-line @next/next/no-img-element -- already sized, served from public Storage */}
      <img src={BRAND_LOGO_URL} alt="" width={96} height={96} className="size-24 object-contain" />
      <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
      {children && <div className="text-sm text-muted-foreground">{children}</div>}
    </div>
  );
}
