import { isDate } from "./dates";

export const EXPENSE_KINDS = ["service", "insurance", "registration", "parking", "tolls", "wash", "other"] as const;
export type ExpenseKind = (typeof EXPENSE_KINDS)[number];
export const EXPENSE_NAMES: Record<ExpenseKind, string> = {
  service: "Service and repairs", insurance: "Insurance", registration: "Registration", parking: "Parking",
  tolls: "Tolls", wash: "Car wash", other: "Other",
};

/** A car cost that isn't fuel. */
export interface Expense {
  id: string;
  vehicleId: string | null;
  date: string;
  kind: ExpenseKind;
  /** Thousandths of a dollar, like every amount in the app. */
  amountMills: number;
  note: string;
}

export const NO_EXPENSES: Expense[] = [];

export function parseExpenses(raw: unknown): Expense[] {
  return (Array.isArray(raw) ? raw : []).flatMap((v): Expense[] => {
    const r = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
    const kind = EXPENSE_KINDS.find((k) => k === r.kind);
    if (typeof r.id !== "string" || !isDate(r.date) || !kind) return [];
    if (typeof r.amountMills !== "number" || !(r.amountMills > 0 && r.amountMills < 1e9)) return [];
    return [{
      id: r.id, date: r.date, kind, amountMills: Math.round(r.amountMills),
      vehicleId: typeof r.vehicleId === "string" ? r.vehicleId : null,
      note: typeof r.note === "string" ? r.note.slice(0, 80) : "",
    }];
  });
}

/** What the car cost after a given day, biggest first. Fuel is passed in because it lives in the fill-up log. */
export function costsSince(expenses: Expense[], fuelMills: number, after: string): { total: number; rows: { name: string; mills: number }[] } {
  const rows = [
    { name: "Gas", mills: fuelMills },
    ...EXPENSE_KINDS.map((kind) => ({
      name: EXPENSE_NAMES[kind],
      mills: expenses.filter((e) => e.kind === kind && e.date > after).reduce((sum, e) => sum + e.amountMills, 0),
    })),
  ].filter((r) => r.mills > 0).sort((a, b) => b.mills - a.mills);
  return { total: rows.reduce((sum, r) => sum + r.mills, 0), rows };
}
