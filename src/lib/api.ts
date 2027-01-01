import { withBase } from "./base-path";
import type { ApiError, CommunityReport, FuelGrade, SearchRequest, SearchResult } from "./types";

/** True on the site without a server. Fixed at build time, so the unused half is left out of the app. */
export const IS_STATIC = process.env.NEXT_PUBLIC_STATIC_DEMO === "1";

/** Every search and report goes through these two functions. Both throw an ApiError. */
export async function postSearch(request: SearchRequest): Promise<SearchResult> {
  if (IS_STATIC) return (await import("@/static/demo-api")).search(request);
  return post("/api/stations", request);
}

export async function postReport(stationId: string, grade: FuelGrade, priceMills: number): Promise<CommunityReport> {
  if (IS_STATIC) return (await import("@/static/demo-api")).report(stationId, grade, priceMills);
  return post("/api/reports", { stationId, grade, priceMills });
}

async function post<T>(path: string, data: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(withBase(path), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
  } catch {
    throw { code: "offline", message: "Can’t reach the server. Check your connection, then try again." } satisfies ApiError;
  }
  const body = await response.json().catch(() => null);
  if (response.ok && body) return body;
  throw isApiError(body?.error) ? body.error : new Error("Unexpected response");
}

export function isApiError(value: unknown): value is ApiError {
  return typeof value === "object" && value !== null && "code" in value && "message" in value && !(value instanceof Error);
}
