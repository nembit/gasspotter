"use client";
import { useId, useState, type ComponentProps, type ReactNode } from "react";
import { formatPrice } from "@/lib/price";
import { parseReportedPrice } from "@/lib/reports";

/** Shared by every control that looks like a field: inputs, dropdowns and the date picker. */
export const FIELD =
  "min-h-12 w-full min-w-0 rounded-control border border-line bg-surface px-3.5 text-base text-ink transition-colors placeholder:text-muted hover:border-muted focus:border-accent aria-invalid:border-danger";

export function FieldLabel({ children, ...props }: ComponentProps<"label">) {
  return <label {...props} className="mb-1.5 block text-sm font-medium text-muted">{children}</label>;
}

export function TextField({ label, unit, hint, error, className = "", ...props }: ComponentProps<"input"> & {
  label: string;
  /** Short text inside the field, such as "gal". A dollar sign goes in front, others behind. */
  unit?: string;
  hint?: ReactNode;
  error?: string | null;
}) {
  const id = useId();
  const noteId = `${id}-note`;
  return (
    <div className={`min-w-0 ${className}`}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <div className="relative">
        <input
          autoComplete="off"
          {...props}
          id={id}
          aria-invalid={Boolean(error) || props["aria-invalid"]}
          aria-describedby={error || hint ? noteId : undefined}
          className={`${FIELD} ${unit === "$" ? "pl-8" : unit ? "pr-12" : ""}`}
        />
        {unit && <span className={`pointer-events-none absolute inset-y-0 flex items-center text-muted ${unit === "$" ? "left-3.5" : "right-3.5 text-sm"}`}>{unit}</span>}
      </div>
      {(error || hint) && (
        <p id={noteId} role={error ? "alert" : undefined} className={`mt-1.5 text-sm ${error ? "font-medium text-danger" : "text-muted"}`}>
          {error || hint}
        </p>
      )}
    </div>
  );
}

/** Keeps what is typed while only passing on valid numbers, and follows outside changes. */
export function NumberField({ value, onChange, allowZero = false, max = 1000, ...props }: Omit<ComponentProps<typeof TextField>, "value" | "onChange" | "max"> & {
  value: number;
  onChange: (value: number) => void;
  allowZero?: boolean;
  max?: number;
}) {
  const [text, setText] = useState(String(value));
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    if (Number(text) !== value) setText(String(value));
  }
  const isValid = (t: string) => t.trim() !== "" && Number(t) < max && (allowZero ? Number(t) >= 0 : Number(t) > 0);
  return (
    <TextField
      {...props}
      inputMode="decimal"
      value={text}
      aria-invalid={!isValid(text)}
      onChange={(e) => {
        setText(e.target.value);
        if (isValid(e.target.value)) onChange(Number(e.target.value));
      }}
      onBlur={() => !isValid(text) && setText(String(value))}
    />
  );
}

/** A price per gallon, typed the way signs show it. Null while empty or unreadable. */
export function PriceField({ value, onChange, ...props }: Omit<ComponentProps<typeof TextField>, "value" | "onChange"> & {
  value: number | null;
  onChange: (mills: number | null) => void;
}) {
  const show = (mills: number | null) => (mills === null ? "" : formatPrice(mills).slice(1));
  const [text, setText] = useState(show(value));
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    if (parseReportedPrice(text) !== value) setText(show(value));
  }
  return (
    <TextField
      placeholder="3.19"
      unit="$"
      maxLength={7}
      {...props}
      inputMode="decimal"
      value={text}
      onChange={(e) => {
        const mills = parseReportedPrice(e.target.value);
        setText(e.target.value);
        setSeen(mills);
        onChange(mills);
      }}
      onBlur={() => value !== null && setText(show(value))}
    />
  );
}

export function TextArea({ label, ...props }: ComponentProps<"textarea"> & { label: string }) {
  const id = useId();
  return (
    <div>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <textarea rows={2} {...props} id={id} className={`${FIELD} field-sizing-content resize-none py-3`} />
    </div>
  );
}

export function Switch({ label, hint, checked, onChange }: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  const id = useId();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={id}
      aria-describedby={hint ? `${id}-hint` : undefined}
      onClick={() => onChange(!checked)}
      className="flex min-h-12 w-full items-center justify-between gap-4 rounded-control py-1.5 text-left"
    >
      <span>
        <span id={id} className="block font-medium">{label}</span>
        {hint && <span id={`${id}-hint`} className="block text-sm text-muted">{hint}</span>}
      </span>
      <span aria-hidden="true" className={`flex h-7 w-12 shrink-0 rounded-full p-1 transition-colors ${checked ? "bg-accent" : "bg-muted/50"}`}>
        <span className={`size-5 rounded-full shadow-sm transition-transform ${checked ? "translate-x-5 bg-accent-ink" : "bg-white"}`} />
      </span>
    </button>
  );
}
