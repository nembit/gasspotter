import zipcodes from "zipcodes";
import { distanceMiles, type LatLng } from "@/lib/geo";

/**
 * Offline US place lookup from a bundled ZIP table. It makes demo mode work
 * without a network, and saves a paid geocoding call for most live searches.
 */
export interface Place extends LatLng {
  label: string;
  assumedState: boolean;
}

interface City {
  name: string;
  state: string;
  points: LatLng[];
}

const ALIASES: Record<string, string> = {
  nyc: "new york ny",
  "new york city": "new york ny",
  manhattan: "new york ny",
  queens: "jamaica ny",
  la: "los angeles ca",
  sf: "san francisco ca",
  dc: "washington dc",
  philly: "philadelphia pa",
  vegas: "las vegas nv",
};

const US_STATES = new Map<string, string>(
  Object.entries(zipcodes.states.abbr).map(([abbr, name]) => [normalize(name), abbr]),
);
US_STATES.set("district of columbia", "DC");

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f.'’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\bst\b/g, "saint")
    .replace(/^ft /, "fort ")
    .replace(/^mt /, "mount ");
}

const MILITARY = new Set(["AA", "AE", "AP"]); // overseas mail codes, located abroad
const PACIFIC_TERRITORIES = new Set(["GU", "MP", "PW", "FM", "MH"]);

/** The table includes Canada, military mail codes, blanks and one flipped longitude. */
function isUsable(zip: zipcodes.ZipCode): boolean {
  return (
    zip.country === "US" &&
    Boolean(zip.latitude && zip.longitude) &&
    !MILITARY.has(zip.state) &&
    (zip.longitude < 0 || PACIFIC_TERRITORIES.has(zip.state))
  );
}

let index: { usZips: zipcodes.ZipCode[]; cities: Map<string, City[]> } | undefined;

function getIndex() {
  if (index) return index;
  const usZips = Object.values(zipcodes.codes).filter(isUsable);
  const cities = new Map<string, City[]>();
  for (const zip of usZips) {
    const key = normalize(zip.city);
    const matches = cities.get(key) ?? [];
    let city = matches.find((c) => c.state === zip.state);
    if (!city) matches.push((city = { name: zip.city, state: zip.state, points: [] }));
    city.points.push({ lat: zip.latitude, lng: zip.longitude });
    cities.set(key, matches);
  }
  return (index = { usZips, cities });
}

/** Returns null for anything that isn't a known ZIP or city, such as a street address. */
export function findPlace(query: string): Place | null {
  const zipMatch = /^\s*(\d{5})(?:-\d{4})?\s*$/.exec(query);
  if (zipMatch) {
    const zip = zipcodes.codes[zipMatch[1]];
    if (!zip || !isUsable(zip)) return null;
    return { lat: zip.latitude, lng: zip.longitude, label: `${zip.city}, ${zip.state} ${zip.zip}`, assumedState: false };
  }

  const text = normalize(query.replace(/,?\s*(usa|u\.s\.a?\.?|united states)\s*$/i, ""));
  const words = (ALIASES[text] ?? text).split(" ");
  const { cities } = getIndex();

  // "yonkers ny", "charlotte north carolina": try the last 1–3 words as a state.
  for (let n = 1; n <= 3 && n < words.length; n++) {
    const tail = words.slice(-n).join(" ");
    const state = US_STATES.get(tail) ?? (n === 1 && tail.length === 2 ? tail.toUpperCase() : undefined);
    const city = state && cities.get(words.slice(0, -n).join(" "))?.find((c) => c.state === state);
    if (city) return toPlace(city, false);
  }

  const matches = cities.get(words.join(" "));
  if (!matches) return null;
  // More ZIP codes is a fair stand-in for a bigger city.
  const largest = matches.reduce((a, b) => (b.points.length > a.points.length ? b : a));
  return toPlace(largest, matches.length > 1);
}

function toPlace(city: City, assumedState: boolean): Place {
  const median = (values: number[]) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)];
  return {
    lat: median(city.points.map((p) => p.lat)),
    lng: median(city.points.map((p) => p.lng)),
    label: `${city.name}, ${city.state}`,
    assumedState,
  };
}

let towns: LatLng[] | undefined;

/** One point per populated area, about two miles apart. ZIP centers are nearly always on land. */
export function populatedPoints(): LatLng[] {
  if (towns) return towns;
  const cells = new Map<string, LatLng>();
  for (const zip of getIndex().usZips) {
    const key = `${Math.round(zip.latitude / 0.03)},${Math.round(zip.longitude / 0.03)}`;
    if (!cells.has(key)) cells.set(key, { lat: zip.latitude, lng: zip.longitude });
  }
  return (towns = [...cells.values()]);
}

export function nearestPlace(point: LatLng): { label: string; distanceMiles: number } {
  let best = { label: "", distanceMiles: Infinity };
  for (const zip of getIndex().usZips) {
    const d = distanceMiles(point, { lat: zip.latitude, lng: zip.longitude });
    if (d < best.distanceMiles) best = { label: `${zip.city}, ${zip.state}`, distanceMiles: d };
  }
  return best;
}
