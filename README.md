# GasSpotter

A map of gas prices near you, built for phones first. Phase 1 prototype.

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
| `npm test` | Automated tests |
| `npm run lint`, `npm run typecheck` | Static checks |
| `npm run mock:google` | Local stand-in for Google's APIs |
| `npm run check:live` | One real search, to check whether your key returns fuel prices |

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
- Opening the app makes one search if the visitor has allowed location or has searched before.
- ZIP codes and city names are looked up in a bundled table. Only street addresses use Google's geocoder.
- Daily and monthly limits are counted on the server *before* each call, and failed calls count too. Defaults are 90 a day and 900 a month.
- If the counter can't be read or saved, live calls stop.
- No automatic refreshes or retries after that. Extra clicks are ignored while a search runs.
- Each visitor is limited to 12 live searches a minute, and other websites can't call the API through visitors' browsers.

The counter is a file (`.data/usage.json`), which is right for one server with a persistent disk. **On Vercel or any multi-instance host it won't hold.** Move `UsageBudget` to a shared store such as Postgres or Redis before deploying there with a billable key.

## Test live mode without a key

```bash
npm run mock:google
```

In `.env.local`, set `GOOGLE_MAPS_API_KEY=anything` and `GOOGLE_API_MOCK_URL=http://localhost:4010`, then restart the app. Switch scenarios by opening `http://localhost:4010/scenario?name=quota`. Others: `ok`, `sparse`, `empty`, `no-prices`, `bad-key`, `down`, `garbage`, `slow`. A yellow banner marks the results as test data.

## Change the name or colors

Edit `src/config/brand.ts`. For the icons, edit the color in `scripts/make-icons.mjs` and run `node scripts/make-icons.mjs`.

## What's done and what isn't

**Done:** map with price tags, "Search this area", pull-up station list, device location, ZIP/city/address search, four fuel grades, 1–25 mile distance filter, price and distance sorting, station details, price age labels, Google and Apple Maps directions, loading/error/empty states, light and dark themes, installable web app, net savings calculator.

**Deferred:** price reporting (needs a database and abuse controls), accounts, photo recognition, licensed data, alerts, offline support.

## Known limitations

- Google returns at most 20 stations per search. In cities the nearest 20 may end a few miles out. The app says so and offers one extra search for larger stations farther away, which is still not complete coverage.
- The demo map uses OpenFreeMap, a free public service with no uptime guarantee. It sees which map areas are viewed. If it is down, the stations still appear on a blank background.
- When price tags would overlap, the cheaper one is shown and the others become dots. Zoom in to see them.
- Distances are straight lines, not driving distances.
- Google doesn't separate cash, credit and member prices.
- The ZIP table dates from 2024 or earlier, so very new ZIP codes may be missing.
- A price counts as outdated after 3 days. That cutoff is a judgment call, set in `src/lib/freshness.ts`.
- US only.

## Before any public launch

- Confirm Google's terms allow ranking stations by price. The app stores no Google content and shows the required attribution, but that isn't legal clearance.
- Add terms of use and a privacy policy.
- Check the name for trademarks.

Design reasoning is in [docs/decisions.md](docs/decisions.md).
