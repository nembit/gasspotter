import type { SyntheticEvent } from "react";

/**
 * Places a native popover under its trigger, or above it when there is more room there.
 * Popovers sit in the browser's top layer, so a scrolling dialog can't clip them.
 * Call from onBeforeToggle.
 */
export function placeUnder(event: SyntheticEvent<HTMLElement>, trigger: HTMLElement | null, panelHeight: number, panelWidth?: number) {
  if ((event.nativeEvent as ToggleEvent).newState !== "open" || !trigger) return;
  const box = trigger.getBoundingClientRect();
  const below = window.innerHeight - box.bottom - 12;
  const above = box.top - 12;
  const up = below < panelHeight && above > below;
  const width = panelWidth ?? box.width;
  const { style } = event.currentTarget;
  style.left = `${Math.max(8, Math.min(box.left, window.innerWidth - width - 8))}px`;
  style.width = `${width}px`;
  style.top = up ? "auto" : `${box.bottom + 4}px`;
  style.bottom = up ? `${window.innerHeight - box.top + 4}px` : "auto";
  style.maxHeight = `${Math.max(up ? above : below, 160)}px`;
}
