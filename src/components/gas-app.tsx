"use client";
import { ChevronDown, ChevronUp, CircleAlert, MapPin, RefreshCw, Star, TriangleAlert, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { brand } from "@/config/brand";
import { formatMiles } from "@/lib/geo";
import type { MapConfig } from "@/lib/map/types";
import { formatPrice } from "@/lib/price";
import {
  DEFAULT_PREFERENCES, NO_RECENTS, NO_SAVED, parsePreferences, parseRecents, parseSaved, type Preferences,
} from "@/lib/preferences";
import { nearestPriced, pickBest, radiusToReach, sortStations, tripCost, withinRadius } from "@/lib/stations";
import {
  FUEL_GRADES, GRADE_LABELS, MAX_RADIUS_MILES, RADIUS_OPTIONS,
  type ApiError, type DataMode, type SearchResult, type Station,
} from "@/lib/types";
import { canRetry, useStationSearch, type SearchKind } from "@/lib/use-station-search";
import { useStoredState } from "@/lib/use-stored-state";
import { BestStation } from "./best-station";
import { NumberField } from "./number-field";
import { SearchForm } from "./search-form";
import { Segmented } from "./segmented";
import { StationDialog } from "./station-dialog";
import { StationMap, type Camera } from "./station-map";
import { StationRow } from "./station-row";

const GRADE_OPTIONS = FUEL_GRADES.map((value) => ({ value, label: GRADE_LABELS[value] }));
const DISTANCE_OPTIONS = RADIUS_OPTIONS.map((value) => ({
  value,
  label: String(value),
  spoken: `${value} ${value === 1 ? "mile" : "miles"}`,
}));
const SORT_OPTIONS = [
  { value: "price", label: "Lowest price" },
  { value: "value", label: "Best value" },
  { value: "distance", label: "Nearest" },
] as const;
const RECENTS_KEY = "gas:recents";
const ROWS_AT_FIRST = 30;

export function GasApp({ mode, usingMockServer, mapConfig }: {
  mode: DataMode;
  usingMockServer: boolean;
  mapConfig: MapConfig;
}) {
  const [preferences, setPreferences] = useStoredState("gas:preferences", DEFAULT_PREFERENCES, parsePreferences);
  const [recents, setRecents] = useStoredState(RECENTS_KEY, NO_RECENTS, parseRecents);
  const [savedIds, setSavedIds] = useStoredState("gas:saved", NO_SAVED, parseSaved);
  const [savedOnly, setSavedOnly] = useState(false);
  const [editing, setEditing] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [camera, setCamera] = useState<Camera | null>(null);
  const [mapFailed, setMapFailed] = useState(false);
  const now = useNow();
  const { grade, radius, sort } = preferences;
  const update = (patch: Partial<Preferences>) => setPreferences({ ...preferences, ...patch });

  const onFound = useCallback(
    (found: SearchResult, kind: SearchKind) => {
      setEditing(false);
      setShowAll(false);
      // After "Search this area" the map is already where the user put it.
      if (kind.via !== "area") setCamera({ center: found.origin, radius });
      if (kind.via === "text") {
        setRecents([kind.query, ...recents.filter((r) => r.toLowerCase() !== kind.query.toLowerCase())].slice(0, 3));
      }
    },
    [radius, recents, setRecents],
  );
  const search = useStationSearch(onFound);
  const { result, busy, error } = search;
  useOpeningSearch(search.searchDevice, search.searchText);

  const setRadius = (radius: Preferences["radius"]) => {
    update({ radius });
    setShowAll(false);
    if (result) setCamera({ center: result.origin, radius });
  };

  const nearby = useMemo(() => (result ? withinRadius(result.stations, radius) : []), [result, radius]);
  const savedNearby = useMemo(() => nearby.filter((s) => savedIds.includes(s.id)), [nearby, savedIds]);
  const showingSaved = savedOnly && savedNearby.length > 0;
  const inRange = showingSaved ? savedNearby : nearby;
  const { gallons, mpg } = preferences;
  const trip = useMemo(() => (sort === "value" ? { gallons, mpg } : null), [sort, gallons, mpg]);
  const best = useMemo(() => pickBest(inRange, grade, now, trip ?? undefined), [inRange, grade, now, trip]);
  // Unless sorted by distance, the sign already is the first entry, so the list continues after it.
  const listed = useMemo(
    () => sortStations(inRange, grade, sort, trip ?? undefined).filter((s) => sort === "distance" || s.id !== best?.station.id),
    [inRange, grade, sort, trip, best],
  );
  const rows = showAll ? listed : listed.slice(0, ROWS_AT_FIRST);
  const open = result?.stations.find((s) => s.id === openId) ?? null;

  const loading = busy === "searching" || (busy === "locating" && result !== null);
  const started = result !== null || loading;
  const hasMap = mapConfig.kind !== "none" && !mapFailed;
  const [topBar, topInset, measureTopInset] = useFloatingHeight();

  const form = (onSign: boolean) => (
    <SearchForm busy={busy} recents={recents} onSign={onSign} onText={search.searchText} onDevice={search.searchDevice} />
  );
  const errorNotice = error && (
    <ErrorNotice error={error} onRetry={canRetry(error) && busy === null ? search.retry : undefined}>
      {result && !loading && `Still showing ${result.origin.label}, checked at ${formatTime(result.fetchedAt)}.`}
    </ErrorNotice>
  );

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <DataBanner mode={mode} usingMockServer={usingMockServer} />
      <div className={`relative min-h-0 flex-1 lg:flex ${hasMap ? "" : "max-lg:flex max-lg:flex-col lg:justify-center"}`}>
        {/* On phones this wrapper disappears: the bar floats over the map and the results become a sheet. */}
        <main className="max-lg:contents lg:relative lg:z-10 lg:flex lg:w-[26rem] lg:shrink-0 lg:flex-col lg:bg-page lg:shadow-xl">
          <div
            ref={topBar}
            className={`z-30 space-y-2 p-3 lg:space-y-4 lg:p-5 lg:pb-0 ${
              hasMap ? "max-lg:pointer-events-none max-lg:absolute max-lg:inset-x-0 max-lg:top-0 max-lg:*:pointer-events-auto" : ""
            }`}
          >
            {!started ? (
              <>
                <Brand className="max-lg:hidden" />
                <div className="sign p-6 max-lg:shadow-xl">
                  <h1 className="font-sign text-5xl leading-[0.95] font-bold text-balance">Find the cheapest gas nearby</h1>
                  <div className="mt-5">{form(true)}</div>
                </div>
                {errorNotice}
                <p className="text-sm text-muted max-lg:hidden">Free, with no account. Stations can’t pay to rank higher.</p>
              </>
            ) : (
              <>
                <h1 className="sr-only">Gas prices{result && `: ${result.origin.label}`}</h1>
                <Brand className="max-lg:hidden" />
                <div className="max-lg:rounded-2xl max-lg:border max-lg:border-line max-lg:bg-surface max-lg:shadow-md">
                  <button
                    type="button"
                    aria-expanded={editing}
                    onClick={() => setEditing(!editing)}
                    className="flex min-h-12 w-full items-center gap-2 text-left max-lg:px-3.5"
                  >
                    <MapPin className="size-5 shrink-0 text-accent" aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate text-lg font-semibold">
                      {loading || !result ? "Searching…" : result.origin.label}
                    </span>
                    <span className="flex items-center gap-1 font-medium text-accent">
                      {editing ? "Close" : "Change"}
                      {editing ? <X className="size-4" aria-hidden="true" /> : <ChevronDown className="size-4" aria-hidden="true" />}
                    </span>
                  </button>
                  {editing && <div className="pt-1 pb-3 max-lg:px-3.5">{form(false)}</div>}
                </div>
                <div className="max-lg:rounded-xl max-lg:shadow-md">
                  <Segmented legend="Fuel" hideLegend name="grade" options={GRADE_OPTIONS} value={grade} onChange={(grade) => update({ grade })} />
                </div>
                {errorNotice}
              </>
            )}
          </div>

          {started && (
            <Sheet floating={hasMap} open={sheetOpen} onOpen={setSheetOpen} busy={loading}>
              {loading || !result ? (
                <LoadingResults />
              ) : (
                <>
                  <p className="sr-only" role="status">{summarize(inRange, best?.station ?? null, grade, radius, trip !== null)}</p>
                  {best ? (
                    <BestStation pick={best} grade={grade} now={now} trip={trip} onDetails={() => setOpenId(best.station.id)} />
                  ) : inRange.length === 0 ? (
                    <NoStations stations={result.stations} radius={radius} place={result.origin.label} onRadius={setRadius} />
                  ) : (
                    <p className="rounded-xl border border-line bg-surface p-4">
                      No {GRADE_LABELS[grade].toLowerCase()} prices here right now. Try a longer distance or another fuel.
                    </p>
                  )}

                  <div className={`space-y-4 ${hasMap && !sheetOpen ? "max-lg:invisible" : ""}`}>
                    {result.origin.assumedState && (
                      <p className="text-sm text-muted">Showing {result.origin.label}. Not the right one? Search again with the state.</p>
                    )}
                    {search.accuracyMiles !== null && search.accuracyMiles > 2 && (
                      <p className="text-sm text-warn">
                        Your device’s location may be off by {formatMiles(search.accuracyMiles)}. A ZIP code will be more exact.
                      </p>
                    )}
                    <Segmented legend="Distance in miles" name="radius" options={DISTANCE_OPTIONS} value={radius} onChange={setRadius} />

                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h2 className="text-lg leading-tight font-semibold">
                          {inRange.length} {showingSaved && "saved "}{inRange.length === 1 ? "station" : "stations"} within {radius} mi
                        </h2>
                        {result.mode === "live" && (
                          <p className="text-sm text-muted">
                            From <span translate="no" className="google-attribution">Google Maps</span>
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={search.refresh}
                        disabled={busy !== null}
                        className="flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm text-muted disabled:opacity-70"
                      >
                        <span>
                          <span className="sr-only">Refresh prices. </span>
                          {busy === "refreshing" ? "Checking…" : `Checked ${formatTime(result.fetchedAt)}`}
                        </span>
                        <RefreshCw className={`size-4.5 text-accent ${busy === "refreshing" ? "animate-spin" : ""}`} aria-hidden="true" />
                      </button>
                    </div>

                    {inRange.length > 0 && (
                      <Segmented legend="Sort by" hideLegend name="sort" options={SORT_OPTIONS} value={sort} onChange={(sort) => update({ sort })} />
                    )}
                    {trip && inRange.length > 0 && (
                      <div>
                        <div className="grid grid-cols-2 gap-2">
                          <NumberField label="Gallons to buy" value={gallons} onChange={(gallons) => update({ gallons })} />
                          <NumberField label="Your MPG" value={mpg} onChange={(mpg) => update({ mpg })} />
                        </div>
                        <p className="mt-2 text-sm text-muted">Counts the gas for a straight-line trip there and back. Real drives are longer.</p>
                      </div>
                    )}
                    {savedNearby.length > 0 && (
                      <button
                        type="button"
                        aria-pressed={showingSaved}
                        onClick={() => setSavedOnly(!savedOnly)}
                        className={`flex min-h-11 items-center gap-2 rounded-xl px-4 font-medium ${showingSaved ? "bg-accent text-accent-ink" : "bg-control"}`}
                      >
                        <Star className={`size-4 ${showingSaved ? "fill-current" : ""}`} aria-hidden="true" />
                        Saved only ({savedNearby.length})
                      </button>
                    )}
                    {rows.length > 0 && (
                      <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
                        {rows.map((station) => (
                          <StationRow key={station.id} station={station} grade={grade} now={now} saved={savedIds.includes(station.id)} tripMills={trip && tripCost(station, grade, trip)} onDetails={() => setOpenId(station.id)} />
                        ))}
                      </ul>
                    )}
                    {rows.length < listed.length && (
                      <button type="button" onClick={() => setShowAll(true)} className="min-h-12 w-full rounded-xl bg-control font-semibold">
                        Show {listed.length - rows.length} more
                      </button>
                    )}
                    <CoverageNote
                      capped={result.coverage.capped}
                      reachMiles={result.coverage.reachMiles}
                      radius={radius}
                      wideRadius={search.wideRadius}
                      busy={busy !== null}
                      widening={busy === "widening"}
                      onWiden={() => search.widen(radius)}
                    />
                    <p className="text-sm text-muted">Distances are straight-line estimates. Check the price at the pump before you fill up.</p>
                  </div>
                </>
              )}
            </Sheet>
          )}
        </main>

        {hasMap && (
          // Stops above the collapsed sheet, so the map's credits are never covered.
          <div className={`absolute inset-x-0 top-0 lg:static lg:relative lg:flex-1 ${started ? "bottom-[13.25rem] lg:bottom-0" : "bottom-0"}`}>
            <StationMap
              config={mapConfig}
              camera={camera}
              origin={result?.origin ?? null}
              stations={inRange}
              bestId={best?.station.id ?? null}
              grade={grade}
              now={now}
              busy={busy !== null}
              topInset={topInset}
              measureTopInset={measureTopInset}
              onSelect={setOpenId}
              onSearchArea={(center, radius) => {
                update({ radius });
                search.searchArea(center);
              }}
              onFail={() => setMapFailed(true)}
            />
          </div>
        )}
      </div>

      {open && (
        <StationDialog
          station={open}
          reference={nearestPriced(result!.stations, grade)}
          grade={grade}
          now={now}
          preferences={preferences}
          saved={savedIds.includes(open.id)}
          onToggleSaved={() =>
            setSavedIds(savedIds.includes(open.id) ? savedIds.filter((id) => id !== open.id) : [open.id, ...savedIds].slice(0, 200))
          }
          onReported={(grade, report) => search.addReport(open.id, grade, report)}
          onPreferences={setPreferences}
          onClose={() => setOpenId(null)}
        />
      )}
    </div>
  );
}

/**
 * Fills the map as soon as the app opens: the device's location if the user already
 * allowed it, otherwise their last typed search. Never triggers a permission prompt.
 */
function useOpeningSearch(searchDevice: () => void, searchText: (query: string) => void) {
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    void (async () => {
      const permission = await navigator.permissions?.query({ name: "geolocation" }).catch(() => null);
      if (permission?.state === "granted") return searchDevice();
      let last: string | undefined;
      try {
        last = parseRecents(JSON.parse(localStorage.getItem(RECENTS_KEY) ?? "[]"))[0];
      } catch {
        // Storage blocked or corrupt: show the search form.
      }
      if (last) searchText(last);
    })();
  }, [searchDevice, searchText]);
}

