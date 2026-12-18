"use client";

import Link from "next/link";
import { TextMorph } from "torph/react";
import { Icon } from "@/components/icon";
import { InfoIcon } from "@/components/icons/info-icon";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { DeltaBadge } from "./delta-badge";
import { cn } from "@/lib/utils";

export function KpiCard({
  label,
  value,
  delta,
  deltaSuffix = "%",
  deltaLabel,
  goodWhenUp = true,
  hint,
  href,
  tone,
}: {
  label: string;
  value: string;
  delta?: number | null;
  deltaSuffix?: string;
  deltaLabel?: string;
  goodWhenUp?: boolean;
  hint?: string;
  href?: string;
  tone?: "warn";
}) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
          {label}
          {hint && (
            <Tooltip>
              <TooltipTrigger asChild>
                <span tabIndex={0} aria-label={hint} className="inline-flex"><Icon as={InfoIcon} size={13} /></span>
              </TooltipTrigger>
              <TooltipContent>{hint}</TooltipContent>
            </Tooltip>
          )}
        </span>
        <DeltaBadge value={delta ?? null} goodWhenUp={goodWhenUp} suffix={deltaSuffix} />
      </div>
      <div className="mt-5 flex flex-wrap items-baseline gap-x-2">
        <span className={cn("text-3xl font-semibold tracking-tight", tone === "warn" && "text-amber-600 dark:text-amber-400")}>
          <TextMorph>{value}</TextMorph>
        </span>
        {deltaLabel && <span className="text-xs text-muted-foreground">{deltaLabel}</span>}
      </div>
    </>
  );
  const cls = "rounded-2xl border bg-card p-5";
  return href ? (
    <Link href={href} className={cn(cls, "transition-colors hover:bg-accent")}>{body}</Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}
