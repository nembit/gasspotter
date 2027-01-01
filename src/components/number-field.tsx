"use client";
import { useId, useState } from "react";

export function NumberField({ label, value, onChange, allowZero = false }: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  allowZero?: boolean;
}) {
  const id = useId();
  const [text, setText] = useState(String(value));
  const isValid = (t: string) => t.trim() !== "" && Number(t) < 1000 && (allowZero ? Number(t) >= 0 : Number(t) > 0);
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm text-muted">{label}</label>
      <input
        id={id}
        inputMode="decimal"
        value={text}
        aria-invalid={!isValid(text)}
        onChange={(e) => {
          setText(e.target.value);
          if (isValid(e.target.value)) onChange(Number(e.target.value));
        }}
        onBlur={() => !isValid(text) && setText(String(value))}
        className="min-h-11 w-full rounded-xl border border-line bg-surface px-3 text-base tabular-nums aria-invalid:border-danger"
      />
    </div>
  );
}
