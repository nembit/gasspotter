import type { Station } from "./types";

export function googleDirectionsUrl(station: Station): string {
  const params = new URLSearchParams({ api: "1", travelmode: "driving" });
  if (station.providerPlaceId) {
    params.set("destination", [station.name, station.address].filter(Boolean).join(", "));
    params.set("destination_place_id", station.providerPlaceId);
  } else {
    params.set("destination", `${station.lat},${station.lng}`);
  }
  return `https://www.google.com/maps/dir/?${params}`;
}

export function appleDirectionsUrl(station: Station): string {
  return `https://maps.apple.com/?${new URLSearchParams({
    daddr: `${station.lat},${station.lng}`,
    dirflg: "d",
  })}`;
}
