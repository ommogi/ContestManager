import type { Metadata } from "next";
import { MyContestList } from "./my-contest-list";

export const metadata: Metadata = { title: "Mis concursos" };

export default function MyContestsPage() {
  return <MyContestList />;
}
