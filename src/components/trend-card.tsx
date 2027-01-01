"use client";
import { TriangleAlert } from "lucide-react";
import { useState } from "react";
import { formatDate } from "@/lib/dates";
import { mpgDrop, mpgTrend, priceTrend, type FillUp, type FillUpStats, type TrendPoint } from "@/lib/fill-ups";
import { formatPrice } from "@/lib/price";
import { GRADE_LABELS } from "@/lib/types";
import { Card } from "./ui/card";
import { Segmented } from "./ui/segmented";

const OPTIONS = [{ value: "price", label: "Price paid" }, { value: "mpg", label: "MPG" }] as const;
const MOST_POINTS = 24;

/** Price paid or MPG over time. `oneCar` is false when the list mixes vehicles, where MPG would mean nothing. */
export function TrendCard({ fillUps, stats, oneCar }: { fillUps: FillUp[]; stats: FillUpStats; oneCar: boolean }) {
  const [shown, setShown] = useState<"price" | "mpg">("price");
  const prices = priceTrend(fillUps);
  const mpg = oneCar ? mpgTrend(fillUps, stats) : [];
  const drop = mpgDrop(mpg);
  if (!prices && mpg.length < 2) return null;
  const metric = !prices ? "mpg" : mpg.length < 2 ? "price" : shown;
  const format = metric === "price" ? formatPrice : (v: number) => `${v.toFixed(1)} MPG`;
  return (
    <Card title={metric === "price" ? `${GRADE_LABELS[prices!.grade]} price you paid` : "Your MPG"}>
      {prices && mpg.length >= 2 && (
        <div className="mb-4"><Segmented legend="Show" hideLegend name="trend" options={OPTIONS} value={metric} onChange={setShown} /></div>
      )}
      <LineChart points={(metric === "price" ? prices!.points : mpg).slice(-MOST_POINTS)} format={format} />
      {drop !== null && (
        <p className="mt-4 flex items-start gap-2 border-t border-line pt-4 text-sm">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warn" aria-hidden="true" />
          Your last tank got {drop}% fewer miles per gallon than usual. Cold weather and short trips can do that, and so can low tire pressure.
        </p>
      )}
    </Card>
  );
}

const WIDTH = 400;
const HEIGHT = 120;

/** One line. Move along it, or use the arrow keys, to read each point. */
function LineChart({ points, format }: { points: TrendPoint[]; format: (value: number) => string }) {
  const [picked, setPicked] = useState<number | null>(null);
  const values = points.map((p) => p.value);
  const [low, high] = [Math.min(...values), Math.max(...values)];
  const x = (i: number) => (i / (points.length - 1)) * 100;
  const y = (v: number) => (high === low ? 50 : 8 + ((high - v) / (high - low)) * 84);
  const last = points.length - 1;
  const at = Math.min(picked ?? last, last);
  const point = points[at];
  return (
    <div>
      <p className="flex items-baseline justify-between gap-3" aria-live="polite">
        <span className="font-sign text-[1.75rem] leading-none font-bold tabular-nums">{format(point.value)}</span>
        <span className="text-sm text-muted">{formatDate(point.date)}</span>
      </p>
      <div
        role="slider"
        tabIndex={0}
        aria-label="Fill-up shown"
        aria-valuemin={1}
        aria-valuemax={points.length}
        aria-valuenow={at + 1}
        aria-valuetext={`${formatDate(point.date)}, ${format(point.value)}`}
        className="relative mt-4 h-30 touch-pan-y rounded-lg"
        onPointerMove={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          setPicked(Math.max(0, Math.min(last, Math.round(((e.clientX - box.left) / box.width) * last))));
        }}
        onPointerLeave={() => setPicked(null)}
        onKeyDown={(e) => {
          const next = { ArrowLeft: at - 1, ArrowDown: at - 1, ArrowRight: at + 1, ArrowUp: at + 1, Home: 0, End: last }[e.key];
          if (next === undefined) return;
          e.preventDefault();
          setPicked(Math.max(0, Math.min(last, next)));
        }}
      >
        <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible" aria-hidden="true">
          {[low, high].map((v, i) => (
            <line key={i} x1="0" x2={WIDTH} y1={(y(v) / 100) * HEIGHT} y2={(y(v) / 100) * HEIGHT} className="stroke-line" vectorEffect="non-scaling-stroke" />
          ))}
          <polyline
            points={points.map((p, i) => `${(x(i) / 100) * WIDTH},${(y(p.value) / 100) * HEIGHT}`).join(" ")}
            fill="none"
            strokeWidth="2"
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
            className="stroke-accent"
          />
        </svg>
        <span aria-hidden="true" className={`absolute inset-y-0 w-px -translate-x-1/2 bg-muted ${picked === null ? "opacity-0" : ""}`} style={{ left: `${x(at)}%` }} />
        <span aria-hidden="true" className="absolute size-3 -translate-1/2 rounded-full bg-accent ring-2 ring-surface" style={{ left: `${x(at)}%`, top: `${y(point.value)}%` }} />
      </div>
      <p className="mt-2 flex justify-between text-sm text-muted tabular-nums">
        <span>Lowest {format(low)}</span>
        <span>Highest {format(high)}</span>
      </p>
    </div>
  );
}
