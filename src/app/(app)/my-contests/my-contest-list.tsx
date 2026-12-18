"use client";

import { ContestCard, type ContestSummary } from "@/components/contests/contest-card";
import { ContestGrid } from "@/components/contests/contest-grid";
import { EmptyState, PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { useApi } from "@/lib/use-api";

type Entry = { contest: ContestSummary; myCategories: { role: "participant" | "judge" }[] };

const ROLES = [
  { role: "participant", label: "Participante", tone: "bg-emerald-200 text-emerald-950" },
  { role: "judge", label: "Jurado", tone: "bg-sky-200 text-sky-950" },
] as const;

export function MyContestList() {
  const { data, error, loading, reload } = useApi<{ contests: Entry[] }>("/api/my/contests");
  return (
    <>
      <PageHeader title="Mis concursos" description="Los concursos en los que participas o evalúas como jurado." />
      <ContestGrid
        loading={loading}
        error={error}
        onRetry={() => void reload()}
        empty={<EmptyState>No estás inscrito en ningún concurso todavía.</EmptyState>}
      >
        {data?.contests.map(({ contest, myCategories }) => (
          <ContestCard
            key={contest.id}
            contest={contest}
            href={`/my-contests/${contest.slug}`}
            draftLabel="No empezado"
            badges={ROLES.map(({ role, label, tone }) => {
              const count = myCategories.filter((category) => category.role === role).length;
              return count > 0 && (
                <StatusBadge key={role} tone={tone}>
                  {label}{count > 1 && ` en ${count} categorías`}
                </StatusBadge>
              );
            })}
          />
        ))}
      </ContestGrid>
    </>
  );
}
