import { addDays, daysBetween, isDate, shiftMonth } from "./dates";
import { isPlausiblePrice } from "./reports";
import { FUEL_GRADES, GRADE_LABELS, type FuelGrade } from "./types";

/** One visit to the pump, as entered by the driver. */
export interface FillUp {
  id: string;
  vehicleId: string | null;
  date: string;
  gallons: number;
  priceMills: number;
  grade: FuelGrade;
  odometer: number | null;
  /** Filled to the top. MPG can only be measured between full tanks. */
  full: boolean;
  place: string;
}

export const NO_FILL_UPS: FillUp[] = [];

export function parseFillUps(raw: unknown): FillUp[] {
  return (Array.isArray(raw) ? raw : []).flatMap((v): FillUp[] => {
    const r = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
    const grade = FUEL_GRADES.find((g) => g === r.grade);
    if (typeof r.id !== "string" || !isDate(r.date) || !grade) return [];
    if (typeof r.gallons !== "number" || !(r.gallons > 0 && r.gallons < 1000)) return [];
    if (typeof r.priceMills !== "number" || !isPlausiblePrice(r.priceMills)) return [];
    return [{
      id: r.id, date: r.date, grade, gallons: r.gallons, priceMills: r.priceMills,
      vehicleId: typeof r.vehicleId === "string" ? r.vehicleId : null,
      odometer: typeof r.odometer === "number" && r.odometer > 0 ? r.odometer : null,
      full: r.full !== false,
      place: typeof r.place === "string" ? r.place.slice(0, 80) : "",
    }];
  });
}

export const costOf = (f: FillUp) => Math.round(f.gallons * f.priceMills);
export const newestFirst = (list: FillUp[]) =>
  [...list].sort((a, b) => b.date.localeCompare(a.date) || (b.odometer ?? 0) - (a.odometer ?? 0));

interface Leg { id: string; miles: number; gallons: number; cost: number }

/**
 * Distance and fuel between one full tank and the next, per vehicle. Partial fills in
 * between count toward the fuel. A pair whose odometer doesn't go up is skipped.
 */
function legs(list: FillUp[]): Leg[] {
  const found: Leg[] = [];
  const open = new Map<string | null, { odometer: number; gallons: number; cost: number }>();
  for (const f of newestFirst(list).reverse()) {
    const since = open.get(f.vehicleId);
    if (since) {
      since.gallons += f.gallons;
      since.cost += costOf(f);
    }
    if (!f.full || f.odometer === null) continue;
    if (since && f.odometer > since.odometer) {
      found.push({ id: f.id, miles: f.odometer - since.odometer, gallons: since.gallons, cost: since.cost });
    }
    open.set(f.vehicleId, { odometer: f.odometer, gallons: 0, cost: 0 });
  }
  return found;
}

export interface FillUpStats {
  /** Spending in mills for the last six months, oldest first. */
  months: { month: string; spent: number }[];
  averagePriceMills: number | null;
  mpg: number | null;
  costPerMileMills: number | null;
  /** MPG measured at each full tank. */
  mpgById: Map<string, number>;
  latestOdometer: number | null;
  /** Based on the usual gap between fill-ups. Needs three of them. */
  nextExpected: string | null;
}

export function fillUpStats(list: FillUp[], today: string): FillUpStats {
  const thisMonth = today.slice(0, 7);
  const months = [-5, -4, -3, -2, -1, 0].map((by) => {
    const month = shiftMonth(thisMonth, by);
    return { month, spent: list.filter((f) => f.date.startsWith(month)).reduce((sum, f) => sum + costOf(f), 0) };
  });
  const total = <T,>(items: T[], pick: (item: T) => number) => items.reduce((sum, item) => sum + pick(item), 0);
  const gallons = total(list, (f) => f.gallons);
  const measured = legs(list);
  const miles = total(measured, (l) => l.miles);
  const sorted = newestFirst(list);
  const recent = sorted.slice(0, 8);
  const gap = recent.length >= 3 ? daysBetween(recent.at(-1)!.date, recent[0].date) / (recent.length - 1) : 0;
  return {
    months,
    averagePriceMills: gallons > 0 ? Math.round(total(list, costOf) / gallons) : null,
    mpg: miles > 0 ? miles / total(measured, (l) => l.gallons) : null,
    costPerMileMills: miles > 0 ? total(measured, (l) => l.cost) / miles : null,
    mpgById: new Map(measured.map((l) => [l.id, l.miles / l.gallons])),
    latestOdometer: list.reduce<number | null>((max, f) => (f.odometer !== null && f.odometer > (max ?? 0) ? f.odometer : max), null),
    nextExpected: gap >= 1 ? addDays(recent[0].date, Math.round(gap)) : null,
  };
}

export interface TrendPoint { id: string; date: string; value: number }

/** Price paid each time, oldest first. Only the fuel bought most, since grades can't be compared. */
export function priceTrend(list: FillUp[]): { grade: FuelGrade; points: TrendPoint[] } | null {
  const grade = [...FUEL_GRADES].sort((a, b) => list.filter((f) => f.grade === b).length - list.filter((f) => f.grade === a).length)[0];
  const points = newestFirst(list).reverse().filter((f) => f.grade === grade).map((f) => ({ id: f.id, date: f.date, value: f.priceMills }));
  return points.length >= 2 ? { grade, points } : null;
}

export function mpgTrend(list: FillUp[], stats: FillUpStats): TrendPoint[] {
  return newestFirst(list).reverse().flatMap((f) => {
    const value = stats.mpgById.get(f.id);
    return value === undefined ? [] : [{ id: f.id, date: f.date, value }];
  });
}

/** How far the last tank's MPG fell below the ones before, as a percentage. Null unless it is a clear drop. */
export function mpgDrop(points: TrendPoint[]): number | null {
  const before = points.slice(-7, -1);
  if (before.length < 3) return null;
  const usual = before.reduce((sum, p) => sum + p.value, 0) / before.length;
  const drop = Math.round((1 - points.at(-1)!.value / usual) * 100);
  return drop >= 15 ? drop : null;
}

/** Opens in any spreadsheet. Text that could run as a formula there is made harmless. */
export function toCsv(list: FillUp[], vehicleName: (id: string | null) => string): string {
  const cell = (v: string | number) => {
    const text = typeof v === "string" && /^[=+\-@\t\r]/.test(v) ? `'${v}` : String(v);
    return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  const rows = newestFirst(list).map((f) => [
    f.date, vehicleName(f.vehicleId), f.place, GRADE_LABELS[f.grade], f.gallons, (f.priceMills / 1000).toFixed(3),
    (costOf(f) / 1000).toFixed(2), f.odometer ?? "", f.full ? "Yes" : "No",
  ]);
  return [["Date", "Vehicle", "Place", "Fuel", "Gallons", "Price per gallon", "Total", "Odometer", "Full tank"], ...rows]
    .map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n";
}