/** Height of the bar floating over the map. Zero on large screens, where nothing overlaps it. */
function useFloatingHeight() {
  const ref = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(0);
  const measure = useCallback(() => {
    const bar = ref.current;
    return bar && getComputedStyle(bar).position === "absolute" ? bar.offsetHeight : 0;
  }, []);
  useEffect(() => {
    const onChange = () => setHeight(measure());
    const observer = new ResizeObserver(onChange);
    observer.observe(ref.current!);
    window.addEventListener("resize", onChange);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", onChange);
    };
  }, [measure]);
  return [ref, height, measure] as const;
}

/** Results panel: a pull-up sheet over the map on phones, a plain column on large screens. */
function Sheet({ floating, open, onOpen, busy, children }: {
  floating: boolean;
  open: boolean;
  onOpen: (open: boolean) => void;
  busy: boolean;
  children: React.ReactNode;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const dragStart = useRef<number | null>(null);
  const dragged = useRef(false);
  const set = (next: boolean) => {
    if (!next) scroller.current?.scrollTo({ top: 0 });
    onOpen(next);
  };
  return (
    <div
      aria-busy={busy}
      className={`flex min-h-0 flex-col lg:flex-1 ${
        floating
          ? `max-lg:absolute max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-20 max-lg:rounded-t-2xl max-lg:bg-page max-lg:shadow-[0_-6px_24px_rgb(0_0_0/0.18)] max-lg:transition-[height] max-lg:duration-200 motion-reduce:transition-none ${
              open ? "max-lg:h-[calc(100%-8.75rem)]" : "max-lg:h-[13.5rem]"
            }`
          : "max-lg:flex-1"
      }`}
    >
      {floating && (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => {
            if (!dragged.current) set(!open);
            dragged.current = false;
          }}
          onPointerDown={(e) => {
            dragStart.current = e.clientY;
            dragged.current = false;
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (dragStart.current === null) return;
            const distance = e.clientY - dragStart.current;
            if (Math.abs(distance) < 24) return;
            dragged.current = true;
            dragStart.current = null;
            set(distance < 0);
          }}
          onPointerUp={() => (dragStart.current = null)}
          onPointerCancel={() => (dragStart.current = null)}
          className="flex min-h-9 shrink-0 touch-none items-center justify-center gap-1 text-sm font-medium text-muted lg:hidden"
        >
          {open ? <ChevronDown className="size-4" aria-hidden="true" /> : <ChevronUp className="size-4" aria-hidden="true" />}
          {open ? "Show map" : "Show list"}
        </button>
      )}
      <div
        ref={scroller}
        className={`min-h-0 flex-1 space-y-4 px-3 pb-8 lg:overflow-y-auto lg:p-5 ${
          !floating || open ? "overflow-y-auto overscroll-contain" : "overflow-hidden"
        }`}
      >
        {children}
      </div>
    </div>
  );
}

