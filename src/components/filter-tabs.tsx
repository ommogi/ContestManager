import Link from "next/link";
import { cn } from "@/lib/utils";

/** Filtros de lista como enlaces (funcionan sin JS y se comparten por URL). */
export function FilterTabs({
  items,
  active,
  label,
  className,
}: {
  items: { key: string; label: string; href: string }[];
  active: string;
  label: string;
  className?: string;
}) {
  return (
    <nav aria-label={label} className={cn("-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0", className)}>
      <ul className="flex w-max gap-1 rounded-xl border bg-card p-1">
        {items.map((f) => {
          const current = f.key === active;
          return (
            <li key={f.key}>
              <Link
                href={f.href}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "flex h-8 items-center rounded-lg px-3 text-sm whitespace-nowrap transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                  current ? "bg-accent font-medium text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {f.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
