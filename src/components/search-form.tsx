"use client";
import { LoaderCircle, LocateFixed, Search } from "lucide-react";
import { useId, useState } from "react";
import type { Busy } from "@/lib/use-station-search";

export function SearchForm({
  busy, recents, onText, onDevice, onSign = false,
}: {
  busy: Busy | null;
  recents: string[];
  onText: (query: string) => void;
  onDevice: () => void;
  onSign?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [hint, setHint] = useState(false);
  const inputId = useId();
  const hintId = useId();
  const disabled = busy !== null;

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={onDevice}
        disabled={disabled}
        className={`flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-4 text-base font-semibold disabled:opacity-70 ${
          onSign ? "bg-sign-ink text-sign" : "bg-accent text-accent-ink"
        }`}
      >
        {busy === "locating" ? (
          <LoaderCircle className="size-5 animate-spin" aria-hidden="true" />
        ) : (
          <LocateFixed className="size-5" aria-hidden="true" />
        )}
        {busy === "locating" ? "Finding you…" : "Use my location"}
      </button>

      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          const text = query.trim();
          setHint(text.length < 2);
          if (text.length >= 2) onText(text);
        }}
      >
        <label htmlFor={inputId} className="mb-1.5 block text-sm font-medium">
          Or enter a ZIP code or city
        </label>
        <div className="flex gap-2">
          <input
            id={inputId}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setHint(false);
            }}
            placeholder="10701 or Yonkers, NY"
            maxLength={120}
            enterKeyHint="search"
            autoComplete="postal-code"
            aria-invalid={hint}
            aria-describedby={hint ? hintId : undefined}
            className="min-h-12 w-full min-w-0 rounded-xl border border-line bg-surface px-3.5 text-base text-ink placeholder:text-muted"
          />
          <button
            type="submit"
            disabled={disabled}
            aria-label="Search"
            className={`grid size-12 shrink-0 place-items-center rounded-xl disabled:opacity-70 ${
              onSign ? "border-2 border-sign-ink" : "bg-control text-ink"
            }`}
          >
            <Search className="size-5" aria-hidden="true" />
          </button>
        </div>
        {hint && (
          <p id={hintId} role="alert" className="mt-1.5 text-sm font-medium">
            Type a ZIP code or city first.
          </p>
        )}
      </form>

      {recents.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 text-sm">
          <span className={onSign ? "" : "text-muted"}>Recent</span>
          {recents.map((recent) => (
            <button
              key={recent}
              type="button"
              disabled={disabled}
              onClick={() => onText(recent)}
              className="min-h-11 max-w-48 truncate font-medium underline underline-offset-4"
            >
              {recent}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