function Brand({ className = "" }: { className?: string }) {
  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      <LogoMark />
      <span className="text-xl font-semibold tracking-tight">{brand.name}</span>
    </div>
  );
}

function DataBanner({ mode, usingMockServer }: { mode: DataMode; usingMockServer: boolean }) {
  if (mode === "live" && !usingMockServer) return null;
  return (
    <p className="z-40 shrink-0 bg-caution px-4 py-2 text-center text-sm font-medium text-caution-ink">
      {usingMockServer ? "Test server: these stations and prices are made up." : "Demo mode: these stations and prices are fictional."}
    </p>
  );
}

function ErrorNotice({ error, onRetry, children }: { error: ApiError; onRetry?: () => void; children?: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Braces matter: newer browsers return a Promise here, which React would call as cleanup.
    void box.current?.scrollIntoView({ block: "nearest" });
  }, [error]);
  return (
    <div ref={box} role="alert" className="flex scroll-mt-14 items-start gap-3 rounded-2xl border border-danger bg-surface p-4">
      <CircleAlert className="mt-0.5 size-5 shrink-0 text-danger" aria-hidden="true" />
      <div>
        <p className="font-medium">{error.message}</p>
        {children && <p className="mt-0.5 text-sm text-muted">{children}</p>}
        {onRetry && (
          <button type="button" onClick={onRetry} className="mt-2 min-h-11 rounded-xl bg-control px-4 font-semibold">
            Try again
          </button>
        )}
      </div>
    </div>
  );
}

