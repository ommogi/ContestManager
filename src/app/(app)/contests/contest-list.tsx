"use client";

import Link from "next/link";
import { ConfirmAction } from "@/components/confirm-action";
import { ContestCard, type ContestSummary } from "@/components/contests/contest-card";
import { ContestGrid } from "@/components/contests/contest-grid";
import { Icon } from "@/components/icon";
import { PlusIcon } from "@/components/icons/plus-icon";
import { TrashIcon } from "@/components/icons/trash-icon";
import { EmptyState, PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { api, ApiError } from "@/lib/api";
import { mutate, useApi } from "@/lib/use-api";

const PATH = "/api/contests?limit=100";
type ContestPage = { items: ContestSummary[] };

export function ContestList() {
  const { data, error, loading, reload } = useApi<ContestPage>(PATH);

  async function remove(contest: ContestSummary) {
    try {
      await api(`/api/contests/${contest.id}`, { method: "DELETE" });
    } catch (cause) {
      const detail = cause instanceof ApiError && cause.status === 404 ? "Ese concurso ya no existe." : "No se ha podido eliminar el concurso.";
      return { error: detail };
    }
    mutate<ContestPage>(PATH, (page) => ({ ...page, items: page.items.filter((item) => item.id !== contest.id) }));
    return { ok: "Concurso eliminado" };
  }

  const create = (
    <Button asChild>
      <Link href="/contests/new"><Icon as={PlusIcon} size={16} /> Nuevo concurso</Link>
    </Button>
  );

  return (
    <>
      <PageHeader title="Mis concursos" description="Administra y organiza todos tus concursos desde aquí." actions={create} />
      <ContestGrid
        loading={loading}
        error={error}
        onRetry={() => void reload()}
        empty={<EmptyState>Todavía no tienes concursos. Crea el primero para empezar.</EmptyState>}
      >
        {data?.items.map((contest) => (
          <ContestCard
            key={contest.id}
            contest={contest}
            href={`/contests/${contest.slug}`}
            action={
              <ConfirmAction
                title="Eliminar concurso"
                description={<>Se borrarán «{contest.name}» y todos sus datos: categorías, rondas, inscripciones y archivos. No se puede deshacer.</>}
                confirmLabel="Eliminar definitivamente"
                pendingLabel="Eliminando…"
                action={() => remove(contest)}
                trigger={
                  <button
                    type="button"
                    aria-label={`Eliminar ${contest.name}`}
                    className="grid size-8 place-items-center rounded-lg bg-black/50 text-white/90 transition hover:bg-red-600 hover:text-white focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none pointer-fine:opacity-0 pointer-fine:group-focus-within:opacity-100 pointer-fine:group-hover:opacity-100"
                  >
                    <Icon as={TrashIcon} size={15} />
                  </button>
                }
              />
            }
          />
        ))}
      </ContestGrid>
    </>
  );
}
