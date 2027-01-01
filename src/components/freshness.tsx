import { CircleCheck, CircleHelp, Clock, TriangleAlert } from "lucide-react";
import { getFreshness, type FreshnessLevel } from "@/lib/freshness";

const ICONS = { recent: CircleCheck, aging: Clock, outdated: TriangleAlert, unknown: CircleHelp };
const COLORS: Record<FreshnessLevel, string> = {
  recent: "text-accent",
  aging: "text-muted",
  outdated: "text-warn",
  unknown: "text-warn",
};

export function Freshness({ observedAt, now, onSign = false }: { observedAt: string | null; now: number; onSign?: boolean }) {
  const { level, label } = getFreshness(observedAt, now);
  const Icon = ICONS[level];
  return (
    <span className={`inline-flex items-center gap-1 ${onSign ? "" : COLORS[level]}`}>
      <Icon className="size-3.5 shrink-0" aria-hidden="true" />
      {label}
    </span>
  );
}