function NoStations({ stations, radius, place, onRadius }: {
  stations: Station[];
  radius: number;
  place: string;
  onRadius: (radius: Preferences["radius"]) => void;
}) {
  const wider = stations.length > 0 ? radiusToReach(stations) : null;
  const nearest = Math.min(...stations.map((s) => s.distanceMiles));
  return (
    <div className="rounded-2xl border border-line bg-surface p-6">
      <p className="text-lg font-semibold">
        {wider ? `Nothing within ${radius} ${radius === 1 ? "mile" : "miles"}` : `No gas stations found within ${MAX_RADIUS_MILES} miles`}
      </p>
      <p className="mt-1 text-muted">
        {wider ? `The nearest station is ${formatMiles(nearest)} away.` : `Try a different place than ${place}.`}
      </p>
      {wider && (
        <button type="button" onClick={() => onRadius(wider)} className="mt-4 min-h-12 rounded-xl bg-accent px-5 font-semibold text-accent-ink">
          Show stations within {wider} miles
        </button>
      )}
    </div>
  );
}

/** Says plainly when the provider's result cap means stations are missing. */
function CoverageNote({ capped, reachMiles, radius, wideRadius, busy, widening, onWiden }: {
  capped: boolean;
  reachMiles: number;
  radius: number;
  wideRadius: number;
  busy: boolean;
  widening: boolean;
  onWiden: () => void;
}) {
  if (!capped || reachMiles >= radius) return null;
  const searchedWide = wideRadius >= radius;
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-line bg-surface p-4">
      <TriangleAlert className="mt-0.5 size-5 shrink-0 text-warn" aria-hidden="true" />
      <div>
        <p>
          {searchedWide
            ? `Beyond ${formatMiles(reachMiles)}, only some larger stations are listed.`
            : `Google lists 20 stations per search, and the nearest 20 end ${formatMiles(reachMiles)} away.`}
        </p>
        {!searchedWide && (
          <button type="button" onClick={onWiden} disabled={busy} className="mt-2 min-h-11 rounded-xl bg-control px-4 font-semibold disabled:opacity-70">
            {widening ? "Looking…" : `Add stations up to ${radius} miles out`}
          </button>
        )}
      </div>
    </div>
  );
}

