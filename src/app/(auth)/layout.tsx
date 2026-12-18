import { Grainient } from "@/components/grainient";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="dark relative min-h-dvh overflow-hidden bg-black text-foreground">
      <Grainient />
      {/* Keeps small text readable where the gradient turns light. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-black/60 sm:bg-black/45" />
      <main className="relative flex min-h-dvh items-center justify-center px-4 py-16">
        <div className="w-full max-w-2xl">{children}</div>
      </main>
    </div>
  );
}
