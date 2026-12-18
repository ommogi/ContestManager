import type { Metadata } from "next";
import { ContestList } from "./contest-list";

export const metadata: Metadata = { title: "Mis concursos" };

export default function ContestsPage() {
  return <ContestList />;
}
