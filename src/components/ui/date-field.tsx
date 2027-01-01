"use client";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { useId, useRef, useState } from "react";
import { addDays, formatDate, monthGrid, monthName, shiftMonth } from "@/lib/dates";
import { IconButton } from "./button";
import { FIELD } from "./field";
import { placeUnder } from "./popover";

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** Calendar in the app's own style. Dates are plain "YYYY-MM-DD" strings, with no time zone. */
export function DateField({ label, value, max, onChange }: {
  label: string;
  value: string;
  /** Latest day that can be picked. */
  max: string;
  onChange: (date: string) => void;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [month, setMonth] = useState(value.slice(0, 7));

  const focusDay = (date: string) =>
    requestAnimationFrame(() => panel.current?.querySelector<HTMLElement>(`[data-date="${date}"]`)?.focus());
  const moveTo = (date: string) => {
    if (date > max) return;
    setMonth(date.slice(0, 7));
    focusDay(date);
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    const from = (document.activeElement as HTMLElement).dataset.date;
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!from || !step) return;
    e.preventDefault();
    moveTo(addDays(from, step));
  };

  return (
    <div className="min-w-0">
      <span id={`${id}-label`} className="mb-1.5 block text-sm font-medium text-muted">{label}</span>
      <button
        ref={trigger}
        type="button"
        popoverTarget={`${id}-panel`}
        aria-labelledby={`${id}-label ${id}-value`}
        className={`${FIELD} flex items-center justify-between gap-2 text-left`}
      >
        <span id={`${id}-value`} className="truncate">{formatDate(value)}</span>
        <CalendarDays className="size-5 shrink-0 text-muted" aria-hidden="true" />
      </button>
      <div
        ref={panel}
        id={`${id}-panel`}
        popover="auto"
        role="dialog"
        aria-label="Choose a date"
        onBeforeToggle={(e) => placeUnder(e, trigger.current, 392, 320)}
        onToggle={(e) => {
          if ((e.nativeEvent as ToggleEvent).newState === "open") moveTo(value);
        }}
        onKeyDown={onKeyDown}
        className="popover p-3"
      >
        <div className="flex items-center justify-between">
          <IconButton label="Previous month" variant="quiet" onClick={() => setMonth(shiftMonth(month, -1))}>
            <ChevronLeft className="size-5" aria-hidden="true" />
          </IconButton>
          <p className="font-semibold" aria-live="polite">{monthName(month)}</p>
          <IconButton label="Next month" variant="quiet" disabled={month >= max.slice(0, 7)} onClick={() => setMonth(shiftMonth(month, 1))}>
            <ChevronRight className="size-5" aria-hidden="true" />
          </IconButton>
        </div>
        <div className="mt-1 grid grid-cols-7 text-center">
          {DAY_NAMES.map((d) => <abbr key={d} title={d} className="py-1 text-sm text-muted no-underline">{d.slice(0, 2)}</abbr>)}
          {monthGrid(month).map((date, i) =>
            date === null ? (
              <span key={i} />
            ) : (
              <button
                key={date}
                type="button"
                data-date={date}
                disabled={date > max}
                aria-label={formatDate(date)}
                aria-pressed={date === value}
                onClick={() => {
                  onChange(date);
                  panel.current?.hidePopover();
                  trigger.current?.focus();
                }}
                className={`grid aspect-square place-items-center rounded-lg tabular-nums disabled:opacity-35 ${
                  date === value ? "bg-accent font-semibold text-accent-ink" : "hover:bg-control"
                }`}
              >
                {Number(date.slice(8))}
              </button>
            ),
          )}
        </div>
      </div>
    </div>
  );
}
