"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type KeyboardEvent } from "react";
import { Icon } from "@/components/icon";
import { SearchIcon } from "@/components/icons/search-icon";
import { navSections } from "@/components/shell/nav-items";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { matches } from "@/lib/search";
import { useApi } from "@/lib/use-api";
import { cn } from "@/lib/utils";

type Result = { id: string; group: string; label: string; detail?: string; href: string };
type Named = { id: string; name: string };
type Contest = Named & { slug: string };

const MAX_RESULTS = 30;

export function SearchDialog({ open, onOpenChange, isOrgOwner }: { open: boolean; onOpenChange: (open: boolean) => void; isOrgOwner: boolean }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false} className="top-[15%] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-xl">
        <DialogTitle className="sr-only">Búsqueda global</DialogTitle>
        <DialogDescription className="sr-only">Busca concursos, categorías y participantes, o salta a una página.</DialogDescription>
        {/* Mounted on open: the query starts empty and nothing is fetched before. */}
        <Search isOrgOwner={isOrgOwner} onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function useResults(isOrgOwner: boolean): Result[] {
  const own = useApi<{ items: Contest[] }>(isOrgOwner ? "/api/contests?limit=100" : null);
  const calendar = useApi<{ facets?: { categories?: (Named & { contest_id: string })[]; participants?: (Named & { contest_id: string })[] } }>(
    isOrgOwner ? "/api/calendar" : null,
  );
  const mine = useApi<{ contests: { contest: Contest }[] }>(isOrgOwner ? null : "/api/my/contests");

  const contests = isOrgOwner ? (own.data?.items ?? []) : (mine.data?.contests ?? []).map((entry) => entry.contest);
  const base = isOrgOwner ? "/contests" : "/my-contests";
  const byId = new Map(contests.map((contest) => [contest.id, contest]));

  const results: Result[] = navSections(isOrgOwner)
    .flatMap((section) => section.items)
    .map((item) => ({ id: item.href, group: "Páginas", label: item.label, href: item.href }));
  if (isOrgOwner) results.push({ id: "new", group: "Páginas", label: "Nuevo concurso", href: "/contests/new" });

  for (const c of contests) results.push({ id: c.id, group: "Concursos", label: c.name, href: `${base}/${c.slug}` });
  for (const category of calendar.data?.facets?.categories ?? []) {
    const contest = byId.get(category.contest_id);
    if (contest) {
      results.push({ id: category.id, group: "Categorías", label: category.name, detail: contest.name, href: `/contests/${contest.slug}/categories/${category.id}` });
    }
  }
  for (const participant of calendar.data?.facets?.participants ?? []) {
    const contest = byId.get(participant.contest_id);
    if (contest) {
      results.push({ id: participant.id, group: "Participantes", label: participant.name, detail: contest.name, href: `/contests/${contest.slug}/inscriptions/${participant.id}` });
    }
  }
  return results;
}

function Search({ isOrgOwner, onDone }: { isOrgOwner: boolean; onDone: () => void }) {
  const router = useRouter();
  const listId = useId();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const results = useResults(isOrgOwner)
    .filter((result) => matches(query.trim(), result.label, result.detail))
    .slice(0, MAX_RESULTS);
  const groups = [...new Set(results.map((result) => result.group))];
  const index = Math.min(active, results.length - 1);
  const optionId = (position: number) => `${listId}-${position}`;

  function go(result: Result | undefined) {
    if (!result) return;
    onDone();
    router.push(result.href);
  }

  function move(position: number) {
    setActive(position);
    document.getElementById(optionId(position))?.scrollIntoView({ block: "nearest" });
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "ArrowDown") move(Math.min(index + 1, results.length - 1));
    else if (event.key === "ArrowUp") move(Math.max(index - 1, 0));
    else if (event.key === "Enter") go(results[index]);
    else return;
    event.preventDefault();
  }

  return (
    <>
      <div className="flex h-12 items-center gap-2.5 border-b px-4">
        <Icon as={SearchIcon} size={16} className="shrink-0 text-muted-foreground" />
        <input
          autoFocus
          role="combobox"
          aria-expanded
          aria-controls={listId}
          aria-activedescendant={results.length ? optionId(index) : undefined}
          aria-label="Buscar"
          placeholder="Buscar concursos, categorías, participantes…"
          className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
        />
      </div>
      <div id={listId} role="listbox" aria-label="Resultados" className="max-h-[min(26rem,60dvh)] overflow-y-auto p-2">
        {groups.map((group) => (
          <div key={group} role="group" aria-label={group}>
            <p aria-hidden className="px-2 pt-2 pb-1 text-xs text-muted-foreground">{group}</p>
            {results.map((result, position) =>
              result.group === group ? (
                <div
                  key={result.id}
                  id={optionId(position)}
                  role="option"
                  aria-selected={position === index}
                  className={cn("cursor-pointer rounded-lg px-2 py-2 text-sm", position === index && "bg-accent")}
                  onMouseMove={() => setActive(position)}
                  onClick={() => go(result)}
                >
                  <span className="block truncate">{result.label}</span>
                  {result.detail && <span className="block truncate text-xs text-muted-foreground">{result.detail}</span>}
                </div>
              ) : null,
            )}
          </div>
        ))}
      </div>
      {!results.length && <p role="status" className="px-4 pb-8 text-center text-sm text-muted-foreground">Sin resultados</p>}
    </>
  );
}
