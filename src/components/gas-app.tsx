"use client";
import { ChevronDown, ChevronUp, CircleAlert, EyeOff, LocateFixed, MapPin, RefreshCw, Scale, SlidersHorizontal, Star, Target, TriangleAlert, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { brand } from "@/config/brand";
import { applyDiscounts, type Discount } from "@/lib/discounts";
import { withBase } from "@/lib/base-path";
import { formatMiles } from "@/lib/geo";
import type { MapConfig } from "@/lib/map/types";
import { formatPrice } from "@/lib/price";
import { KEYS } from "@/lib/backup";
import { applyFilters, areaPrices, countFilters, NO_FILTERS } from "@/lib/filters";
import { parseRecents, type Preferences } from "@/lib/preferences";
import { nearestPriced, pickBest, radiusToReach, sortStations, withinRadius } from "@/lib/stations";
import { tripCost, worthOver } from "@/lib/worth";
import {
  GRADE_LABELS, MAX_RADIUS_MILES, RADIUS_OPTIONS,
  type ApiError, type DataMode, type SearchResult, type Station,
} from "@/lib/types";
import { canRetry, useStationSearch, type SearchKind } from "@/lib/use-station-search";
import { useTheme } from "@/lib/theme";
import { useOfflineCopy } from "@/lib/use-offline-copy";
import {
  useDiscounts, useFilters, useHiddenIds, usePreferences, useRecents, useSavedIds, useSettings,
} from "@/lib/user-data";
import { AppNav, type View } from "./app-nav";
import { AreaPricesStrip } from "./area-prices";
import { BestStation } from "./best-station";
import { CompareDialog } from "./compare-dialog";
import { DiscountDialog } from "./discounts";
import { FillUpDialog, GRADE_OPTIONS, type FillUpDraft } from "./fill-up-dialog";
import { FiltersDialog } from "./filters-dialog";
import { LogView } from "./log-view";
import { SearchForm } from "./search-form";
import { SettingsView } from "./settings-view";
import { StationDialog } from "./station-dialog";
import { StationMap, type Camera } from "./station-map";
import { StationRow } from "./station-row";
import { ToolsView } from "./tools-view";
import { Button, Chip, IconButton } from "./ui/button";
import { CARD } from "./ui/card";
import { Segmented } from "./ui/segmented";
import { toast, Toaster } from "./ui/toast";
import { TripFields, useTrip } from "./worth-it";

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
const MAX_COMPARED = 3;
const ROWS_AT_FIRST = 30;
/** Shown on a first visit in demo mode, so the map never opens empty. */
const DEMO_PLACE = "Austin, TX";

export function GasApp({ mode, usingMockServer, mapConfig, initialView, startAdding }: {
  mode: DataMode;
  usingMockServer: boolean;
  mapConfig: MapConfig;
  initialView: View;
  /** Opens with a new fill-up, for the home-screen shortcut. */
  startAdding: boolean;
}) {
  const [preferences, setPreferences] = usePreferences();
  const [recents, setRecents] = useRecents();
  const [savedIds, setSavedIds] = useSavedIds();
  const [hiddenIds, setHiddenIds] = useHiddenIds();
  const [filters, setFilters] = useFilters();
  const [discounts] = useDiscounts();
  const [discountDraft, setDiscountDraft] = useState<Partial<Discount> | null>(null);
  const [settings] = useSettings();
  const dark = useTheme(settings.theme);
  useOfflineCopy();
  const [view, setView] = useState<View>(initialView);
  const [draft, setDraft] = useState<FillUpDraft | null>(null);
  useEffect(() => {
    if (!startAdding) return;
    // After the first paint, once this browser's saved vehicles are loaded.
    const frame = requestAnimationFrame(() => setDraft({}));
    return () => cancelAnimationFrame(frame);
  }, [startAdding]);
  const [nameFilter, setNameFilter] = useState("");
  const [filtering, setFiltering] = useState(false);
  const [comparedIds, setComparedIds] = useState<string[]>([]);
  const [comparing, setComparing] = useState(false);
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
      if (kind.via === "text" && !(mode === "demo" && kind.query === DEMO_PLACE)) {
        setRecents([kind.query, ...recents.filter((r) => r.toLowerCase() !== kind.query.toLowerCase())].slice(0, 3));
      }
    },
    [mode, radius, recents, setRecents],
  );
  const search = useStationSearch(onFound);
  const { busy, error } = search;
  // Everything below ranks and shows what this driver would pay.
  const result = useMemo(
    () => search.result && { ...search.result, stations: applyDiscounts(search.result.stations, discounts) },
    [search.result, discounts],
  );
  useOpeningSearch(view === "map", search.searchDevice, search.searchText, mode === "demo" ? DEMO_PLACE : null);

  const setRadius = (radius: Preferences["radius"]) => {
    update({ radius });
    setShowAll(false);
    if (result) setCamera({ center: result.origin, radius });
  };

  const nearby = useMemo(() => (result ? withinRadius(result.stations, radius) : []), [result, radius]);
  const matching = useMemo(
    () => applyFilters(nearby, grade, filters, nameFilter, hiddenIds, now),
    [nearby, grade, filters, nameFilter, hiddenIds, now],
  );
  const savedNearby = useMemo(() => matching.filter((s) => savedIds.includes(s.id)), [matching, savedIds]);
  const showingSaved = savedOnly && savedNearby.length > 0;
  const inRange = showingSaved ? savedNearby : matching;
  const area = useMemo(() => areaPrices(nearby, grade, now), [nearby, grade, now]);
  const filterCount = countFilters(filters, nameFilter);
  const onTarget = settings.targetMills === null || grade !== "regular"
    ? 0
    : inRange.filter((s) => (s.prices.regular?.priceMills ?? Infinity) <= settings.targetMills!).length;
  const { gallons, mpg, traffic, hourMills } = useTrip();
  const myTrip = useMemo(() => ({ gallons, mpg, traffic, hourMills }), [gallons, mpg, traffic, hourMills]);
  const trip = sort === "value" ? myTrip : null;
  /** Where the driver would otherwise go: the nearest station they haven't filtered out. */
  const nearest = useMemo(() => nearestPriced(matching, grade), [matching, grade]);
  const best = useMemo(() => pickBest(inRange, grade, now, trip ?? undefined), [inRange, grade, now, trip]);
  const bestWorth = best && worthOver(best.station, nearest, grade, myTrip);
  /** Offered when the lowest price isn't worth the trip. */
  const betterValue = useMemo(() => pickBest(inRange, grade, now, myTrip)?.station ?? null, [inRange, grade, now, myTrip]);
  // Unless sorted by distance, the sign already is the first entry, so the list continues after it.
  const listed = useMemo(
    () => sortStations(inRange, grade, sort, trip ?? undefined).filter((s) => sort === "distance" || s.id !== best?.station.id),
    [inRange, grade, sort, trip, best],
  );
  const rows = showAll ? listed : listed.slice(0, ROWS_AT_FIRST);
  const open = result?.stations.find((s) => s.id === openId) ?? null;
  const compared = comparedIds.flatMap((id) => result?.stations.find((s) => s.id === id) ?? []);

  const changeView = (next: View) => {
    setView(next);
    // Keeps the screen across a reload without adding to the Back history.
    window.history.replaceState(null, "", withBase(next === "map" ? "/" : `/?view=${next}`));
  };
  const toggleCompare = (station: Station) => {
    const ids = compared.map((s) => s.id);
    if (ids.includes(station.id)) return setComparedIds(ids.filter((id) => id !== station.id));
    if (ids.length >= MAX_COMPARED) return toast(`You can compare ${MAX_COMPARED} at once. Remove one first`);
    setComparedIds([...ids, station.id]);
    setOpenId(null);
    if (ids.length === 0) toast("Added. Pick another station to compare");
    else toast(`${ids.length + 1} stations ready`, { label: "Compare", run: () => setComparing(true) });
  };
  const hide = (station: Station) => {
    setHiddenIds([station.id, ...hiddenIds].slice(0, 200));
    setOpenId(null);
    toast(`${station.name} hidden`, { label: "Undo", run: () => setHiddenIds(hiddenIds) });
  };
  const logAt = (station: Station) => {
    setOpenId(null);
    // Only fictional details are filled in: Google's names and prices may not be stored.
    const isDemo = station.id.startsWith("demo:");
    setDraft({ grade, ...(isDemo && { place: station.name, priceMills: station.prices[grade]?.priceMills }) });
  };

  const discountAt = (station: Station) => {
    setOpenId(null);
    setDiscountDraft(station.id.startsWith("demo:") ? { match: station.name.slice(0, 40) } : {}); // as above
  };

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
      <div className="flex min-h-0 flex-1 flex-col-reverse lg:flex-row">
      <AppNav view={view} onView={changeView} />
      <div className="relative min-h-0 min-w-0 flex-1">
      {view === "log" && <LogView now={now} />}
      {view === "tools" && <ToolsView canPlan={mode === "demo"} priceMills={best?.station.prices[grade]?.priceMills ?? null} />}
      {view === "settings" && <SettingsView now={now} />}
      {/* Stays mounted behind other screens, so returning to the map costs no new search or map load. */}
      <div inert={view !== "map"} className={`relative h-full lg:flex ${hasMap ? "" : "max-lg:flex max-lg:flex-col lg:justify-center"}`}>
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
                <div className="max-lg:rounded-card max-lg:border max-lg:border-line max-lg:bg-surface max-lg:shadow-md">
                  <div className="flex items-center">
                  <button
                    type="button"
                    aria-expanded={editing}
                    onClick={() => setEditing(!editing)}
                    className="flex min-h-12 min-w-0 flex-1 items-center gap-2 text-left max-lg:pl-3.5"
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
                  <IconButton label="Use my location" variant="quiet" disabled={busy !== null} onClick={search.searchDevice} className="max-lg:mr-0.5 lg:-mr-3.5">
                    <LocateFixed className={`size-5 ${busy === "locating" ? "animate-pulse" : ""}`} aria-hidden="true" />
                  </IconButton>
                  </div>
                  {editing && <div className="pt-1 pb-3 max-lg:px-3.5">{form(false)}</div>}
                </div>
                <div className="max-lg:rounded-control max-lg:shadow-md">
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
                    <BestStation pick={best} grade={grade} now={now} trip={trip} worth={bestWorth} onDetails={() => setOpenId(best.station.id)} />
                  ) : inRange.length === 0 && nearby.length > 0 ? (
                    <div className={`${CARD} p-5`}>
                      <p className="text-lg font-semibold">No stations match</p>
                      <p className="mt-1 text-muted">
                        {nearby.length} {nearby.length === 1 ? "station is" : "stations are"} filtered out or hidden.
                      </p>
                      <Button
                        variant="primary"
                        className="mt-4"
                        onClick={() => {
                          if (filterCount === 0) return setHiddenIds(hiddenIds.filter((id) => !nearby.some((s) => s.id === id)));
                          setFilters(NO_FILTERS);
                          setNameFilter("");
                        }}
                      >
                        {filterCount === 0 ? "Show hidden stations" : "Clear filters"}
                      </Button>
                    </div>
                  ) : inRange.length === 0 ? (
                    <NoStations stations={result.stations} radius={radius} place={result.origin.label} onRadius={setRadius} />
                  ) : (
                    <p className={`${CARD} p-4`}>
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
                    {onTarget > 0 && (
                      <p className="flex items-center gap-2 font-medium text-accent">
                        <Target className="size-5 shrink-0" aria-hidden="true" />
                        {onTarget} {onTarget === 1 ? "station is" : "stations are"} at or under your {formatPrice(settings.targetMills!)} target
                      </p>
                    )}
                    {bestWorth?.verdict === "not" && betterValue && betterValue.id !== best?.station.id && (
                      <button type="button" onClick={() => setOpenId(betterValue.id)} className={`${CARD} block w-full p-4 text-left transition-colors hover:bg-page/60`}>
                        <span className="block text-sm text-muted">Better value for you, counting the drive</span>
                        <span className="mt-0.5 block font-semibold">
                          {betterValue.name}, {formatPrice(betterValue.prices[grade]!.priceMills)}, {formatMiles(betterValue.distanceMiles)}
                        </span>
                      </button>
                    )}
                    {area && <AreaPricesStrip area={area} grade={grade} bestId={best?.station.id ?? null} />}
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
                        className="-mr-2 flex min-h-12 items-center gap-2 rounded-control px-2 text-sm text-muted transition-colors hover:bg-control disabled:opacity-60"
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
                        <TripFields name="list-traffic" />
                        <p className="mt-2 text-sm text-muted">Ranked by the gas you buy, the gas you burn getting there and back, and your time. Set your time to 0 to leave it out.</p>
                      </div>
                    )}
                    {nearby.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        <Chip on={filterCount > 0} onClick={() => setFiltering(true)}>
                          <SlidersHorizontal className="size-4" aria-hidden="true" />
                          Filters{filterCount > 0 && ` (${filterCount})`}
                        </Chip>
                        {savedNearby.length > 0 && (
                          <Chip on={showingSaved} aria-pressed={showingSaved} onClick={() => setSavedOnly(!savedOnly)}>
                            <Star className={`size-4 ${showingSaved ? "fill-current" : ""}`} aria-hidden="true" />
                            Saved ({savedNearby.length})
                          </Chip>
                        )}
                        {compared.length > 0 && (
                          <Chip onClick={() => setComparing(true)}>
                            <Scale className="size-4" aria-hidden="true" />
                            Compare ({compared.length})
                          </Chip>
                        )}
                        {nearby.some((s) => hiddenIds.includes(s.id)) && (
                          <Chip onClick={() => setHiddenIds(hiddenIds.filter((id) => !nearby.some((s) => s.id === id)))}>
                            <EyeOff className="size-4" aria-hidden="true" />
                            Show hidden ({nearby.filter((s) => hiddenIds.includes(s.id)).length})
                          </Chip>
                        )}
                      </div>
                    )}
                    {rows.length > 0 && (
                      <ul className={`${CARD} divide-y divide-line overflow-hidden`}>
                        {rows.map((station) => (
                          <StationRow key={station.id} station={station} grade={grade} now={now} saved={savedIds.includes(station.id)} average={area?.average ?? null} tripMills={trip && tripCost(station, grade, trip)} worth={worthOver(station, nearest, grade, myTrip)} onDetails={() => setOpenId(station.id)} />
                        ))}
                      </ul>
                    )}
                    {rows.length < listed.length && (
                      <Button className="w-full" onClick={() => setShowAll(true)}>Show {listed.length - rows.length} more</Button>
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
                    <p className="text-sm text-muted">{nearest && `“Worth the drive” compares each station with ${nearest.name}, the nearest one. `}Distances are straight lines and drive times are estimates. Check the price at the pump before you fill up.</p>
                  </div>
                </>
              )}
            </Sheet>
          )}
        </main>

        {hasMap && (
          // Stops above the collapsed sheet, so the map's credits are never covered.
          <div className={`absolute inset-x-0 top-0 lg:static lg:relative lg:flex-1 ${started ? "bottom-[15rem] lg:bottom-0" : "bottom-0"}`}>
            <StationMap
              config={mapConfig}
              dark={dark}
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
      </div>
      </div>

      {filtering && (
        <FiltersDialog
          filters={filters}
          name={nameFilter}
          count={matching.length}
          onFilters={setFilters}
          onName={setNameFilter}
          onClose={() => setFiltering(false)}
        />
      )}
      {comparing && compared.length > 0 && (
        <CompareDialog
          stations={compared}
          grade={grade}
          trip={myTrip}
          now={now}
          onRemove={(id) => {
            setComparedIds(comparedIds.filter((x) => x !== id));
            if (compared.length === 1) setComparing(false);
          }}
          onClose={() => setComparing(false)}
        />
      )}
      {discountDraft && <DiscountDialog draft={discountDraft} onClose={() => setDiscountDraft(null)} />}
      {draft && <FillUpDialog draft={draft} onClose={() => setDraft(null)} />}
      <Toaster />

      {open && (
        <StationDialog
          station={open}
          listed={search.result!.stations.find((s) => s.id === open.id) ?? open}
          reference={nearest}
          grade={grade}
          now={now}
          area={area}
          saved={savedIds.includes(open.id)}
          comparing={comparedIds.includes(open.id)}
          onToggleCompare={() => toggleCompare(open)}
          onLog={() => logAt(open)}
          onDiscount={() => discountAt(open)}
          onHide={() => hide(open)}
          onToggleSaved={() =>
            setSavedIds(savedIds.includes(open.id) ? savedIds.filter((id) => id !== open.id) : [open.id, ...savedIds].slice(0, 200))
          }
          onReported={(grade, report) => search.addReport(open.id, grade, report)}
          onClose={() => setOpenId(null)}
        />
      )}
    </div>
  );
}

