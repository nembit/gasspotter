/** Calendar dates as "YYYY-MM-DD" and months as "YYYY-MM". Plain text, so time zones can't shift them. */
const pad = (n: number) => String(n).padStart(2, "0");
const utc = (date: string) => new Date(`${date}T00:00:00Z`);

export const isDate = (v: unknown): v is string =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(+utc(v)) && utc(v).toISOString().startsWith(v);

/** The user's own calendar day. */
export function localDate(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export const addDays = (date: string, days: number) =>
  new Date(+utc(date) + days * 86_400_000).toISOString().slice(0, 10);

export const daysBetween = (from: string, to: string) => Math.round((+utc(to) - +utc(from)) / 86_400_000);

export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split("-").map(Number);
  const total = y * 12 + (m - 1) + by;
  return `${Math.floor(total / 12)}-${pad((total % 12) + 1)}`;
}

/** Days of a month with nulls before the first, so each row starts on Sunday. */
export function monthGrid(month: string): (string | null)[] {
  const first = utc(`${month}-01`);
  const count = daysBetween(`${month}-01`, `${shiftMonth(month, 1)}-01`);
  return [
    ...Array<null>(first.getUTCDay()).fill(null),
    ...Array.from({ length: count }, (_, i) => `${month}-${pad(i + 1)}`),
  ];
}

const format = (date: string, options: Intl.DateTimeFormatOptions) =>
  utc(date).toLocaleDateString("en-US", { timeZone: "UTC", ...options });
export const formatDate = (date: string) => format(date, { month: "short", day: "numeric", year: "numeric" });
export const monthName = (month: string) => format(`${month}-01`, { month: "long", year: "numeric" });
export const monthShort = (month: string) => format(`${month}-01`, { month: "short" });
