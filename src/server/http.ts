import type { ApiError } from "@/lib/types";
import { AppError } from "./errors";

/** Stops other websites from using this API through visitors' browsers. */
export function assertSameSite(request: Request): void {
  if (request.headers.get("sec-fetch-site") === "cross-site") throw new AppError("forbidden");
}

export const clientKey = (request: Request) =>
  request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";

export function errorResponse(route: string, error: unknown): Response {
  const known = error instanceof AppError ? error : new AppError("internal");
  if (known !== error) console.error(`[${route}]`, (error as Error).name, (error as Error).message);
  return Response.json({ error: { code: known.code, message: known.message } satisfies ApiError }, {
    status: known.status,
    headers: { "Cache-Control": "no-store" },
  });
}
