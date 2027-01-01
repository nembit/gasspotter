"use client";
import { useEffect } from "react";
import { withBase } from "./base-path";

/** Registers public/sw.js, which keeps a copy of the app itself for opening offline. */
export function useOfflineCopy() {
  useEffect(() => {
    // Not in development, where file contents change without their names changing.
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    void navigator.serviceWorker
      .register(withBase("/sw.js"))
      .then(() => navigator.serviceWorker.ready)
      .then(({ active }) => active?.postMessage({ files: performance.getEntriesByType("resource").map((e) => e.name) }))
      .catch(() => undefined); // The app works the same without it.
  }, []);
}
