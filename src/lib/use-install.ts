"use client";
import { useSyncExternalStore } from "react";

/** Chrome and Edge only. Not in TypeScript's own types yet. */
interface InstallPrompt extends Event {
  prompt: () => Promise<unknown>;
}

let saved: InstallPrompt | null = null;
const listeners = new Set<() => void>();
const set = (next: InstallPrompt | null) => {
  saved = next;
  listeners.forEach((l) => l());
};

// The browser offers this once, soon after the page loads, so it is kept until Settings is opened.
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    set(e as InstallPrompt);
  });
  window.addEventListener("appinstalled", () => set(null));
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
/** iPhones have no install button for websites, only a step in the Share menu. */
const isIphone = () => /iPhone|iPad/.test(navigator.userAgent) && !window.matchMedia("(display-mode: standalone)").matches;

/** How this device can put the app on its home screen, if it can. */
export function useInstall(): { kind: "button"; install: () => void } | { kind: "iphone" } | null {
  const prompt = useSyncExternalStore(subscribe, () => saved, () => null);
  const iphone = useSyncExternalStore(subscribe, isIphone, () => false);
  if (prompt) {
    return {
      kind: "button",
      install: () => {
        void prompt.prompt();
        set(null); // each prompt works once
      },
    };
  }
  return iphone ? { kind: "iphone" } : null;
}
