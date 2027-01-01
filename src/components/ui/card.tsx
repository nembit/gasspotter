import type { ReactNode } from "react";

export const CARD = "rounded-card border border-line bg-surface";

export function Card({ title, hint, action, className = "", children }: {
  title: string;
  hint?: ReactNode;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={`${CARD} p-5 ${className}`}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg leading-tight font-semibold">{title}</h2>
          {hint && <p className="mt-1 text-sm text-muted">{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Label over a figure. */
export function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="font-sign text-[1.75rem] leading-tight font-bold tabular-nums">{value}</dd>
      {note && <dd className="text-sm text-muted">{note}</dd>}
    </div>
  );
}

/** A screen other than the map. */
export function Page({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <main className="absolute inset-0 z-40 overflow-y-auto bg-page">
      <div className="mx-auto max-w-5xl px-4 pt-5 pb-10 lg:px-8 lg:pt-8">
        <div className="mb-5 flex min-h-12 items-center justify-between gap-3">
          <h1 className="font-sign text-4xl leading-none font-bold">{title}</h1>
          {action}
        </div>
        {children}
      </div>
    </main>
  );
}
