import { FUEL_GRADES, type FuelGrade } from "./types";

export interface Vehicle {
  id: string;
  name: string;
  mpg: number;
  /** Tank size in gallons. */
  tank: number;
  grade: FuelGrade;
}

export interface Garage {
  vehicles: Vehicle[];
  activeId: string | null;
}

export const EMPTY_GARAGE: Garage = { vehicles: [], activeId: null };

const record = (v: unknown) => (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
const positive = (v: unknown, max = 1000): v is number => typeof v === "number" && v > 0 && v < max;
const text = (v: unknown, max = 60): v is string => typeof v === "string" && v.length > 0 && v.length <= max;

export function parseGarage(raw: unknown): Garage {
  const r = record(raw);
  const vehicles = (Array.isArray(r.vehicles) ? r.vehicles : []).flatMap((v): Vehicle[] => {
    const { id, name, mpg, tank, grade } = record(v);
    const known = FUEL_GRADES.find((g) => g === grade);
    return text(id) && text(name) && positive(mpg) && positive(tank) && known ? [{ id, name, mpg, tank, grade: known }] : [];
  });
  return { vehicles, activeId: vehicles.find((v) => v.id === r.activeId)?.id ?? vehicles[0]?.id ?? null };
}

/** Maintenance that comes due by mileage, such as an oil change. */
export interface ServiceItem {
  id: string;
  vehicleId: string | null;
  name: string;
  everyMiles: number;
  lastMiles: number;
}

export const NO_SERVICE: ServiceItem[] = [];

export function parseService(raw: unknown): ServiceItem[] {
  return (Array.isArray(raw) ? raw : []).flatMap((v): ServiceItem[] => {
    const { id, name, everyMiles, lastMiles, vehicleId } = record(v);
    return text(id) && text(name) && positive(everyMiles, 1_000_000) && typeof lastMiles === "number" && lastMiles >= 0
      ? [{ id, name, everyMiles, lastMiles, vehicleId: text(vehicleId) ? vehicleId : null }]
      : [];
  });
}

/** Miles until due. Negative when overdue, null while no odometer reading exists. */
export const milesUntilDue = (item: ServiceItem, odometer: number | null) =>
  odometer === null ? null : item.lastMiles + item.everyMiles - odometer;
