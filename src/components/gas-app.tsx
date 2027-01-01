"use client";
import { ChevronDown, CircleAlert, MapPin, RefreshCw, TriangleAlert } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { brand } from "@/config/brand";
import { formatMiles } from "@/lib/geo";
import { formatPrice } from "@/lib/price";
import {
  DEFAULT_PREFERENCES, NO_RECENTS, parsePreferences, parseRecents, type Preferences,
} from "@/lib/preferences";
import { nearestPriced, pickBest, radiusToReach, sortStations, withinRadius } from "@/lib/stations";
import { FUEL_GRADES, GRADE_LABELS, MAX_RADIUS_MILES, RADIUS_OPTIONS, type ApiError, type DataMode, type Station } from "@/lib/types";
import { canRetry, useStationSearch } from "@/lib/use-station-search";
import { useStoredState } from "@/lib/use-stored-state";
import { BestStation } from "./best-station";
import { SearchForm } from "./search-form";
import { Segmented } from "./segmented";
import { StationDialog } from "./station-dialog";
import { StationRow } from "./station-row";

const GRADE_OPTIONS = FUEL_GRADES.map((value) => ({ value, label: GRADE_LABELS[value] }));
const DISTANCE_OPTIONS = RADIUS_OPTIONS.map((value) => ({
  value,
  label: String(value),
  spoken: `${value} ${value === 1 ? "mile" : "miles"}`,
}));
const SORT_OPTIONS = [
  { value: "price", label: "Lowest price" },
  { value: "distance", label: "Nearest" },
] as const;

