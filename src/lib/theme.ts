"use client";
import { useEffect, useSyncExternalStore } from "react";
import { theme as colors } from "@/config/brand";
import type { Theme } from "./settings";
import { DARK } from "./theme-script";

/** Applies the chosen theme and returns whether it is dark right now. */
export function useTheme(choice: Theme): boolean {
  const systemDark = useSyncExternalStore(
    (changed) => {
      const query = window.matchMedia(DARK);
      query.addEventListener("change", changed);
      return () => query.removeEventListener("change", changed);
    },
    () => window.matchMedia(DARK).matches,
    () => false,
  );
  const dark = choice === "system" ? systemDark : choice === "dark";
  useEffect(() => {
    const name = dark ? "dark" : "light";
    document.documentElement.dataset.theme = name;
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", colors[name].page));
  }, [dark]);
  return dark;
}
