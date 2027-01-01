import { randomUUID } from "node:crypto";
import { z } from "zod";
import { isPlausiblePrice } from "@/lib/reports";
import { FUEL_GRADES } from "@/lib/types";
import { getMode } from "@/server/config";
import { deviceCookie, readDevice } from "@/server/device";
import { AppError } from "@/server/errors";
import { assertSameSite, clientKey, errorResponse } from "@/server/http";
import { RateLimiter } from "@/server/rate-limit";
import { getReportStore } from "@/server/report-store";

const limiter = new RateLimiter();
const REPORTS_PER_MINUTE = 8;

const reportSchema = z.strictObject({
  stationId: z.string().max(300).regex(/^(demo|google):[\w.,:-]+$/),
  grade: z.enum(FUEL_GRADES),
  priceMills: z.number().refine(isPlausiblePrice),
});

export async function POST(request: Request) {
  try {
    assertSameSite(request);
    limiter.check(clientKey(request), REPORTS_PER_MINUTE);
    const parsed = reportSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) throw new AppError("invalid_report");
    const expected = getMode() === "demo" ? "demo:" : "google:";
    if (!parsed.data.stationId.startsWith(expected)) throw new AppError("invalid_report");

    const device = readDevice(request) ?? randomUUID();
    const report = await getReportStore().add({ ...parsed.data, device });
    return Response.json(report, {
      headers: { "Cache-Control": "no-store", "Set-Cookie": deviceCookie(device, request) },
    });
  } catch (error) {
    return errorResponse("api/reports", error);
  }
}