export function GasApp({ mode, usingMockServer }: { mode: DataMode; usingMockServer: boolean }) {
  const [preferences, setPreferences] = useStoredState("gas:preferences", DEFAULT_PREFERENCES, parsePreferences);
  const [recents, setRecents] = useStoredState("gas:recents", NO_RECENTS, parseRecents);
  const [editing, setEditing] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const now = useNow();

  const remember = useCallback(
    (query: string) => {
      setRecents([query, ...recents.filter((r) => r.toLowerCase() !== query.toLowerCase())].slice(0, 3));
      setEditing(false);
    },
    [recents, setRecents],
  );
  const search = useStationSearch(remember);
  const { result, busy, error } = search;
  const { grade, radius, sort } = preferences;
  const update = (patch: Partial<Preferences>) => setPreferences({ ...preferences, ...patch });

  const inRange = useMemo(() => (result ? withinRadius(result.stations, radius) : []), [result, radius]);
  const best = useMemo(() => pickBest(inRange, grade, now), [inRange, grade, now]);
  // Sorted by price, the sign already is the first entry, so the list continues after it.
  const listed = useMemo(
    () => sortStations(inRange, grade, sort).filter((s) => sort === "distance" || s.id !== best?.station.id),
    [inRange, grade, sort, best],
  );
  const open = result?.stations.find((s) => s.id === openId) ?? null;

  const loading = busy === "searching" || (busy === "locating" && result !== null);
  const form = (onSign: boolean) => (
    <SearchForm
      busy={busy}
      recents={recents}
      onSign={onSign}
      onText={search.searchText}
      onDevice={() => {
        setEditing(false);
        search.searchDevice();
      }}
    />
  );
  const errorNotice = error && (
    <ErrorNotice error={error} onRetry={canRetry(error) && busy === null ? search.retry : undefined}>
      {result && !loading && `Still showing ${result.origin.label}, checked at ${formatTime(result.fetchedAt)}.`}
    </ErrorNotice>
  );

  return (
    <>
      <DataBanner mode={mode} usingMockServer={usingMockServer} />
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 pt-4 sm:px-6">
        <div className="flex items-center gap-2.5">
          <LogoMark />
          <span className="text-xl font-semibold tracking-tight">{brand.name}</span>
        </div>
      </header>

      {!result && !loading ? (
        <main className="mx-auto max-w-xl px-4 pt-6 pb-16 sm:pt-14">
          <div className="sign p-6 sm:p-9">
            <h1 className="font-sign text-5xl leading-[0.95] font-bold text-balance sm:text-6xl">
              Find the cheapest gas nearby
            </h1>
            <div className="mt-6">{form(true)}</div>
          </div>
          <div className="mt-4">{errorNotice}</div>
          <p className="mt-5 text-center text-muted">Free, with no account. Stations can’t pay to rank higher.</p>
        </main>
      ) : (
        <main className="mx-auto grid max-w-6xl gap-4 px-4 pt-4 pb-16 sm:px-6 lg:grid-cols-[21rem_minmax(0,1fr)] lg:gap-8 lg:pt-6">
          <h1 className="sr-only">Gas prices{result && `: ${result.origin.label}`}</h1>

          <div className="space-y-4 lg:sticky lg:top-6 lg:self-start">
            {result && !loading && (
              <div>
                <div className="flex items-center gap-2">
                  <MapPin className="size-5 shrink-0 text-accent" aria-hidden="true" />
                  <p className="min-w-0 flex-1 text-lg leading-tight font-semibold">{result.origin.label}</p>
                  <button
                    type="button"
                    aria-expanded={editing}
                    onClick={() => setEditing(!editing)}
                    className="flex min-h-11 items-center gap-1 rounded-lg px-2 font-medium text-accent lg:hidden"
                  >
                    Change
                    <ChevronDown className={`size-4 ${editing ? "rotate-180" : ""}`} aria-hidden="true" />
                  </button>
                </div>
                {result.origin.assumedState && (
                  <p className="text-sm text-muted">Not the right one? Search again with the state.</p>
                )}
                {search.accuracyMiles !== null && search.accuracyMiles > 2 && (
                  <p className="text-sm text-warn">
                    Your device’s location may be off by {formatMiles(search.accuracyMiles)}. A ZIP code will be more exact.
                  </p>
                )}
              </div>
            )}
            <div className={editing && !loading ? "" : "hidden lg:block"}>{form(false)}</div>

            <Segmented legend="Fuel" hideLegend name="grade" options={GRADE_OPTIONS} value={grade} onChange={(grade) => update({ grade })} />
            <Segmented legend="Distance in miles" name="radius" options={DISTANCE_OPTIONS} value={radius} onChange={(radius) => update({ radius })} />
          </div>

          <div className="min-w-0 space-y-4" aria-busy={loading}>
            {errorNotice}
            {loading || !result ? (
              <LoadingResults />
            ) : (
              <>
                <p className="sr-only" role="status">
                  {summarize(inRange, best?.station ?? null, grade, radius)}
                </p>
                {best && <BestStation pick={best} grade={grade} now={now} onDetails={() => setOpenId(best.station.id)} />}

                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg leading-tight font-semibold">
                      {inRange.length} {inRange.length === 1 ? "station" : "stations"} within {radius} mi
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

                {inRange.length === 0 ? (
                  <NoStations stations={result.stations} radius={radius} place={result.origin.label} onRadius={(radius) => update({ radius })} />
                ) : (
                  <>
                    {!best && (
                      <p className="rounded-xl bg-surface p-4">
                        No {GRADE_LABELS[grade].toLowerCase()} prices here right now. Try a longer distance or another fuel.
                      </p>
                    )}
                    <Segmented legend="Sort by" hideLegend name="sort" options={SORT_OPTIONS} value={sort} onChange={(sort) => update({ sort })} />
                    {listed.length > 0 && (
                      <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
                        {listed.map((station) => (
                          <StationRow key={station.id} station={station} grade={grade} now={now} onDetails={() => setOpenId(station.id)} />
                        ))}
                      </ul>
                    )}
                  </>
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
              </>
            )}
          </div>
        </main>
      )}

      {open && (
        <StationDialog
          station={open}
          reference={nearestPriced(result!.stations, grade)}
          grade={grade}
          now={now}
          preferences={preferences}
          onPreferences={setPreferences}
          onClose={() => setOpenId(null)}
        />
      )}
    </>
  );
}

function DataBanner({ mode, usingMockServer }: { mode: DataMode; usingMockServer: boolean }) {
  if (mode === "live" && !usingMockServer) return null;
  return (
    <p className="sticky top-0 z-10 bg-caution px-4 py-2 text-center text-sm font-medium text-caution-ink">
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
        <div className="h-80 rounded-2xl bg-control sm:h-64" />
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

function summarize(stations: Station[], best: Station | null, grade: Preferences["grade"], radius: number): string {
  const count = `${stations.length} ${stations.length === 1 ? "station" : "stations"} within ${radius} miles.`;
  const price = best?.prices[grade];
  return price ? `${count} Lowest ${GRADE_LABELS[grade].toLowerCase()} price ${formatPrice(price.priceMills)} at ${best!.name}.` : count;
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
