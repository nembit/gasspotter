/** Money is in mills (thousandths of a dollar) throughout. */
export function tripFuel({ miles, roundTrip, mpg, priceMills, people, tank }: {
  miles: number; roundTrip: boolean; mpg: number; priceMills: number; people: number; tank: number;
}) {
  const distance = miles * (roundTrip ? 2 : 1);
  const gallons = distance / mpg;
  const cost = Math.round(gallons * priceMills);
  return {
    distance, gallons, cost,
    perPerson: Math.round(cost / Math.max(1, Math.floor(people))),
    /** Stops after leaving with a full tank, refilling with a tenth left. */
    stops: Math.max(0, Math.ceil(gallons / (tank * 0.9) - 1e-9) - 1),
  };
}

/** What each way of paying really costs, after card rewards. */
export function cashOrCredit({ cashMills, creditMills, rewardPercent, gallons }: {
  cashMills: number; creditMills: number; rewardPercent: number; gallons: number;
}) {
  const cash = Math.round(cashMills * gallons);
  const credit = Math.round(creditMills * gallons * (1 - rewardPercent / 100));
  return { cash, credit, cheaper: Math.abs(cash - credit) < 5 ? ("same" as const) : cash < credit ? ("cash" as const) : ("credit" as const) };
}

/** Yearly fuel cost of two cars. */
export function compareCars({ mpgA, mpgB, milesPerYear, priceMills }: {
  mpgA: number; mpgB: number; milesPerYear: number; priceMills: number;
}) {
  const a = Math.round((milesPerYear / mpgA) * priceMills);
  const b = Math.round((milesPerYear / mpgB) * priceMills);
  return { a, b, difference: Math.abs(a - b) };
}

/** How far a set amount of money goes. */
export function forBudget({ dollars, priceMills, mpg, tank }: { dollars: number; priceMills: number; mpg: number; tank: number }) {
  const gallons = (dollars * 1000) / priceMills;
  return { gallons, miles: gallons * mpg, tankShare: Math.min(1, gallons / tank) };
}
