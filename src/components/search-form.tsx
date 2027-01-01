"use client";
import { History, LoaderCircle, LocateFixed, MapPin, Search } from "lucide-react";
import { useId, useState } from "react";
import type { Busy } from "@/lib/use-station-search";
import { usePlaces } from "@/lib/user-data";
import { Button, IconButton } from "./ui/button";
import { FIELD } from "./ui/field";

export function SearchForm({ busy, recents, onText, onDevice, onSign = false }: {
  busy: Busy | null;
  recents: string[];
  onText: (query: string) => void;
  onDevice: () => void;
  onSign?: boolean;
}) {
  const [places] = usePlaces();
  const [query, setQuery] = useState("");
  const [hint, setHint] = useState(false);
  const inputId = useId();
  const hintId = useId();
  const disabled = busy !== null;
  const shortcuts = [
    ...places.map((p) => ({ key: p.id, label: p.name, query: p.query, Icon: MapPin })),
    ...recents
      .filter((r) => !places.some((p) => p.query.toLowerCase() === r.toLowerCase()))
      .map((r) => ({ key: r, label: r, query: r, Icon: History })),
  ];

  return (
    <div className="space-y-4">
      <Button variant={onSign ? "sign" : "primary"} onClick={onDevice} disabled={disabled} className="w-full">
        {busy === "locating" ? (
          <LoaderCircle className="size-5 animate-spin" aria-hidden="true" />
        ) : (
          <LocateFixed className="size-5" aria-hidden="true" />
        )}
        {busy === "locating" ? "Finding you…" : "Use my location"}
      </Button>

      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          const text = query.trim();
          setHint(text.length < 2);
          if (text.length >= 2) onText(text);
        }}
      >
        <label htmlFor={inputId} className={`mb-1.5 block text-sm font-medium ${onSign ? "" : "text-muted"}`}>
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
            className={FIELD}
          />
          <IconButton type="submit" label="Search" variant={onSign ? "signOutline" : "secondary"} disabled={disabled}>
            <Search className="size-5" aria-hidden="true" />
          </IconButton>
        </div>
        {hint && <p id={hintId} role="alert" className="mt-1.5 text-sm font-medium">Type a ZIP code or city first</p>}
      </form>

      {shortcuts.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Your places and recent searches">
          {shortcuts.map(({ key, label, query, Icon }) => (
            <li key={key} className="max-w-full">
              <Button variant={onSign ? "signOutline" : "secondary"} disabled={disabled} onClick={() => onText(query)} className="max-w-full px-3 font-medium">
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{label}</span>
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
