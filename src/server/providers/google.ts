import { z } from "zod";
import { distanceMiles, METERS_PER_MILE, type LatLng } from "@/lib/geo";
import type { FuelGrade, PriceObservation, Station } from "@/lib/types";
import type { UsageBudget } from "../budget";
import type { GoogleConfig } from "../config";
import { AppError } from "../errors";
import type { FuelDataProvider, StationBatch, StationQuery } from "./types";

/** fuelOptions puts the call in the Nearby Search Enterprise + Atmosphere SKU. */
export const FIELD_MASK = [
  "places.id",
  "places.displayName",
  "places.formattedAddress",
  "places.location",
  "places.fuelOptions",
  "places.googleMapsUri",
  "places.businessStatus",
  "places.attributions",
].join(",");

const MAX_RESULTS = 20; // API maximum
const MAX_RADIUS_METERS = 50_000; // API maximum
const TIMEOUT_MS = 10_000;
const MAX_PLAUSIBLE_MILLS = 20_000; // $20 a gallon

const GRADE_BY_TYPE: Record<string, FuelGrade | undefined> = {
  REGULAR_UNLEADED: "regular",
  MIDGRADE: "midgrade",
  PREMIUM: "premium",
  DIESEL: "diesel",
};

const placeSchema = z.object({
  id: z.string().min(1),
  displayName: z.object({ text: z.string() }).optional().catch(undefined),
  formattedAddress: z.string().optional().catch(undefined),
  location: z.object({ latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180) }),
  googleMapsUri: z.string().startsWith("https://").optional().catch(undefined),
  businessStatus: z.string().optional().catch(undefined),
  fuelOptions: z.object({ fuelPrices: z.array(z.unknown()).default([]) }).optional().catch(undefined),
  attributions: z
    .array(z.object({ provider: z.string(), providerUri: z.string().startsWith("https://").optional().catch(undefined) }))
    .optional()
    .catch(undefined),
});

const fuelPriceSchema = z.object({
  type: z.string(),
  // proto3 JSON omits zero values, so units or nanos can be missing.
  price: z.object({
    currencyCode: z.string(),
    units: z.union([z.string().regex(/^-?\d+$/), z.number().int()]).default("0"),
    nanos: z.number().int().default(0),
  }),
  updateTime: z.string().optional().catch(undefined),
});

const geocodeSchema = z.object({
  results: z
    .array(
      z.object({
        location: z.object({ latitude: z.number(), longitude: z.number() }),
        formattedAddress: z.string().optional(),
        postalAddress: z.object({ regionCode: z.string().optional() }).optional(),
      }),
    )
    .default([]),
});

export function parseFuelPrice(raw: unknown, ingestedAt: string): PriceObservation | null {
  const parsed = fuelPriceSchema.safeParse(raw);
  if (!parsed.success) return null;
  const { type, price, updateTime } = parsed.data;
  const grade = GRADE_BY_TYPE[type];
  // Google reports per US gallon only in the US. Other currencies mean per-liter prices.
  if (!grade || price.currencyCode !== "USD") return null;
  const priceMills = Number(price.units) * 1000 + Math.round(price.nanos / 1_000_000);
  if (!(priceMills > 0 && priceMills <= MAX_PLAUSIBLE_MILLS)) return null;
  return {
    grade,
    priceMills,
    currency: "USD",
    unit: "gallon",
    paymentType: "unknown",
    source: "google_places",
    observedAt: updateTime && !Number.isNaN(Date.parse(updateTime)) ? updateTime : null,
    ingestedAt,
    verification: "provider_reported",
    retention: "display_only",
  };
}

/** Skips malformed or permanently closed places instead of failing the whole search. */
export function parsePlace(raw: unknown, center: LatLng, ingestedAt: string): Station | null {
  const parsed = placeSchema.safeParse(raw);
  if (!parsed.success) return null;
  const place = parsed.data;
  if (place.businessStatus === "CLOSED_PERMANENTLY" || place.businessStatus === "FUTURE_OPENING") return null;

  const prices: Station["prices"] = {};
  for (const entry of place.fuelOptions?.fuelPrices ?? []) {
    const price = parseFuelPrice(entry, ingestedAt);
    if (price) prices[price.grade] = price;
  }
  const point = { lat: place.location.latitude, lng: place.location.longitude };
  return {
    id: `google:${place.id}`,
    providerPlaceId: place.id,
    name: place.displayName?.text.trim() || "Unnamed station",
    address: place.formattedAddress?.replace(/, USA$/, "") ?? null,
    ...point,
    status:
      place.businessStatus === "OPERATIONAL"
        ? "operational"
        : place.businessStatus === "CLOSED_TEMPORARILY"
          ? "temporarily_closed"
          : "unknown",
    distanceMiles: distanceMiles(center, point),
    prices,
    mapsUri: place.googleMapsUri ?? null,
    attributions: (place.attributions ?? []).map((a) => ({ name: a.provider, uri: a.providerUri ?? null })),
  };
}

