import type { FuelGrade, PriceObservation, Station } from "@/lib/types";

export const NOW = Date.parse("2027-01-01T12:00:00Z");
export const hoursAgo = (h: number) => new Date(NOW - h * 3_600_000).toISOString();

export function price(grade: FuelGrade, priceMills: number, observedAt: string | null = hoursAgo(1)): PriceObservation {
  return {
    grade, priceMills, observedAt, currency: "USD", unit: "gallon", paymentType: "unknown", source: "demo",
    ingestedAt: new Date(NOW).toISOString(), verification: "fictional", retention: "unrestricted",
  };
}

export function station(id: string, distanceMiles: number, regular?: number | PriceObservation, extra: Partial<Station> = {}): Station {
  const observation = typeof regular === "number" ? price("regular", regular) : regular;
  return {
    id, distanceMiles, providerPlaceId: null, name: `Station ${id}`, address: "1 Test St", lat: 40, lng: -73,
    status: "operational", prices: observation ? { regular: observation } : {}, mapsUri: null, attributions: [], ...extra,
  };
}
