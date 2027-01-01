"use client";
import { Button } from "@/components/ui/button";

export default function ErrorPage() {
  return (
    <main className="mx-auto max-w-xl px-4 pt-20">
      <h1 className="text-2xl font-semibold">Something broke on this page</h1>
      <p className="mt-2 text-muted">Reload to start again. Your choices and fill-ups are saved.</p>
      <Button variant="primary" className="mt-5" onClick={() => window.location.reload()}>Reload</Button>
    </main>
  );
}