export function createGoogleProvider(
  config: GoogleConfig,
  budget: Pick<UsageBudget, "reserve">,
  fetchImpl: typeof fetch = fetch,
): FuelDataProvider {
  // Shares one call between identical searches that overlap. Entries are removed
  // as soon as the call settles: this is not a cache.
  const inFlight = new Map<string, Promise<StationBatch>>();

  async function call(url: string, init: RequestInit): Promise<unknown> {
    let response: Response;
    try {
      // No retries: each attempt may be billable, so retrying is the user's choice.
      response = await fetchImpl(url, {
        ...init,
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { ...init.headers, "X-Goog-Api-Key": config.apiKey },
      });
      if (response.ok) return await response.json();
    } catch (error) {
      const name = (error as Error).name;
      if (name === "TimeoutError" || name === "AbortError") throw new AppError("provider_timeout");
      if (name === "SyntaxError") throw new AppError("provider_bad_response");
      console.error("[google] network failure");
      throw new AppError("provider_unavailable");
    }
    throw await toAppError(response);
  }

  async function search(query: StationQuery): Promise<StationBatch> {
    await budget.reserve("nearby");
    const body = await call(`${config.placesBase}/v1/places:searchNearby`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Goog-FieldMask": FIELD_MASK },
      body: JSON.stringify({
        includedTypes: ["gas_station"],
        maxResultCount: MAX_RESULTS,
        rankPreference: query.scope === "wide" ? "POPULARITY" : "DISTANCE",
        languageCode: "en",
        locationRestriction: {
          circle: {
            center: { latitude: query.center.lat, longitude: query.center.lng },
            radius: Math.min(Math.round(query.radiusMiles * METERS_PER_MILE), MAX_RADIUS_METERS),
          },
        },
      }),
    });
    // An empty result is an object with no "places" key.
    const parsed = z.object({ places: z.array(z.unknown()).default([]) }).safeParse(body);
    if (!parsed.success) throw new AppError("provider_bad_response");

    const ingestedAt = new Date().toISOString();
    const stations = new Map<string, Station>();
    for (const raw of parsed.data.places) {
      const station = parsePlace(raw, query.center, ingestedAt);
      if (station) stations.set(station.id, station);
    }
    const skipped = parsed.data.places.length - stations.size;
    if (skipped > 0) console.warn(`[google] skipped ${skipped} closed, duplicate or malformed places`);
    return { stations: [...stations.values()], capped: parsed.data.places.length >= MAX_RESULTS };
  }

  return {
    findStations(query) {
      const key = JSON.stringify(query);
      const existing = inFlight.get(key);
      if (existing) return existing;
      const pending = search(query).finally(() => inFlight.delete(key));
      inFlight.set(key, pending);
      return pending;
    },

    async geocode(text) {
      await budget.reserve("geocode");
      let body: unknown;
      try {
        body = await call(
          `${config.geocodeBase}/v4/geocode/address/${encodeURIComponent(text)}?regionCode=us&languageCode=en`,
          {
            method: "GET",
            headers: {
              "X-Goog-FieldMask": "results.location,results.formattedAddress,results.postalAddress.regionCode",
            },
          },
        );
      } catch (error) {
        if (error instanceof AppError && error.code === "location_not_found") return null;
        throw error;
      }
      const parsed = geocodeSchema.safeParse(body);
      if (!parsed.success) throw new AppError("provider_bad_response");
      const first = parsed.data.results[0];
      if (!first) return null;
      const region = first.postalAddress?.regionCode;
      if (region && region !== "US" && region !== "PR") throw new AppError("outside_us");
      return {
        lat: first.location.latitude,
        lng: first.location.longitude,
        label: first.formattedAddress?.replace(/, USA$/, "") ?? text,
      };
    },
  };
}

async function toAppError(response: Response): Promise<AppError> {
  let status = "";
  let reasons: string[] = [];
  try {
    const body = z
      .object({
        error: z.object({
          status: z.string().default(""),
          details: z.array(z.object({ reason: z.string().optional() })).default([]),
        }),
      })
      .parse(await response.json());
    status = body.error.status;
    reasons = body.error.details.flatMap((d) => d.reason ?? []);
  } catch {
    // Not a Google JSON error; the HTTP status is enough.
  }
  // Google's message text is left out: it can echo request details.
  console.error(`[google] HTTP ${response.status} ${status} ${reasons.join(",")}`.trim());

  if (response.status === 429 || status === "RESOURCE_EXHAUSTED") return new AppError("provider_quota");
  if (response.status === 401 || response.status === 403 || reasons.includes("API_KEY_INVALID")) {
    return new AppError("provider_auth");
  }
  if (response.status === 404) return new AppError("location_not_found");
  if (response.status >= 500) return new AppError("provider_unavailable");
  return new AppError("provider_bad_response");
}
