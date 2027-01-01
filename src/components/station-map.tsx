"use client";
import { Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { distanceMiles, type LatLng } from "@/lib/geo";
import { getFreshness } from "@/lib/freshness";
import { createGoogleMap } from "@/lib/map/google-map";
import { pickLabels } from "@/lib/map/labels";
import { createOpenMap } from "@/lib/map/open-map";
import type { MapConfig, MapHandle, Padding } from "@/lib/map/types";
import { formatPrice } from "@/lib/price";
import { sortStations } from "@/lib/stations";
import { RADIUS_OPTIONS, type FuelGrade, type RadiusMiles, type Station } from "@/lib/types";
import { Price } from "./price";

/** What the map should show. A new object moves the map, even to the same place. */
export interface Camera {
  center: LatLng;
  radius: number;
}

export function StationMap({ config, dark, camera, origin, stations, bestId, grade, now, busy, topInset, measureTopInset, onSelect, onSearchArea, onFail }: {
  config: MapConfig;
  dark: boolean;
  camera: Camera | null;
  origin: LatLng | null;
  stations: Station[];
  bestId: string | null;
  grade: FuelGrade;
  now: number;
  busy: boolean;
  /** Height covered by controls floating over the top of the map. */
  topInset: number;
  /** Reads that height directly, for use before the next render catches up. */
  measureTopInset: () => number;
  onSelect: (id: string) => void;
  onSearchArea: (center: LatLng, radius: RadiusMiles) => void;
  onFail: () => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<MapHandle | null>(null);
  /** Goes up each time the view settles, so tag placement is worked out again. */
  const [view, setView] = useState(0);
  const [moved, setMoved] = useState(false);
  const fail = useRef(onFail);
  useEffect(() => {
    fail.current = onFail;
  });

  const browserKey = config.kind === "google" ? config.browserKey : null;
  useEffect(() => {
    let stopped = false;
    let handle: MapHandle | null = null;
    // A fresh element each time: map libraries don't clean up their container fully.
    const element = document.createElement("div");
    element.style.cssText = "position:absolute;inset:0";
    container.current!.append(element);

    const create = browserKey ? createGoogleMap(browserKey) : createOpenMap;
    create(element, {
      dark,
      onSettle(cause) {
        if (stopped) return;
        setView((n) => n + 1);
        // When the app moves the map it is to match a search, so there is nothing new to search.
        if (cause !== "resize") setMoved(cause === "user");
      },
      onFail: () => !stopped && fail.current(),
    }).then(
      (created) => {
        if (stopped) return created.destroy();
        handle = created;
        setMap(created);
      },
      () => !stopped && fail.current(),
    );
    return () => {
      stopped = true;
      handle?.destroy();
      element.remove();
      setMap(null);
    };
  }, [browserKey, dark]);

  useEffect(() => {
    if (!map || !camera) return;
    const padding: Padding = { top: measureTopInset() + 36, right: 28, bottom: 28, left: 28 };
    map.fit(camera.center, camera.radius, padding);
  }, [map, camera, measureTopInset]);

  const ranked = useMemo(() => {
    const byPrice = sortStations(stations, grade, "price").filter((s) => s.prices[grade]);
    return byPrice.sort((a, b) => Number(b.id === bestId) - Number(a.id === bestId));
  }, [stations, grade, bestId]);
  const labeled = useMemo(() => {
    void view;
    if (!map) return new Set<string>();
    return pickLabels(
      ranked.flatMap((s) => {
        const point = map.project(s);
        return point ? [{ id: s.id, x: point.x, y: point.y }] : [];
      }),
    );
  }, [map, ranked, view]);

  /** Middle of the uncovered part of the map, and how far it reaches. */
  const visibleArea = () => {
    const box = container.current?.getBoundingClientRect();
    if (!map || !box) return null;
    const y = (box.height + topInset) / 2;
    const center = map.unproject(box.width / 2, y);
    const side = map.unproject(0, y);
    const top = map.unproject(box.width / 2, topInset);
    if (!center || !side || !top) return null;
    return { center, reach: Math.min(distanceMiles(center, side), distanceMiles(center, top)) };
  };
  const searchHere = () => {
    const area = visibleArea();
    if (!area) return;
    setMoved(false);
    // Largest distance that fits on screen, so the cheapest station is never out of view.
    onSearchArea(area.center, RADIUS_OPTIONS.findLast((r) => r <= area.reach) ?? 1);
  };

  return (
    <div className="absolute inset-0 isolate bg-control" role="region" aria-label="Map. Every station on it is also in the list.">
      <div ref={container} className="absolute inset-0" />
      {map && origin && (
        <MapPin map={map} at={origin} layer={0}>
          <span className="absolute size-5 -translate-1/2 rounded-full border-[5px] border-white bg-[#1668c7] shadow-md" />
        </MapPin>
      )}
      {map &&
        stations.map((station) => {
          const price = station.prices[grade];
          const isBest = station.id === bestId;
          const showTag = price && labeled.has(station.id);
          const old = price && getFreshness(price.observedAt, now).level !== "recent" && !isBest;
          return (
            <MapPin key={station.id} map={map} at={station} layer={isBest ? 3 : showTag ? 2 : 1}>
              {/* Out of the tab order: the list offers the same stations to keyboard users. */}
              <button
                type="button"
                tabIndex={-1}
                onClick={() => onSelect(station.id)}
                aria-label={`${station.name}, ${price ? formatPrice(price.priceMills) : "price unavailable"}`}
                className="absolute grid min-h-7 min-w-7 -translate-1/2 place-items-center"
              >
                {showTag ? (
                  <span
                    className={
                      isBest
                        ? "rounded-lg border-2 border-sign-ink bg-sign px-2 py-1 text-[1.75rem] text-sign-ink shadow-lg ring-2 ring-sign"
                        : `rounded-md border border-line bg-surface px-1.5 py-1 text-xl shadow-md ${old ? "text-muted" : "text-ink"}`
                    }
                  >
                    <Price mills={price.priceMills} />
                  </span>
                ) : (
                  <span className={`size-3.5 rounded-full border-2 border-surface shadow-sm ${price ? "bg-accent" : "bg-muted"}`} />
                )}
              </button>
            </MapPin>
          );
        })}

      {map && moved && !busy && origin && (
        <button
          type="button"
          onClick={searchHere}
          style={{ top: topInset + 12 }}
          className="absolute left-1/2 z-10 flex min-h-11 -translate-x-1/2 items-center gap-2 rounded-full bg-accent px-5 font-semibold whitespace-nowrap text-accent-ink shadow-lg transition-colors hover:bg-accent/90"
        >
          <Search className="size-4.5" aria-hidden="true" />
          Search this area
        </button>
      )}
    </div>
  );
}

function MapPin({ map, at, layer, children }: { map: MapHandle; at: LatLng; layer: number; children: React.ReactNode }) {
  const [element] = useState(() => document.createElement("div"));
  const { lat, lng } = at;
  useEffect(() => map.addMarker(element, { lat, lng }), [map, element, lat, lng]);
  useEffect(() => setLayer(element, layer), [element, layer]);
  return createPortal(children, element);
}

function setLayer(element: HTMLElement, layer: number) {
  element.style.zIndex = String(layer);
}
