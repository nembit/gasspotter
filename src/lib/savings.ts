export interface SavingsInput {
  /** Price at the nearer station you would otherwise use. */
  referenceMills: number;
  priceMills: number;
  gallons: number;
  /** Extra miles for the whole trip, there and back. */
  extraMiles: number;
  mpg: number;
}

export interface Savings {
  grossMills: number;
  extraFuelMills: number;
  netMills: number;
}

/** Ignores time and vehicle wear. Returns null when inputs can't give a meaningful answer. */
export function netSavings(input: SavingsInput): Savings | null {
  const { referenceMills, priceMills, gallons, extraMiles, mpg } = input;
  if (!(gallons > 0) || !(mpg > 0) || !(extraMiles >= 0)) return null;
  const grossMills = Math.round(gallons * (referenceMills - priceMills));
  const extraFuelMills = Math.round((extraMiles / mpg) * referenceMills);
  return { grossMills, extraFuelMills, netMills: grossMills - extraFuelMills };
}
