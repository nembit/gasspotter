export const FUEL_GRADES = ["regular", "midgrade", "premium", "diesel"] as const;
export type FuelGrade = (typeof FUEL_GRADES)[number];

export const GRADE_LABELS: Record<FuelGrade, string> = {
  regular: "Regular",
  midgrade: "Midgrade",
  premium: "Premium",
  diesel: "Diesel",
};

export const RADIUS_OPTIONS = [1, 2, 5, 10, 15, 25] as const;
export type RadiusMiles = (typeof RADIUS_OPTIONS)[number];
export const MAX_RADIUS_MILES = 25;

export type SortMode = "price" | "value" | "distance";
export type DataMode = "demo" | "live";

export interface PriceObservation {
  grade: FuelGrade;
  /** Thousandths of a dollar, so $3.299 is exactly 3299. */
  priceMills: number;
  currency: "USD";
  unit: "gallon";
  paymentType: "unknown" | "cash" | "credit" | "membership";
  source: "demo" | "google_places" | "community";
  /** When the source observed the price. Null when unknown; never filled with the fetch time. */
  observedAt: string | null;
  /** When this app received it. Not evidence of freshness. */
  ingestedAt: string;
  verification: "fictional" | "provider_reported" | "community_confirmed";
  /** "display_only" data must not be stored (Google Places terms). */
  retention: "display_only" | "unrestricted";
}

/** What drivers say about one fuel at one station in the last 24 hours. */
export interface CommunityReport {
  priceMills: number;
  reportedAt: string;
  /** Separate devices that agree on this price. */
  reporters: number;
  confirmed: boolean;
  /** This device is one of them. */
  mine: boolean;
}

export interface Station {
  /** Stable across searches: "<provider>:<provider id>". */
  id: string;
  providerPlaceId: string | null;
  name: string;
  address: string | null;
  lat: number;
  lng: number;
  status: "operational" | "temporarily_closed" | "unknown";
  /** Straight-line distance from the searched point. */
  distanceMiles: number;
  prices: Partial<Record<FuelGrade, PriceObservation>>;
  /** Driver reports, whether or not they replaced the listed price. */
  reports?: Partial<Record<FuelGrade, CommunityReport>>;
  /** Taken off every price above, because of the driver's own loyalty cards. */
  discountMills?: number;
  mapsUri: string | null;
  attributions: { name: string; uri: string | null }[];
}

export interface SearchOrigin {
  lat: number;
  lng: number;
  label: string;
  kind: "device" | "typed";
  /** True when the user typed a city without a state and we picked the largest match. */
  assumedState: boolean;
}

/** "nearest" ranks by distance; "wide" asks for prominent stations across the whole radius. */
export type SearchScope = "nearest" | "wide";

export interface SearchResult {
  mode: DataMode;
  /** Live mode pointed at a local mock server. Prices are test data. */
  usingMockServer: boolean;
  origin: SearchOrigin;
  stations: Station[];
  coverage: {
    scope: SearchScope;
    /** The provider hit its result cap, so stations are probably missing. */
    capped: boolean;
    /** Distance to the farthest station returned. */
    reachMiles: number;
  };
  fetchedAt: string;
}

export type SearchRequest = {
  scope?: SearchScope;
  radiusMiles?: number;
} & ({ query: string } | { lat: number; lng: number });

export type ErrorCode =
  | "invalid_request"
  | "forbidden"
  | "location_not_found"
  | "outside_us"
  | "rate_limited"
  | "budget_exhausted"
  | "provider_quota"
  | "provider_auth"
  | "provider_timeout"
  | "provider_unavailable"
  | "provider_bad_response"
  | "not_configured"
  | "invalid_report"
  | "reports_unavailable"
  | "internal"
  // Raised in the browser only:
  | "offline"
  | "geo_denied"
  | "geo_unavailable"
  | "geo_timeout"
  | "geo_unsupported";

export interface ApiError {
  code: ErrorCode;
  message: string;
}
