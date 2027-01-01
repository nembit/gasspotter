"use client";
import { useCallback, useSyncExternalStore } from "react";

const listeners = new Set<() => void>();
const memory = new Map<string, { raw: string | null; value: unknown }>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/**
 * State kept in this browser's localStorage. `parse` turns whatever was stored
 * into a valid value. `parse` and `fallback` must be module-level constants.
 */
export function useStoredState<T>(key: string, fallback: T, parse: (raw: unknown) => T) {
  const read = (): T => {
    let raw: string | null;
    try {
      raw = localStorage.getItem(key);
    } catch {
      return (memory.get(key)?.value as T) ?? fallback; // storage blocked
    }
    const cached = memory.get(key);
    if (cached && cached.raw === raw) return cached.value as T;
    let value = fallback;
    if (raw !== null) {
      try {
        value = parse(JSON.parse(raw));
      } catch {
        // Corrupt entry: use the fallback.
      }
    }
    memory.set(key, { raw, value });
    return value;
  };
  const value = useSyncExternalStore(subscribe, read, () => fallback);

  const set = useCallback(
    (next: T) => {
      const raw = JSON.stringify(next);
      memory.set(key, { raw, value: next });
      try {
        localStorage.setItem(key, raw);
      } catch {
        // Keeps working for this visit from memory.
      }
      listeners.forEach((l) => l());
    },
    [key],
  );
  return [value, set] as const;
}

/** Replaces stored entries directly, for restoring a backup. Null removes one. */
export function writeStored(entries: [string, string | null][]): boolean {
  try {
    for (const [key, raw] of entries) {
      if (raw === null) localStorage.removeItem(key);
      else localStorage.setItem(key, raw);
    }
    return true;
  } catch {
    return false;
  } finally {
    listeners.forEach((l) => l());
  }
}
