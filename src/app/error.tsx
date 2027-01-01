"use client";

export default function ErrorPage() {
  return (
    <main className="mx-auto max-w-xl px-4 pt-20">
      <h1 className="text-2xl font-semibold">Something broke on this page</h1>
      <p className="mt-2 text-muted">Reload to start again. Your fuel and distance choices are saved.</p>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="mt-5 min-h-12 rounded-xl bg-accent px-5 font-semibold text-accent-ink"
      >
        Reload
      </button>
    </main>
  );
}
