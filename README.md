# GasSpotter

A map of gas prices near you, built for phones first. Phase 1 prototype.

**Demo: https://nembit.github.io/gasspotter/** (made-up stations and prices)

Out of the box it runs in **demo mode** with fictional stations and prices. Add a Google Maps key to switch to live data.

> Live prices have **not** been verified yet. The Google integration follows the current docs and passes tests against mocked responses, but no real request has been made. The Google version of the map has only been tested as far as loading Google's script and handling a rejected key.

## Run it

Needs Node.js 20.9 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000. If that port is taken, use `npm run dev -- -p 3005`.

Try `10701`, `Austin, TX` or `Chicago`. Any US ZIP code or city works in demo mode, and so does "Use my location". Browsers only share location on `localhost` or over HTTPS, so on a phone opened through your computer's IP address you'll need to type a ZIP instead.

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` then `npm start` | Production build and server |
| `npm run build:static -- /gasspotter` | Demo site without a server, written to `out/` |
| `npm test` | Automated tests |
| `npm run lint`, `npm run typecheck` | Static checks |
| `npm run mock:google` | Local stand-in for Google's APIs |
| `npm run check:live` | One real search, to check whether your key returns fuel prices |

## The demo on GitHub Pages

Every push to `main` is tested and published by `.github/workflows/pages.yml`. GitHub Pages can't run a server, so that build runs the demo data in the browser. It can't show live prices, because a Google key would be visible to everyone, and price reports are seen only by the person who made them. Live prices need the normal server build.

## Connect a Google Maps Demo Key

The demo key is free, needs no credit card, and allows 100 requests a day per API. It's for prototyping only, not a public launch. It needs a personal Google account; Workspace accounts aren't eligible.

1. Get a key at https://mapsplatform.google.com/maps-demo-key/
2. Copy `.env.example` to `.env.local`.
3. Set `GOOGLE_MAPS_API_KEY=your-key`. Leave `DATA_MODE` and `GOOGLE_API_MOCK_URL` empty.
4. Restart `npm run dev`. The yellow demo banner should be gone.
5. In a second terminal, run `npm run check:live -- 10701`. It uses one request and prints how many stations came back with prices. If the app isn't on port 3000, set `APP_URL` first.

Google's docs don't say whether the demo key includes `fuelOptions`, the field that holds prices. Step 5 answers that. If it reports no prices for several big-city ZIPs, the field probably isn't included and you'd need a standard key, which requires a billing account.

**With a standard key**, restrict it to *Places API (New)* and *Geocoding API*, and also set a daily quota in Google Cloud Console. Fuel prices bill as *Nearby Search Enterprise + Atmosphere*: 1,000 free a month, then $40 per 1,000 (checked January 2027).

`GOOGLE_MAPS_API_KEY` stays on the server. Never give it a `NEXT_PUBLIC_` prefix.

**To show the map in live mode**, also set `GOOGLE_MAPS_BROWSER_KEY`. Google requires its data to be shown on a Google map, and that map needs a key visitors can see. On your own computer you can reuse the demo key. Anywhere else, use a second key restricted to your site's address and the *Maps JavaScript API*. Map loads are billed separately from searches and this app can't count them, so set a daily quota for that API in Google Cloud Console. Without this key, live mode shows the list only.

## Cost controls

- One Google call per search. Changing fuel, distance or sort never makes a call, and neither does moving the map.
- Opening the map makes one search if the visitor has allowed location or has searched before.
- ZIP codes and city names are looked up in a bundled table. Only street addresses use Google's geocoder.
- Daily and monthly limits are counted on the server *before* each call, and failed calls count too. Defaults are 90 a day and 900 a month.
- If the counter can't be read or saved, live calls stop.
- No automatic refreshes or retries after that. Extra clicks are ignored while a search runs.
- Each visitor is limited to 12 live searches a minute, and other websites can't call the API through visitors' browsers.

The counter is a file (`.data/usage.json`), which is right for one server with a persistent disk. **On Vercel or any multi-instance host it won't hold.** Move `UsageBudget` to a shared store such as Postgres or Redis before deploying there with a billable key.

## Driver price reports

Drivers can report a price from a station's details. A single report is shown but never changes the ranking. Once two devices agree within a cent, and the report is newer than the listed price, it replaces that price and is labeled as coming from drivers. Reports expire after 24 hours.

Each reporting device gets a random ID in a cookie. No name, location or IP address is stored with a report.

Reports live in `.data/reports-<mode>.json`; set `REPORTS_DIR` to move them. Like the usage counter, this suits one server with a persistent disk. To clear them, stop the server and delete the file.

**Not ready for the public.** Someone who clears their cookies counts as a new device, so one determined person can confirm their own report. Add accounts or stronger abuse checks before launch.

## Test live mode without a key

```bash
npm run mock:google
```

In `.env.local`, set `GOOGLE_MAPS_API_KEY=anything` and `GOOGLE_API_MOCK_URL=http://localhost:4010`, then restart the app. Switch scenarios by opening `http://localhost:4010/scenario?name=quota`. Others: `ok`, `sparse`, `empty`, `no-prices`, `bad-key`, `down`, `garbage`, `slow`. A yellow banner marks the results as test data.

