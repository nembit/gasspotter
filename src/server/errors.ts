import type { ErrorCode } from "@/lib/types";

const DEFAULTS: Record<string, { status: number; message: string }> = {
  invalid_request: { status: 400, message: "That search wasn’t understood. Enter a ZIP code or city." },
  forbidden: { status: 403, message: "Requests from other sites aren’t allowed." },
  location_not_found: { status: 404, message: "We couldn’t find that place. Try a ZIP code, or a city and state." },
  outside_us: { status: 422, message: "Only US locations are supported for now." },
  rate_limited: { status: 429, message: "Too many searches in a short time. Wait a minute, then try again." },
  budget_exhausted: { status: 429, message: "The app has used its search allowance. Try again tomorrow." },
  provider_quota: { status: 429, message: "Google’s price lookup limit has been reached. Try again later." },
  provider_auth: { status: 502, message: "Google rejected this app’s API key. The site owner needs to check its setup." },
  provider_timeout: { status: 504, message: "Google took too long to answer. Try again." },
  provider_unavailable: { status: 502, message: "Google’s price lookup isn’t responding. Try again in a few minutes." },
  provider_bad_response: { status: 502, message: "Google sent back something we couldn’t read. Try again." },
  not_configured: { status: 503, message: "Live prices aren’t set up. The site owner needs to check the server settings." },
  invalid_report: { status: 400, message: "That price doesn’t look right. Enter it as shown on the sign, like 3.19." },
  reports_unavailable: { status: 503, message: "Reports can’t be saved right now. Try again later." },
  internal: { status: 500, message: "Something went wrong on our side. Try again." },
};

/** An error that is safe to show to users. Anything else becomes "internal". */
export class AppError extends Error {
  readonly status: number;
  constructor(readonly code: ErrorCode, message?: string) {
    super(message ?? DEFAULTS[code].message);
    this.name = "AppError";
    this.status = DEFAULTS[code].status;
  }
}
