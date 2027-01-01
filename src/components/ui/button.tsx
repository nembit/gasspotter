import type { ComponentProps } from "react";

const VARIANTS = {
  primary: "bg-accent text-accent-ink hover:bg-accent/90",
  secondary: "bg-control text-ink hover:bg-control-hover",
  quiet: "text-accent hover:bg-control",
  danger: "bg-control text-danger hover:bg-control-hover",
  sign: "bg-sign-ink text-sign hover:bg-sign-ink/90",
  signOutline: "text-sign-ink ring-2 ring-sign-ink ring-inset hover:bg-sign-ink/10",
};
export type ButtonVariant = keyof typeof VARIANTS;

const BASE =
  "inline-flex items-center justify-center gap-2 rounded-control font-semibold transition-[background-color,transform] active:scale-[0.98] disabled:pointer-events-none disabled:opacity-60";

/** The one place button looks are defined. Links that act as buttons use it too. */
export const buttonStyle = (variant: ButtonVariant = "secondary", className = "") =>
  `${BASE} min-h-12 px-4 text-center ${VARIANTS[variant]} ${className}`;

export function Button({ variant, className, ...props }: ComponentProps<"button"> & { variant?: ButtonVariant }) {
  return <button type="button" {...props} className={buttonStyle(variant, className)} />;
}

/** Square button holding only an icon, so it always needs a label. */
export function IconButton({ label, variant = "secondary", className = "", ...props }: ComponentProps<"button"> & {
  label: string;
  variant?: ButtonVariant;
}) {
  return <button type="button" aria-label={label} title={label} {...props} className={`${BASE} size-12 shrink-0 ${VARIANTS[variant]} ${className}`} />;
}

/** Small on/off button for filters and selections. */
export function Chip({ on = false, className = "", ...props }: ComponentProps<"button"> & { on?: boolean }) {
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex min-h-11 items-center gap-2 rounded-control px-3.5 font-medium transition-colors ${
        on ? "bg-accent text-accent-ink" : "bg-control hover:bg-control-hover"
      } ${className}`}
    />
  );
}
