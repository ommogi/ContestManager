"use client";

import { usePathname } from "next/navigation";
import { EmptyState, PageHeader } from "@/components/page-header";

// Temporary: stands in for the screens still to be ported. Removed with the last one.
export default function PendingPage() {
  return (
    <>
      <PageHeader title="Pantalla pendiente de migrar" />
      <EmptyState><code>{usePathname()}</code> todavía no existe en la versión React.</EmptyState>
    </>
  );
}
