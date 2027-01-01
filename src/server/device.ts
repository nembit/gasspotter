const COOKIE = "gas_device";
const YEAR = 365 * 24 * 3600;

/** Random ID that tells one reporter from another. Set on the first report, never while browsing. */
export function readDevice(request: Request): string | null {
  const match = /(?:^|;\s*)gas_device=([0-9a-f-]{36})(?:;|$)/.exec(request.headers.get("cookie") ?? "");
  return match?.[1] ?? null;
}

export function deviceCookie(id: string, request: Request): string {
  // Based on the real connection: a Secure cookie sent over plain HTTP is dropped, which
  // would make one phone look like a new reporter every time.
  const https = request.headers.get("x-forwarded-proto")?.split(",")[0].trim() === "https";
  const secure = https ? "; Secure" : "";
  return `${COOKIE}=${id}; Path=/; Max-Age=${YEAR}; HttpOnly; SameSite=Strict${secure}`;
}
