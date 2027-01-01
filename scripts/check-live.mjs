// Asks the running app for one live search and reports whether fuel prices came
// back. Costs one Nearby Search request, counted in the app's own budget.
// Usage: npm run check:live -- "10701"
const query = process.argv[2] ?? "10701";
const base = process.env.APP_URL ?? "http://localhost:3000";

const response = await fetch(`${base}/api/stations`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ query }),
}).catch(() => null);
if (!response) {
  console.error(`No answer from ${base}. Start the app first with: npm run dev`);
  process.exit(1);
}
const body = await response.json();
if (!response.ok) {
  console.error(`FAILED (${response.status} ${body.error.code}): ${body.error.message}`);
  console.error("The app's terminal shows Google's status code for this request.");
  process.exit(1);
}
if (body.mode !== "live" || body.usingMockServer) {
  console.error("The app isn't using live Google data. Set GOOGLE_MAPS_API_KEY in .env.local, leave");
  console.error("GOOGLE_API_MOCK_URL empty, then restart the app.");
  process.exit(1);
}

const priced = body.stations.filter((s) => Object.keys(s.prices).length > 0);
console.log(`Location: ${body.origin.label}`);
console.log(`Stations returned: ${body.stations.length} (out to ${body.coverage.reachMiles.toFixed(1)} mi)`);
console.log(`Stations with at least one price: ${priced.length}`);
for (const grade of ["regular", "midgrade", "premium", "diesel"]) {
  const prices = body.stations.flatMap((s) => s.prices[grade] ?? []);
  const newest = prices.map((p) => p.observedAt).filter(Boolean).sort().at(-1);
  console.log(`  ${grade.padEnd(9)} ${String(prices.length).padStart(2)} prices, newest ${newest ?? "n/a"}`);
}
console.log(
  priced.length > 0
    ? "RESULT: this key returns fuelOptions prices. Compare a few with real pump signs."
    : "RESULT: no prices. This key may not include fuelOptions, or the area has none. Try a big-city ZIP.",
);
process.exit(priced.length > 0 ? 0 : 2);