/**
 * Fills the map the first time it is shown: the device's location if the user already
 * allowed it, otherwise their last typed search, otherwise the sample place. Never triggers a permission prompt.
 */
function useOpeningSearch(mapShown: boolean, searchDevice: () => void, searchText: (query: string) => void, sample: string | null) {
  const done = useRef(false);
  useEffect(() => {
    if (done.current || !mapShown) return; // opening to another screen shouldn't use up a search
    done.current = true;
    void (async () => {
      const permission = await navigator.permissions?.query({ name: "geolocation" }).catch(() => null);
      if (permission?.state === "granted") return searchDevice();
      let last: string | undefined;
      try {
        last = parseRecents(JSON.parse(localStorage.getItem(KEYS.recents) ?? "[]"))[0];
      } catch {
        // Storage blocked or corrupt: show the search form.
      }
      if (last ?? sample) searchText((last ?? sample)!);
    })();
  }, [mapShown, searchDevice, searchText, sample]);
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
              open ? "max-lg:h-[calc(100%-8.75rem)]" : "max-lg:h-[15.25rem]"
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
    <div className={className}>
      <span className="font-sign text-3xl leading-none font-bold">{brand.name}</span>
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
    <div ref={box} role="alert" className="flex scroll-mt-14 items-start gap-3 rounded-card border border-danger bg-surface p-4">
      <CircleAlert className="mt-0.5 size-5 shrink-0 text-danger" aria-hidden="true" />
      <div>
        <p className="font-medium">{error.message}</p>
        {children && <p className="mt-0.5 text-sm text-muted">{children}</p>}
        {onRetry && (
          <Button className="mt-3" onClick={onRetry}>Try again</Button>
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
    <div className={`${CARD} p-5`}>
      <p className="text-lg font-semibold">
        {wider ? `Nothing within ${radius} ${radius === 1 ? "mile" : "miles"}` : `No gas stations found within ${MAX_RADIUS_MILES} miles`}
      </p>
      <p className="mt-1 text-muted">
        {wider ? `The nearest station is ${formatMiles(nearest)} away.` : `Try a different place than ${place}.`}
      </p>
      {wider && (
        <Button variant="primary" className="mt-4" onClick={() => onRadius(wider)}>Show stations within {wider} miles</Button>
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
    <div className={`${CARD} flex items-start gap-3 p-4`}>
      <TriangleAlert className="mt-0.5 size-5 shrink-0 text-warn" aria-hidden="true" />
      <div>
        <p>
          {searchedWide
            ? `Beyond ${formatMiles(reachMiles)}, only some larger stations are listed.`
            : `Google lists 20 stations per search, and the nearest 20 end ${formatMiles(reachMiles)} away.`}
        </p>
        {!searchedWide && (
          <Button className="mt-3" onClick={onWiden} disabled={busy}>
            {widening ? "Looking…" : `Add stations up to ${radius} miles out`}
          </Button>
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
        <div className="h-40 rounded-card bg-control" />
        <div className={`${CARD} divide-y divide-line`}>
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