function LoadingResults() {
  return (
    <div>
      <p role="status" className="sr-only">Loading gas prices</p>
      <div className="skeleton space-y-4" aria-hidden="true">
        <div className="h-40 rounded-2xl bg-control" />
        <div className="divide-y divide-line rounded-2xl border border-line bg-surface">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="flex items-center gap-5 px-5 py-4">
              <div className="h-9 w-20 rounded-lg bg-control" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-2/3 rounded bg-control" />
                <div className="h-3.5 w-1/2 rounded bg-control" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** A fuel drop that doubles as an upside-down map pin. */
function LogoMark() {
  return (
    <svg viewBox="0 0 64 64" className="size-9" aria-hidden="true">
      <rect width="64" height="64" rx="15" fill="var(--sign)" />
      <rect x="4.5" y="4.5" width="55" height="55" rx="11" fill="none" stroke="var(--sign-ink)" strokeWidth="2.5" />
      <path fill="var(--sign-ink)" d="M32 13C32 13 19 28.5 19 38a13 13 0 0 0 26 0C45 28.5 32 13 32 13Z" />
      <circle cx="32" cy="38" r="5" fill="var(--sign)" />
    </svg>
  );
}

function summarize(stations: Station[], best: Station | null, grade: Preferences["grade"], radius: number, byValue: boolean): string {
  const count = `${stations.length} ${stations.length === 1 ? "station" : "stations"} within ${radius} miles.`;
  const price = best?.prices[grade];
  return price ? `${count} ${byValue ? "Best value for" : "Lowest price for"} ${GRADE_LABELS[grade].toLowerCase()}: ${formatPrice(price.priceMills)} at ${best!.name}.` : count;
}

const formatTime = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

/** Current time, updated each minute so "12 min ago" labels stay true. */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}
