"use client";
import { useEffect, useRef, useSyncExternalStore } from "react";

interface Toast {
  id: number;
  message: string;
  action?: { label: string; run: () => void };
}

let current: Toast | null = null;
let nextId = 1;
const listeners = new Set<() => void>();
const emit = (next: Toast | null) => {
  current = next;
  listeners.forEach((l) => l());
};

/** Short confirmation at the bottom of the screen, optionally with one action such as Undo. */
export const toast = (message: string, action?: Toast["action"]) => emit({ id: nextId++, message, action });

export function Toaster() {
  const shown = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
    () => null,
  );
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = box.current!;
    if (!shown) return;
    element.showPopover(); // top layer, so it also shows above an open dialog
    const timer = setTimeout(() => emit(null), shown.action ? 7000 : 3500);
    return () => {
      clearTimeout(timer);
      if (element.matches(":popover-open")) element.hidePopover();
    };
  }, [shown]);
  return (
    <div
      ref={box}
      popover="manual"
      role="status"
      className="toast items-center gap-3 rounded-control bg-ink py-1.5 pr-2 pl-4 font-medium text-page shadow-lg open:flex"
    >
      <span className="py-2 pr-2">{shown?.message}</span>
      {shown?.action && (
        <button
          type="button"
          onClick={() => {
            shown.action!.run();
            emit(current === shown ? null : current);
          }}
          className="min-h-11 rounded-lg px-3 font-semibold underline underline-offset-4"
        >
          {shown.action.label}
        </button>
      )}
    </div>
  );
}
