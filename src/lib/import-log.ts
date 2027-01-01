import { isDate } from "./dates";
import type { FillUp } from "./fill-ups";
import { isPlausiblePrice } from "./reports";
import { FUEL_GRADES, GRADE_LABELS, type FuelGrade } from "./types";

const LITERS_PER_GALLON = 3.785411784;
const KM_PER_MILE = 1.609344;

export interface ImportedLog {
  fillUps: Omit<FillUp, "id">[];
  /** Rows that looked like entries but couldn't be read. */
  skipped: number;
}

/**
 * Reads fill-ups from a spreadsheet (CSV) saved by this app or another one. Columns are
 * found by name, in any order. Null when no date and fuel columns can be found.
 */
export function importLog(text: string, vehicleByName: (name: string) => string | null, defaultGrade: FuelGrade): ImportedLog | null {
  const lines = text.replace(/^\uFEFF/, "");
  for (const delimiter of [",", ";", "\t"]) {
    const rows = parseCsv(lines, delimiter);
    // Some apps put vehicle details above the fill-ups.
    const headerAt = rows.slice(0, 60).findIndex((row) => findColumns(row) !== null);
    if (headerAt < 0) continue;
    const columns = findColumns(rows[headerAt])!;
    const fillUps: ImportedLog["fillUps"] = [];
    let skipped = 0;
    for (const row of rows.slice(headerAt + 1)) {
      if (row[0]?.startsWith("##")) break; // the next section of a multi-part file
      if (row.every((cell) => cell.trim() === "")) continue;
      const entry = readRow(row, columns, vehicleByName, defaultGrade);
      if (entry) fillUps.push(entry);
      else skipped++;
    }
    return { fillUps, skipped };
  }
  return null;
}

interface Columns {
  date: number; volume: number; unitPrice: number; total: number; odometer: number;
  full: number; partial: number; place: number; grade: number; vehicle: number;
  inLiters: boolean; inKm: boolean;
}

function findColumns(header: string[]): Columns | null {
  const names = header.map((h) => h.toLowerCase().replace(/[^a-z]/g, ""));
  /** First match wins, so more exact names come first. */
  const find = (...patterns: RegExp[]) => {
    for (const p of patterns) {
      const at = names.findIndex((n) => p.test(n));
      if (at >= 0) return at;
    }
    return -1;
  };
  const date = find(/^(fuelupdate|date|data|datetime)$/, /^date/);
  const volume = find(/^gallons/, /^lit(er|re)s$/, /^(volume|quantity|fuelamount)/, /^fuel(gal|lit|l$|us|uk)/, /^fuel$/);
  if (date < 0 || volume < 0) return null;
  const odometer = find(/^odometer/, /^odo/, /^mileage/);
  const grade = find(/^(fueltype|grade|fuelgrade)/, /^fuel$/);
  return {
    date, volume, odometer,
    unitPrice: find(/^(priceper|unitprice|volumeprice|price(gal|l$|lit|unit))/, /^price/),
    total: find(/^(totalcost|totalprice|total)/, /^(cost|amount)/),
    full: find(/^full/),
    partial: find(/^partial/),
    place: find(/^(place|station|gasstation|stationname)/, /^(brand|location|city)$/, /^notes?$/),
    grade: grade === volume ? -1 : grade,
    vehicle: find(/^(vehicle|vehiclename|carname|car)$/, /^name$/),
    inLiters: /lit(er|re)|^fuell$/.test(names[volume]),
    inKm: odometer >= 0 && /km|kilom/.test(names[odometer]),
  };
}

function readRow(row: string[], c: Columns, vehicleByName: (name: string) => string | null, defaultGrade: FuelGrade): Omit<FillUp, "id"> | null {
  const cell = (at: number) => (at < 0 ? "" : (row[at] ?? "").trim());
  const date = readDate(cell(c.date));
  const volume = readNumber(cell(c.volume));
  if (!date || volume === null || volume <= 0) return null;
  const gallons = c.inLiters ? volume / LITERS_PER_GALLON : volume;

  // A plain "Price" column means per gallon in some apps and the whole bill in others, so check which one fits.
  const price = readNumber(cell(c.unitPrice));
  const total = readNumber(cell(c.total));
  const perGallon = price === null ? null : c.inLiters ? price * LITERS_PER_GALLON : price;
  const mills = [perGallon, total === null ? null : total / gallons, price === null ? null : price / gallons]
    .map((dollars) => Math.round((dollars ?? 0) * 1000))
    .find(isPlausiblePrice);
  if (mills === undefined || gallons >= 1000) return null;

  const odometer = readNumber(cell(c.odometer));
  const miles = odometer === null ? null : Math.round(c.inKm ? odometer / KM_PER_MILE : odometer);
  const yes = (text: string) => /^(1|y|yes|true|full)$/i.test(text);
  const gradeText = cell(c.grade).toLowerCase();
  return {
    date,
    vehicleId: vehicleByName(cell(c.vehicle)),
    gallons: Math.round(gallons * 1000) / 1000,
    priceMills: mills,
    grade: FUEL_GRADES.find((g) => gradeText === g || gradeText.startsWith(GRADE_LABELS[g].toLowerCase())) ?? defaultGrade,
    odometer: miles !== null && miles > 0 && miles < 10_000_000 ? miles : null,
    full: c.partial >= 0 ? !yes(cell(c.partial)) : c.full >= 0 ? yes(cell(c.full)) : true,
    place: cell(c.place).replace(/^'(?=[=+\-@])/, "").slice(0, 80),
  };
}

/** Accepts 2027-01-31 and the US order 1/31/2027, with or without a time after it. */
function readDate(text: string): string | null {
  const iso = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(text);
  const us = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?!\d)/.exec(text);
  const parts = iso ? [iso[1], iso[2], iso[3]] : us ? [us[3].padStart(4, "20"), us[1], us[2]] : null;
  const date = parts?.map((p, i) => (i === 0 ? p : p.padStart(2, "0"))).join("-");
  return isDate(date) ? date : null;
}

function readNumber(text: string): number | null {
  let clean = text.replace(/[^\d.,-]/g, "");
  // "12,5" has a decimal comma; "12,345" and "1,234.5" have a thousands comma.
  clean = /^-?\d+,\d{1,2}$/.test(clean) ? clean.replace(",", ".") : clean.replaceAll(",", "");
  return clean === "" || Number.isNaN(Number(clean)) ? null : Number(clean);
}

/** Handles quoted cells, doubled quotes and line breaks inside quotes. */
function parseCsv(text: string, delimiter: string): string[][] {
  const rows: string[][] = [[]];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (text[i + 1] === '"') cell += text[i++];
      else quoted = false;
    } else if (ch === '"') quoted = true;
    else if (ch === delimiter) {
      rows.at(-1)!.push(cell);
      cell = "";
    } else if (ch === "\n") {
      rows.at(-1)!.push(cell);
      cell = "";
      rows.push([]);
    } else if (ch !== "\r") cell += ch;
  }
  rows.at(-1)!.push(cell);
  return rows;
}

/** Leaves out entries already in the log, so importing the same file twice is harmless. */
export function withoutDuplicates<T extends Omit<FillUp, "id">>(incoming: T[], existing: Omit<FillUp, "id">[]): T[] {
  const key = (f: Omit<FillUp, "id">) => `${f.date}|${f.gallons.toFixed(2)}|${f.priceMills}|${f.odometer ?? ""}`;
  const seen = new Set(existing.map(key));
  return incoming.filter((f) => !seen.has(key(f)) && seen.add(key(f)));
}
