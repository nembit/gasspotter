import type { ApiError } from "@/lib/types";
import { getMode, getRateLimit, usesMockServer } from "@/server/config";
import { AppError } from "@/server/errors";
import { getProvider } from "@/server/providers";
import { RateLimiter } from "@/server/rate-limit";
import { searchStations } from "@/server/search";

const limiter = new RateLimiter();
const DEMO_RATE_LIMIT = 120;

// POST keeps coordinates out of URLs, and so out of access logs and history.
export async function POST(request: Request) {
  try {
    // Stops other websites from spending this app's quota through visitors' browsers.
    if (request.headers.get("sec-fetch-site") === "cross-site") throw new AppError("forbidden");

    const mode = getMode();
    const client = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
    limiter.check(client, mode === "live" ? getRateLimit() : DEMO_RATE_LIMIT);

    const body = await request.json().catch(() => null);
    const result = await searchStations(body, getProvider(), { mode, usingMockServer: usesMockServer() });
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const known = error instanceof AppError ? error : new AppError("internal");
    if (known !== error) console.error("[api/stations]", (error as Error).name, (error as Error).message);
    return Response.json({ error: { code: known.code, message: known.message } satisfies ApiError }, {
      status: known.status,
      headers: { "Cache-Control": "no-store" },
    });
  }
}
