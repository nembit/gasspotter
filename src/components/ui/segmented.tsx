/** A row of radio buttons styled as one control. Arrow keys work natively. */
export function Segmented<T extends string | number>({
  legend, name, options, value, onChange, hideLegend = false,
}: {
  legend: string;
  name: string;
  options: readonly { value: T; label: string; spoken?: string }[];
  value: T;
  onChange: (value: T) => void;
  hideLegend?: boolean;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className={hideLegend ? "sr-only" : "mb-1.5 text-sm font-medium text-muted"}>{legend}</legend>
      <div className="flex min-h-12 rounded-control bg-control p-1">
        {options.map((option) => (
          <label
            key={option.value}
            className="flex min-h-10 flex-1 items-center justify-center rounded-lg px-1 text-center text-[0.9375rem] font-medium text-muted transition-colors hover:text-ink has-checked:bg-control-on has-checked:font-semibold has-checked:text-ink has-checked:shadow-sm"
          >
            <input
              type="radio"
              name={name}
              className="sr-only"
              checked={option.value === value}
              onChange={() => onChange(option.value)}
              aria-label={option.spoken}
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
