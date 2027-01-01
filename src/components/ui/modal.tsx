"use client";
import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { IconButton } from "./button";

/** Every dialog in the app: a bottom sheet on phones, a centered panel from tablet up. */
export function Modal({ title, subtitle, actions, footer, wide = false, onClose, children }: {
  title: string;
  subtitle?: ReactNode;
  /** Extra buttons beside Close. */
  actions?: ReactNode;
  /** Stays visible below the scrolling part. */
  footer?: ReactNode;
  wide?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current!;
    const opener = document.activeElement as HTMLElement | null;
    dialog.showModal();
    return () => {
      dialog.close();
      // React has already detached the dialog, so the browser can't do this itself.
      opener?.focus({ preventScroll: true });
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        if (e.target !== ref.current) return;
        e.preventDefault();
        onClose();
      }}
      onMouseDown={(e) => e.target === ref.current && onClose()}
      className={`sheet flex-col overflow-hidden bg-surface text-ink open:flex ${wide ? "sheet-wide" : ""}`}
    >
      <header className="flex shrink-0 items-start justify-between gap-3 px-5 pt-5 pb-3 sm:px-6">
        <div className="min-w-0 self-center">
          <h2 id={titleId} className="text-xl leading-snug font-semibold">{title}</h2>
          {subtitle && <p className="text-muted">{subtitle}</p>}
        </div>
        <div className="flex shrink-0 gap-2">
          {actions}
          <IconButton label="Close" onClick={onClose}>
            <X className="size-5" aria-hidden="true" />
          </IconButton>
        </div>
      </header>
      <div className={`min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-1 sm:px-6 ${footer ? "pb-5" : "pb-[max(1.5rem,env(safe-area-inset-bottom))]"}`}>
        {children}
      </div>
      {footer && (
        <footer className="flex shrink-0 gap-2 border-t border-line px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6">{footer}</footer>
      )}
    </dialog>
  );
}
