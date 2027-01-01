"use client";
import { useCallback, useRef, useState } from "react";
import type { LatLng } from "./geo";
import { applyReport } from "./reports";
import { mergeStations } from "./stations";
import type { ApiError, CommunityReport, ErrorCode, FuelGrade, SearchRequest, SearchResult } from "./types";

export type Busy = "locating" | "searching" | "refreshing" | "widening";

const GEO_ERRORS: Record<string, ApiError> = {
  unsupported: { code: "geo_unsupported", message: "This browser can’t share your location. Enter a ZIP code or city instead." },
  1: { code: "geo_denied", message: "Location access is off for this site. Enter a ZIP code or city instead, or allow location in your browser settings." },
  2: { code: "geo_unavailable", message: "Your device couldn’t find its location. Enter a ZIP code or city instead." },
  3: { code: "geo_timeout", message: "Finding your location took too long. Try again, or enter a ZIP code or city." },
};

const RETRYABLE = new Set<ErrorCode>([
  "rate_limited", "provider_quota", "provider_timeout", "provider_unavailable",
  "provider_bad_response", "internal", "offline", "geo_timeout", "geo_unavailable",
]);
export const canRetry = (error: ApiError) => RETRYABLE.has(error.code);

/**
 * Owns every network request the app makes. Requests start only from a user
 * action, and never overlap: clicks while one is running are ignored.
 */
export type SearchKind = { via: "text"; query: string } | { via: "device" } | { via: "area" };

export function useStationSearch(onFound: (result: SearchResult, kind: SearchKind) => void) {
  const [result, setResult] = useState<SearchResult | null>(null);
  const [busy, setBusy] = useState<Busy | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  /** Radius covered by the last "look farther out" request, 0 if none. */
  const [wideRadius, setWideRadius] = useState(0);
  const [accuracyMiles, setAccuracyMiles] = useState<number | null>(null);
  const running = useRef(false);
  const retryAction = useRef<(() => void) | null>(null);

  const run = useCallback(async (kind: Busy, work: () => Promise<void>, retry: () => void) => {
    if (running.current) return;
    running.current = true;
    retryAction.current = retry;
    setBusy(kind);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError(isApiError(e) ? e : { code: "internal", message: "Something went wrong. Try again." });
    } finally {
      running.current = false;
      setBusy(null);
    }
  }, []);

  const searchText = useCallback(
    function search(query: string) {
      void run(
        "searching",
        async () => {
          const found = await post({ query });
          setResult(found);
          setWideRadius(0);
          setAccuracyMiles(null);
          onFound(found, { via: "text", query });
        },
        () => search(query),
      );
    },
    [run, onFound],
  );

  const searchArea = useCallback(
    function search(center: LatLng) {
      void run(
        "refreshing",
        async () => {
          const found = await post({ lat: center.lat, lng: center.lng });
          setResult(found);
          setWideRadius(0);
          setAccuracyMiles(null);
          onFound(found, { via: "area" });
        },
        () => search(center),
      );
    },
    [run, onFound],
  );

  const searchDevice = useCallback(
    function search() {
      void run(
        "locating",
        async () => {
          const { coords } = await locate();
          setBusy("searching");
          const found = await post({ lat: coords.latitude, lng: coords.longitude });
          setResult(found);
          setWideRadius(0);
          setAccuracyMiles(coords.accuracy / 1609.344);
          onFound(found, { via: "device" });
        },
        search,
      );
    },
    [run, onFound],
  );

  const refresh = useCallback(
    function again() {
      if (!result) return;
      const { origin } = result;
      void run(
        "refreshing",
        async () => {
          setResult({ ...(await post({ lat: origin.lat, lng: origin.lng })), origin });
          setWideRadius(0);
        },
        again,
      );
    },
    [run, result],
  );

  const widen = useCallback(
    function again(radiusMiles: number) {
      if (!result) return;
      const { origin } = result;
      void run(
        "widening",
        async () => {
          const wide = await post({ lat: origin.lat, lng: origin.lng, scope: "wide", radiusMiles });
          // Keep the original coverage: it says how far the complete part reaches.
          setResult({ ...result, stations: mergeStations(result.stations, wide.stations) });
          setWideRadius(radiusMiles);
        },
        () => again(radiusMiles),
      );
    },
    [run, result],
  );

  /** Shows a just-sent report right away, without paying for another search. */
  const addReport = useCallback((stationId: string, grade: FuelGrade, report: CommunityReport) => {
    setResult((current) =>
      current && {
        ...current,
        stations: current.stations.map((s) => (s.id === stationId ? applyReport(s, grade, report) : s)),
      },
    );
  }, []);

  return {
    result, busy, error, wideRadius, accuracyMiles,
    searchText, searchDevice, searchArea, refresh, widen, addReport,
    retry: () => retryAction.current?.(),
  };
}

async function post(request: SearchRequest): Promise<SearchResult> {
  let response: Response;
  try {
    response = await fetch("/api/stations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
    });
  } catch {
    throw { code: "offline", message: "Can’t reach the server. Check your connection, then try again." } satisfies ApiError;
  }
  const body = await response.json().catch(() => null);
  if (response.ok && body) return body;
  throw isApiError(body?.error) ? body.error : new Error("Unexpected response");
}

function locate(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(GEO_ERRORS.unsupported);
    navigator.geolocation.getCurrentPosition(resolve, (e) => reject(GEO_ERRORS[e.code] ?? GEO_ERRORS[2]), {
      enableHighAccuracy: false,
      timeout: 12_000,
      maximumAge: 5 * 60_000,
    });
  });
}

function isApiError(value: unknown): value is ApiError {
  return typeof value === "object" && value !== null && "code" in value && "message" in value && !(value instanceof Error);
}
