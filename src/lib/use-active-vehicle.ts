"use client";
import type { Garage, Vehicle } from "./garage";
import { useGarage, usePreferences } from "./user-data";

/** The garage, plus a setter that also points searches and calculators at the active vehicle. */
export function useActiveVehicle() {
  const [garage, setGarage] = useGarage();
  const [preferences, setPreferences] = usePreferences();
  const active: Vehicle | null = garage.vehicles.find((v) => v.id === garage.activeId) ?? null;
  const update = (next: Garage) => {
    setGarage(next);
    const vehicle = next.vehicles.find((v) => v.id === next.activeId);
    if (vehicle) setPreferences({ ...preferences, grade: vehicle.grade, mpg: vehicle.mpg, gallons: vehicle.tank });
  };
  return { garage, active, update };
}
