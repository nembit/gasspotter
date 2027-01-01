# Decisions

**Search 25 miles once, filter in the browser.** A Nearby Search costs the same at any radius and returns the nearest 20. Asking for the full 25 miles and filtering locally makes every later filter change free and instant.

**The top pick must be reasonably fresh.** The green sign shows the lowest price that is at most three days old, from a station that isn't closed. An older, lower price still appears in the list, marked as outdated. Without this, a stale price would often win.

**Live mode never shows demo data.** The mode comes from server settings. If live mode fails or has no key, the user sees an error.

**Prices are whole numbers of mills** (thousandths of a dollar), so $3.299 is exactly 3299 and comparisons have no rounding error.

**Source time and fetch time are separate fields.** An unknown source time shows as "Update time unknown" and is never replaced by the fetch time.

**Non-USD prices are dropped.** Near the border Google returns Canadian stations priced per liter. Ranking those against per-gallon prices would be wrong.

**Two maps behind one interface.** Google content may only appear on a Google map, so live mode uses Google's and demo mode uses a free OpenStreetMap one. Both implement `MapHandle` in `src/lib/map/types.ts`. Live data is never drawn on the free map, even if Google's fails to load: the app shows the list instead.

**Moving the map doesn't search.** A "Search this area" button does. Searching on every drag could use up a day's allowance in minutes.

**The app fills the map the first time it is shown** if location is already allowed, or from the last typed search. It never triggers a permission prompt by itself.

**Demo stations never move.** Each is tied to a real populated place, so the same ones appear however you reach an area, and few land in water.

**One driver can't move the ranking.** A report needs a second device that agrees within a cent, must outnumber any competing price, and must be newer than the listed price. Until then it is shown beside the listed price. This stops typos and casual pranks, but not someone who clears cookies to pose as two devices.

**Reports store a station ID and what the driver typed**, never Google's names, locations or prices. Demo, mock and live reports are kept in separate files.

**Worth the drive** compares a station with the nearest one: saving at the pump − gas for the extra miles − extra minutes × the value of an hour. Above +$1 is worth it, below −$1 is not, and in between is a close call, because the estimates are rougher than that. A drive that loses money is never worth it. The money and minutes are always shown, so drivers can decide for themselves.

Its defaults can all be changed. An hour is worth $20, close to the US DOT's $21.80 for local personal travel ([Caltrans comparison, 2026](https://dot.ca.gov/-/media/dot-media/programs/transportation-planning/documents/division-transportation-planning/transportation-economics/cal-bc-federal-comparison-of-value-matrix-2026-a11y.pdf)). Roads are 1.3 times the straight line, a common rule of thumb; [measured US figures](https://arxiv.org/abs/1708.00836) run from under 1.2 in grid cities to over 1.5 in some suburbs. Speeds of 35, 25 and 15 mph for light, normal and heavy traffic are our own assumptions. Live traffic needs a paid routing service, so drivers can type in the minutes their maps app shows.

**Best value** ranks by the same costs: gas bought, gas burned on the round trip, and time.

**Saved stations are IDs only**, so nothing from Google is kept beyond what its terms allow.

**Discounts change the price itself.** A driver's loyalty discounts are taken off before anything is ranked or drawn, so the map, list and totals agree. Each such price says it includes the discount, and price reports compare against the original.

**The trip planner works along a straight line** with a fifth added for roads, because real routes need a paid routing service. It is hidden in live mode: one trip takes dozens of searches, and Google's 20-station cap would leave gaps. `src/lib/route-plan.ts` finds the cheapest plan that never drops below a tenth of a tank, and adds a stop only if it saves about $3.

**Imported logs are matched by column name**, tested against Fuelly's documented columns and this app's own export. Other apps' files are read on a best-effort basis.

**Members-only stations are recognized by name**, since no data source says so.

**One set of controls.** Every button, field, dropdown, switch, date picker and dialog comes from `src/components/ui/`. Nothing uses the browser's default look, so a new screen should use these instead of styling its own.

**Personal data stays in the browser.** Fill-ups, vehicles, notes and settings are in `localStorage`, listed in `src/lib/backup.ts`. Each has a parser that drops damaged entries, which also makes restoring a backup safe.

**Logging a fill-up at a live station starts blank.** Filling in the name and price would store Google's data. Demo stations do fill them in.

**MPG is measured only between full tanks**, because a partial fill doesn't say how much fuel was used.

**The offline copy holds only the app's own files** (`public/sw.js`). Searches, prices and map tiles are never stored. It is off in development.

**Providers are swappable.** The UI only knows the types in `src/lib/types.ts`. A new source implements `FuelDataProvider` in `src/server/providers/types.ts`. Each price carries its source and whether it may be stored.

**Coordinates go in request bodies**, not URLs, so they stay out of access logs. Device locations are never saved. Recent typed searches stay in the browser.

**One codebase, two builds.** `NEXT_PUBLIC_STATIC_DEMO=1` makes a site with no server for GitHub Pages. It is always demo mode. Files named `*.server.ts` belong to the normal build and `*.static.tsx` to the static one (`pageExtensions` in `next.config.ts`). `src/static/demo-api.ts` runs the server's own search code in the browser, so results match.

**Cache Components is off** in `next.config.ts`, to rule out accidentally caching Google content.

## Layout

```
src/config/brand.ts      name and colors
src/lib/                 types and pure logic: prices, ranking, freshness, savings
src/lib/map/             the two maps and price tag placement
src/server/              settings, limits, place lookup, providers, report storage
src/static/              the demo site without a server
src/app/api/stations/    station search
src/app/api/reports/     driver price reports
src/components/          screens
src/components/ui/       shared controls
scripts/                 mock Google server, live check, icons, map worker copy
tests/                   automated tests
```
