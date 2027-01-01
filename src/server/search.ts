import { z } from "zod";
import type { LatLng } from "@/lib/geo";
import { MAX_RADIUS_MILES, type DataMode, type SearchOrigin, type SearchResult } from "@/lib/types";
import { AppError } from "./errors";
import { findPlace, nearestPlace } from "./gazetteer";
import type { FuelDataProvider } from "./providers/types";

const options = {
  scope: z.enum(["nearest", "wide"]).default("nearest"),
  radiusMiles: z.number().positive().max(MAX_RADIUS_MILES).default(MAX_RADIUS_MILES),
};
const requestSchema = z.union([
  z.strictObject({ ...options, query: z.string().trim().min(2).max(120) }),
  z.strictObject({ ...options, lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }),
]);

/** Farther than this from every US ZIP code means the point isn't in the US. */
const US_MARGIN_MILES = 75;

export async function searchStations(
  input: unknown,
  provider: FuelDataProvider,
  context: { mode: DataMode; usingMockServer: boolean },
): Promise<SearchResult> {
  const parsed = requestSchema.safeParse(input);
  if (!parsed.success) throw new AppError("invalid_request");
  const request = parsed.data;

  const origin =
    "query" in request
      ? await resolveText(request.query, provider, context.mode)
      : resolveDevice({ lat: round(request.lat), lng: round(request.lng) });

  const batch = await provider.findStations({
    center: { lat: origin.lat, lng: origin.lng },
    radiusMiles: request.radiusMiles,
    scope: request.scope,
  });

  return {
    ...context,
    origin,
    stations: batch.stations,
    coverage: {
      scope: request.scope,
      capped: batch.capped,
      reachMiles: Math.max(0, ...batch.stations.map((s) => s.distanceMiles)),
    },
    fetchedAt: new Date().toISOString(),
  };
}

async function resolveText(query: string, provider: FuelDataProvider, mode: DataMode): Promise<SearchOrigin> {
  const place = findPlace(query);
  if (place) return { ...place, kind: "typed" };
  const geocoded = await provider.geocode(query);
  if (geocoded) return { ...geocoded, kind: "typed", assumedState: false };
  throw new AppError(
    "location_not_found",
    mode === "demo" ? "We couldn’t find that place. The demo knows US ZIP codes and cities, not street addresses." : undefined,
  );
}

function resolveDevice(point: LatLng): SearchOrigin {
  const nearest = nearestPlace(point);
  if (nearest.distanceMiles > US_MARGIN_MILES) throw new AppError("outside_us");
  return { ...point, label: `Near ${nearest.label}`, kind: "device", assumedState: false };
}

/** About 10 meters: enough for distances, no more precise than needed. */
const round = (n: number) => Math.round(n * 1e4) / 1e4;
