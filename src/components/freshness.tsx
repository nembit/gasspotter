import { CircleCheck, CircleHelp, Clock, TriangleAlert } from "lucide-react";
import { getFreshness, type FreshnessLevel } from "@/lib/freshness";

const ICONS = { recent: CircleCheck, aging: Clock, outdated: TriangleAlert, unknown: CircleHelp };
const COLORS: Record<FreshnessLevel, string> = {
  recent: "text-accent",
  aging: "text-muted",
  outdated: "text-warn",
  unknown: "text-warn",
};

export function Freshness({ observedAt, now, onSign = false, short = false }: {
  observedAt: string | null;
  now: number;
  onSign?: boolean;
  /** Drops the word "Updated" where space is tight. */
  short?: boolean;
}) {
  const { level, label } = getFreshness(observedAt, now);
  const Icon = ICONS[level];
  return (
    <span className={`inline-flex items-center gap-1 ${onSign ? "" : COLORS[level]}`}>
      <Icon className="size-3.5 shrink-0" aria-hidden="true" />
      {short && label.startsWith("Updated ") ? (
        <span>
          <span className="sr-only">Updated </span>
          {label.slice("Updated ".length)}
        </span>
      ) : (
        label
      )}
    </span>
  );
}
