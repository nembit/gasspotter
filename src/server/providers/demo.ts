import { distanceMiles, type LatLng } from "@/lib/geo";
import { populatedPoints } from "../gazetteer";
import type { FuelGrade, PriceObservation, Station } from "@/lib/types";
import type { FuelDataProvider } from "./types";

/**
 * A fixed, fictional world: each populated place in the US has at most one made-up
 * station that never moves, so panning the map and searching again finds the same ones.
 */
const NAMES = [
  "Kestrel Fuel", "Northline Gas", "Juniper Stop", "Pinwheel Fuel & Mart", "Two Brothers Service",
  "Kestrel Fuel", "Red Lantern Gas", "Millpond Service Station", "Northline Gas", "Halfmoon Market & Gas",
  "Old Mill Auto & Fuel", "Juniper Stop", "Bluebird Filling Station", "Kestrel Fuel", "Parkside Service",
  "Pinwheel Fuel & Mart", "Ridgeway Discount Gas", "Northline Gas", "Corner Pump", "Larkspur Fuel Club",
];
const STREETS = [
  "Alder St", "Station Rd", "Maple Ave", "Quarry Rd", "Prospect Ave", "Route 9", "Canal St",
  "Orchard Blvd", "Mill Rd", "Harbor Way", "Summit Ave", "Depot St",
];
/** Hours since each price was seen. Null means the source gave no time. */
const AGES = [0.4, 2.2, 5, 0.9, 11, 30, 3.1, 52, 1.6, 7.5, null, 20, 130, 4.4, 0.2, 16, 210];

export function createDemoProvider(now: () => number = Date.now): FuelDataProvider {
  return {
    async findStations({ center, radiusMiles }) {
      return { stations: buildStations(center, radiusMiles, now()), capped: false };
    },
    async geocode() {
      return null;
    },
  };
}

function buildStations(center: LatLng, radiusMiles: number, now: number): Station[] {
  const stations: Station[] = [];
  const latReach = (radiusMiles + 1) / 69;
  for (const town of populatedPoints()) {
    if (Math.abs(town.lat - center.lat) > latReach) continue;
    if (distanceMiles(center, town) > radiusMiles + 1) continue;

    const key = `${town.lat.toFixed(4)},${town.lng.toFixed(4)}`;
    const random = seededRandom(key);
    if (random() < 0.1) continue;
    const miles = random() * 0.4;
    const angle = random() * 2 * Math.PI;
    const lat = town.lat + (miles * Math.cos(angle)) / 69;
    const lng = town.lng + (miles * Math.sin(angle)) / (69 * Math.cos((town.lat * Math.PI) / 180));
    const distance = distanceMiles(center, { lat, lng });
    if (distance > radiusMiles) continue;
    stations.push({
      id: `demo:${key}`,
      providerPlaceId: null,
      name: NAMES[Math.floor(random() * NAMES.length)],
      address: `${100 + Math.floor(random() * 1800)} ${STREETS[Math.floor(random() * STREETS.length)]}`,
      lat,
      lng,
      status: random() < 0.04 ? "temporarily_closed" : "operational",
      distanceMiles: distance,
      prices: buildPrices(random, areaPrice(town), now),
      mapsUri: null,
      attributions: [],
    });
  }
  return stations;
}

/** Typical regular price for a region of about 70 miles, so neighbors cost about the same. */
function areaPrice({ lat, lng }: LatLng): number {
  return 2850 + Math.floor(seededRandom(`${Math.round(lat)},${Math.round(lng)}`)() * 50) * 10;
}

function buildPrices(random: () => number, areaMills: number, now: number): Station["prices"] {
  const prices: Station["prices"] = {};
  const regular = areaMills + Math.round((random() - 0.45) * 50) * 10 + 9;
  const midgrade = regular + 300 + Math.floor(random() * 20) * 10;
  const premium = midgrade + 300 + Math.floor(random() * 20) * 10;
  const diesel = regular + 450 + Math.floor(random() * 40) * 10;
  const hours = AGES[Math.floor(random() * AGES.length)];
  const observedAt = hours === null ? null : new Date(now - hours * 3_600_000).toISOString();
  const has = { midgrade: random() > 0.2, premium: random() > 0.1, diesel: random() > 0.45 };
  if (random() < 0.14) return prices; // some stations report nothing

  const add = (grade: FuelGrade, priceMills: number) => {
    prices[grade] = {
      grade,
      priceMills,
      currency: "USD",
      unit: "gallon",
      paymentType: "unknown",
      source: "demo",
      observedAt,
      ingestedAt: new Date(now).toISOString(),
      verification: "fictional",
      retention: "unrestricted",
    } satisfies PriceObservation;
  };
  add("regular", regular);
  if (has.midgrade) add("midgrade", midgrade);
  if (has.premium) add("premium", premium);
  if (has.diesel) add("diesel", diesel);
  return prices;
}

/** FNV-1a hash into mulberry32. */
function seededRandom(text: string): () => number {
  let seed = 2166136261;
  for (const char of text) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619);
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
