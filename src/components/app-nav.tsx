import { Calculator, Map as MapIcon, ReceiptText, Settings } from "lucide-react";
import { LogoMark } from "./logo-mark";

export const VIEWS = ["map", "log", "tools", "settings"] as const;
export type View = (typeof VIEWS)[number];

const ITEMS = [
  { view: "map", label: "Map", Icon: MapIcon },
  { view: "log", label: "Fill-ups", Icon: ReceiptText },
  { view: "tools", label: "Tools", Icon: Calculator },
  { view: "settings", label: "Settings", Icon: Settings },
] as const;

/** Bottom bar on phones, left rail on large screens. */
export function AppNav({ view, onView }: { view: View; onView: (view: View) => void }) {
  return (
    <nav
      aria-label="Main"
      className="z-30 flex shrink-0 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:w-22 lg:flex-col lg:gap-1 lg:border-t-0 lg:border-r lg:px-2 lg:py-5"
    >
      <LogoMark className="mx-auto mb-4 size-10 max-lg:hidden" />
      {ITEMS.map(({ view: item, label, Icon }) => (
        <button
          key={item}
          type="button"
          aria-current={view === item ? "page" : undefined}
          onClick={() => onView(item)}
          className={`flex min-h-15 flex-1 flex-col items-center justify-center gap-1 text-sm transition-colors lg:flex-none lg:rounded-control lg:py-2 ${
            view === item ? "font-semibold text-accent lg:bg-control" : "font-medium text-muted hover:text-ink"
          }`}
        >
          <Icon className="size-5" aria-hidden="true" />
          {label}
        </button>
      ))}
    </nav>
  );
}
