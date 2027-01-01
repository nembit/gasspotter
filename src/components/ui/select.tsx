"use client";
import { Check, ChevronDown } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { FIELD } from "./field";
import { placeUnder } from "./popover";

/** Dropdown drawn by the app, so it looks the same in every browser. */
export function Select<T extends string>({ label, hideLabel = false, options, value, onChange, className = "" }: {
  label: string;
  hideLabel?: boolean;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const typed = useRef({ text: "", at: 0 });

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => !list.current?.contains(e.target as Node) && list.current?.hidePopover();
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  const items = () => [...list.current!.querySelectorAll<HTMLElement>("[role=option]")];
  const onKeyDown = (e: React.KeyboardEvent) => {
    const all = items();
    const at = all.indexOf(document.activeElement as HTMLElement);
    let next: HTMLElement | undefined;
    if (e.key === "ArrowDown") next = all[Math.min(at + 1, all.length - 1)];
    else if (e.key === "ArrowUp") next = all[Math.max(at - 1, 0)];
    else if (e.key === "Home") next = all[0];
    else if (e.key === "End") next = all.at(-1);
    else if (e.key === "Tab") return list.current?.hidePopover();
    else if (e.key.length === 1 && e.key !== " ") {
      const t = typed.current;
      t.text = (e.timeStamp - t.at < 600 ? t.text : "") + e.key.toLowerCase();
      t.at = e.timeStamp;
      next = all.find((o) => o.textContent!.toLowerCase().startsWith(t.text));
    } else return;
    e.preventDefault();
    next?.focus();
  };

  return (
    <div className={`min-w-0 ${className}`}>
      <span id={`${id}-label`} className={hideLabel ? "sr-only" : "mb-1.5 block text-sm font-medium text-muted"}>{label}</span>
      <button
        ref={trigger}
        type="button"
        popoverTarget={`${id}-list`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-labelledby={`${id}-label ${id}-value`}
        onKeyDown={(e) => {
          if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
          e.preventDefault();
          list.current?.showPopover();
        }}
        className={`${FIELD} flex items-center justify-between gap-2 text-left`}
      >
        <span id={`${id}-value`} className="truncate">{options.find((o) => o.value === value)?.label}</span>
        <ChevronDown className={`size-5 shrink-0 text-muted transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
      <div
        ref={list}
        id={`${id}-list`}
        popover="auto"
        role="listbox"
        aria-labelledby={`${id}-label`}
        onBeforeToggle={(e) => placeUnder(e, trigger.current, options.length * 44 + 16)}
        onToggle={(e) => {
          const isOpen = (e.nativeEvent as ToggleEvent).newState === "open";
          setOpen(isOpen);
          if (isOpen) (items().find((o) => o.ariaSelected === "true") ?? items()[0])?.focus();
        }}
        onKeyDown={onKeyDown}
        className="popover p-1"
      >
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="option"
            aria-selected={o.value === value}
            tabIndex={-1}
            onClick={() => {
              onChange(o.value);
              list.current?.hidePopover();
              trigger.current?.focus();
            }}
            className="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg px-3 text-left hover:bg-control focus:bg-control focus:outline-none aria-selected:font-semibold"
          >
            <span className="truncate">{o.label}</span>
            {o.value === value && <Check className="size-4.5 shrink-0 text-accent" aria-hidden="true" />}
          </button>
        ))}
      </div>
    </div>
  );
}
