import type { LatLng } from "@/lib/geo";
import type { SearchScope, Station } from "@/lib/types";

export interface StationQuery {
  center: LatLng;
  radiusMiles: number;
  scope: SearchScope;
}

export interface StationBatch {
  stations: Station[];
  /** The provider returned as many results as it is able to. */
  capped: boolean;
}

/** Add a data source by implementing this and returning it from getProvider(). */
export interface FuelDataProvider {
  findStations(query: StationQuery): Promise<StationBatch>;
  /** Resolve text the offline place table doesn't know. Null when there is no match. */
  geocode(text: string): Promise<(LatLng & { label: string }) | null>;
}
