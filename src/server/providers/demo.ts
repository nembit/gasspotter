import { distanceMiles, type LatLng } from "@/lib/geo";
import type { FuelGrade, PriceObservation, Station } from "@/lib/types";
import type { FuelDataProvider } from "./types";

/**
 * Fictional stations scattered around any searched point. The same area always
 * gives the same stations and prices, so the demo feels consistent.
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
/** [inner miles, outer miles, stations] */
const RINGS = [[0.3, 1, 3], [1, 2, 4], [2, 5, 9], [5, 10, 8], [10, 15, 5], [15, 24.5, 6]] as const;
/** Hours since each price was seen. Null means the source gave no time. */
const AGES = [0.4, 2.2, 5, 0.9, 11, 30, 3.1, 52, 1.6, 7.5, null, 20, 130, 4.4, 0.2, 16, 210];

export function createDemoProvider(now: () => number = Date.now): FuelDataProvider {
  return {
    async findStations({ center, radiusMiles }) {
      return { stations: buildStations(center, now()).filter((s) => s.distanceMiles <= radiusMiles), capped: false };
    },
    async geocode() {
      return null;
    },
  };
}

function buildStations(center: LatLng, now: number): Station[] {
  const anchor = { lat: Math.round(center.lat * 50) / 50, lng: Math.round(center.lng * 50) / 50 };
  const key = `${anchor.lat.toFixed(2)},${anchor.lng.toFixed(2)}`;
  const random = seededRandom(key);
  const areaMills = 2850 + Math.floor(random() * 50) * 10;
  const nameOffset = Math.floor(random() * NAMES.length);
  const stations: Station[] = [];

  for (const [inner, outer, count] of RINGS) {
    for (let n = 0; n < count; n++) {
      const i = stations.length;
      const miles = inner + random() * (outer - inner);
      const angle = random() * 2 * Math.PI;
      const lat = anchor.lat + (miles * Math.cos(angle)) / 69;
      const lng = anchor.lng + (miles * Math.sin(angle)) / (69 * Math.cos((anchor.lat * Math.PI) / 180));
      stations.push({
        id: `demo:${key}:${i}`,
        providerPlaceId: null,
        name: NAMES[(i + nameOffset) % NAMES.length],
        address: `${100 + Math.floor(random() * 1800)} ${STREETS[Math.floor(random() * STREETS.length)]}`,
        lat,
        lng,
        status: i === 9 ? "temporarily_closed" : "operational",
        distanceMiles: distanceMiles(center, { lat, lng }),
        prices: buildPrices(random, areaMills, i, now),
        mapsUri: null,
        attributions: [],
      });
    }
  }
  return stations;
}

function buildPrices(random: () => number, areaMills: number, i: number, now: number): Station["prices"] {
  const prices: Station["prices"] = {};
  const regular = areaMills + Math.round((random() - 0.45) * 50) * 10 + 9;
  const midgrade = regular + 300 + Math.floor(random() * 20) * 10;
  const premium = midgrade + 300 + Math.floor(random() * 20) * 10;
  const diesel = regular + 450 + Math.floor(random() * 40) * 10;
  const hours = AGES[Math.floor(random() * AGES.length)];
  const observedAt = hours === null ? null : new Date(now - hours * 3_600_000).toISOString();
  const has = { midgrade: random() > 0.2, premium: random() > 0.1, diesel: random() > 0.45 };
  if (i % 7 === 5) return prices; // some stations report nothing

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
