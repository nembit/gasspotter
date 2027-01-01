import { getMode, getRateLimit, usesMockServer } from "@/server/config";
import { readDevice } from "@/server/device";
import { assertSameSite, clientKey, errorResponse } from "@/server/http";
import { getProvider } from "@/server/providers";
import { RateLimiter } from "@/server/rate-limit";
import { getReportStore } from "@/server/report-store";
import { searchStations } from "@/server/search";

const limiter = new RateLimiter();
const DEMO_RATE_LIMIT = 120;

// POST keeps coordinates out of URLs, and so out of access logs and history.
export async function POST(request: Request) {
  try {
    assertSameSite(request);
    const mode = getMode();
    limiter.check(clientKey(request), mode === "live" ? getRateLimit() : DEMO_RATE_LIMIT);

    const body = await request.json().catch(() => null);
    const result = await searchStations(body, getProvider(), { mode, usingMockServer: usesMockServer() });
    const stations = await getReportStore().attach(result.stations, readDevice(request));
    return Response.json({ ...result, stations }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return errorResponse("api/stations", error);
  }
}
