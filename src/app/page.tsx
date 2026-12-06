import { CheckCircle2, ShieldCheck, Smartphone } from "lucide-react";

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col justify-center px-4 py-10 sm:px-6">
      <section className="bg-elevated border-border-subtle rounded-2xl border p-6 shadow-xs sm:p-8">
        <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          Project Initialized · Phase 0 Ready
        </div>

        <h1 className="text-primary text-2xl font-semibold tracking-tight sm:text-3xl">
          Fix-My-Ledger
        </h1>
        <p className="text-muted mt-2 text-sm leading-relaxed sm:text-base">
          Zero-friction shared expense tracker that settles group bills and answers &ldquo;who owes
          whom&rdquo; with exact integer minor-unit precision.
        </p>

        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <div className="border-border-subtle rounded-xl border p-4">
            <div className="flex items-center gap-2 text-sm font-medium">
              <ShieldCheck className="text-credit h-4 w-4" aria-hidden="true" />
              Fixed-Point Ledger
            </div>
            <p className="text-muted mt-1 text-xs leading-relaxed">
              PostgreSQL BIGINT minor units &amp; bigint arithmetic—zero floating-point drift.
            </p>
          </div>

          <div className="border-border-subtle rounded-xl border p-4">
            <div className="flex items-center gap-2 text-sm font-medium">
              <Smartphone className="text-accent h-4 w-4" aria-hidden="true" />
              Mobile-First &amp; Offline-Capable
            </div>
            <p className="text-muted mt-1 text-xs leading-relaxed">
              Designed for 360px+ viewports with TanStack Query and Dexie IndexedDB sync.
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
