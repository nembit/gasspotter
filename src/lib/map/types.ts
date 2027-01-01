import type { LatLng } from "../geo";

/** Which map the browser should load. Google content may only appear on a Google map. */
export type MapConfig = { kind: "open" } | { kind: "google"; browserKey: string } | { kind: "none" };

export interface Padding {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface MapOptions {
  dark: boolean;
  /** The view stopped changing, and what changed it. */
  onSettle: (cause: "user" | "app" | "resize") => void;
  /** The map can't be shown at all. */
  onFail: () => void;
}

/** The small part of a map library this app needs. Pixels are relative to the map's top left. */
export interface MapHandle {
  fit: (center: LatLng, radiusMiles: number, padding: Padding) => void;
  /** Keeps the element centered on a point. Returns a function that removes it. */
  addMarker: (element: HTMLElement, at: LatLng) => () => void;
  project: (at: LatLng) => { x: number; y: number } | null;
  unproject: (x: number, y: number) => LatLng | null;
  destroy: () => void;
}

export type CreateMap = (container: HTMLElement, options: MapOptions) => Promise<MapHandle>;

/** Box around a circle, as [west, south, east, north]. */
export function boundsAround({ lat, lng }: LatLng, radiusMiles: number): [number, number, number, number] {
  const dLat = radiusMiles / 69;
  const dLng = radiusMiles / (69 * Math.cos((lat * Math.PI) / 180));
  return [lng - dLng, lat - dLat, lng + dLng, lat + dLat];
}
