import Link from "next/link";
import type { ReactNode } from "react";
import { Tag } from "lucide-react";
import { Icon } from "@/components/icon";
import { CalendarDaysIcon } from "@/components/icons/calendar-days-icon";
import { StatusBadge } from "@/components/status-badge";
import { fmt } from "@/lib/time";
import type { Contest } from "~~/types";
import { DEFAULT_CONTEST_COVER_URL } from "~~/shared/brand-assets";

export type ContestSummary = Pick<Contest, "id" | "name" | "slug" | "type" | "status" | "starts_at"> & { cover_image_url?: string | null };

const STATUS: Record<Contest["status"], { label: string; tone: string }> = {
  draft: { label: "Borrador", tone: "bg-zinc-100 text-zinc-900" },
  active: { label: "Activo", tone: "bg-emerald-200 text-emerald-950" },
  finished: { label: "Finalizado", tone: "bg-sky-200 text-sky-950" },
  cancelled: { label: "Cancelado", tone: "bg-red-200 text-red-950" },
};
const TYPE: Record<Contest["type"], string> = { music: "Música", general: "General", dance: "Danza", libre: "Libre" };

export function ContestCard({ contest, href, draftLabel, badges, action }: {
  contest: ContestSummary;
  href: string;
  /** What participants and judges read instead of "Borrador". */
  draftLabel?: string;
  badges?: ReactNode;
  /** Sits above the link that covers the card. */
  action?: ReactNode;
}) {
  const status = STATUS[contest.status];
  return (
    <article className="group relative flex min-h-48 flex-col justify-end overflow-hidden rounded-xl bg-zinc-900 text-white ring-1 ring-foreground/10 transition-shadow hover:shadow-lg">
      {/* eslint-disable-next-line @next/next/no-img-element -- covers come from Storage at any size */}
      <img
        src={contest.cover_image_url || DEFAULT_CONTEST_COVER_URL}
        alt=""
        loading="lazy"
        className="absolute inset-0 size-full object-cover transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
      />
      <div aria-hidden className="absolute inset-0 bg-linear-to-t from-black/90 via-black/55 to-black/20" />
      <StatusBadge tone={status.tone} className="absolute top-3 left-3">
        {(contest.status === "draft" && draftLabel) || status.label}
      </StatusBadge>
      {action && <div className="absolute top-2 right-2 z-20">{action}</div>}
      <div className="relative grid gap-1.5 p-4">
        {badges && <div className="flex flex-wrap gap-1.5">{badges}</div>}
        <h2 className="line-clamp-2 text-sm leading-snug font-semibold">{contest.name}</h2>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/80">
          <span className="flex items-center gap-1">
            <Icon as={CalendarDaysIcon} size={13} trigger="manual" />
            {contest.starts_at ? fmt(contest.starts_at, "d MMM yyyy") : "Sin fecha"}
          </span>
          <span className="flex items-center gap-1"><Tag aria-hidden size={13} />{TYPE[contest.type]}</span>
        </p>
      </div>
      <Link
        href={href}
        aria-label={contest.name}
        className="absolute inset-0 z-10 rounded-xl focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset"
      />
    </article>
  );
}
