import Link from "next/link";

// Temporary: the public home page is ported with the rest of the access block.
export default function HomePage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4">
      <h1 className="text-xl font-semibold">ContestManager</h1>
      <Link href="/auth/login" className="text-sm underline underline-offset-4">Iniciar sesión</Link>
    </main>
  );
}