## Change the name or colors

Edit `src/config/brand.ts`. For the icons, edit the color in `scripts/make-icons.mjs` and run `node scripts/make-icons.mjs`.

## What's done and what isn't

**Map**
- Price tags, "Search this area", a pull-up station list, and search by device location, ZIP, city or address
- Four fuel grades, 1–25 mile distance, sorting by price, distance or best value (gas, the drive and your time)
- Filters for name, highest price, outdated prices, missing prices and closed stations
- Price range and average for the area, and how each station compares
- Saved and hidden stations, personal notes, side-by-side comparison of up to three
- Directions in Google Maps, Apple Maps or Waze, sharing, and a "worth the drive?" verdict on every station, from the saving, extra miles, extra minutes, traffic and what your time is worth
- Price reports from drivers

**Trip planner** (demo mode only)
- Cheapest fuel stops between two places and how much to buy at each, based on your tank, MPG and fuel level

**Discounts**
- Your loyalty discounts are taken off before stations are ranked. Warehouse clubs are marked and can be hidden

**Car log**
- Import from CSV files (Fuelly's format, this app's export, and others where the columns can be recognized) and export to CSV
- Price and MPG trend, with a warning when MPG drops clearly
- Insurance, repairs, parking and other costs next to gas over the last 12 months
- Spending by month against a budget, real MPG between full tanks, cost per mile, expected next fill-up
- Service reminders by mileage, and spreadsheet export

**Tools:** trip cost with splitting, what a set amount buys, cash or credit, and a two-car comparison

**Settings:** vehicles, named places, target price, light or dark theme, backup and restore

It can be installed, and opens offline in production builds. Offline, the car log, calculators and settings work. Searching needs a connection, except on the demo site after one search.

**Deferred:** accounts and stronger abuse checks for reports, a database, photo recognition, licensed data, notifications.

## Known limitations

- Google returns at most 20 stations per search. In cities the nearest 20 may end a few miles out. The app says so and offers one extra search for larger stations farther away, which is still not complete coverage.
- The demo map uses OpenFreeMap, a free public service with no uptime guarantee. It sees which map areas are viewed. If it is down, the stations still appear on a blank background.
- When price tags would overlap, the cheaper one is shown and the others become dots. Zoom in to see them.
- Saved stations, notes, fill-ups and settings stay in one browser. Clearing it deletes them, so save a backup from Settings.
- Saved stations appear only when they're in the current search results.
- The target price only marks stations in your searches. Nothing is sent when prices drop.
- Distances are straight lines. Drive times are estimates from distance and the traffic level you pick, not live traffic.
- Google doesn't separate cash, credit and member prices.
- The ZIP table dates from 2024 or earlier, so very new ZIP codes may be missing.
- A price counts as outdated after 3 days. That cutoff is a judgment call, set in `src/lib/freshness.ts`.
- US only.

## Before any public launch

- Confirm Google's terms allow ranking stations by price. The app stores no Google content except place IDs, which Google allows, and shows the required attribution, but that isn't legal clearance.
- Confirm the terms also allow showing driver reports beside Google's prices.
- Add terms of use and a privacy policy.
- Check the name for trademarks.

Design reasoning is in [docs/decisions.md](docs/decisions.md).
