// Stand-in for Google's Places and Geocoding APIs, for exercising live mode
// without a key or any cost. All data is made up. Usage: npm run mock:google
// Switch behavior while it runs: curl "http://localhost:4010/scenario?name=quota"
import { createServer } from "node:http";

const PORT = Number(process.env.MOCK_PORT ?? 4010);
const SCENARIOS = ["ok", "sparse", "empty", "no-prices", "quota", "bad-key", "down", "garbage", "slow"];
let scenario = "ok";
let calls = 0;

const json = (res, status, body) => {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
};
const googleError = (code, status, reason) => ({
  error: { code, status, message: "mock error", details: reason ? [{ "@type": "ErrorInfo", reason }] : [] },
});

function places({ center, radius }, rank) {
  const count = scenario === "sparse" ? 3 : 20;
  const spanMiles = rank === "POPULARITY" ? radius / 1609.344 : scenario === "sparse" ? 20 : 3.4;
  return Array.from({ length: count }, (_, i) => {
    const miles = ((i + 1) / count) * spanMiles * 0.98;
    const angle = i * 2.4;
    const money = (mills) => ({
      currencyCode: "USD",
      units: String(Math.floor(mills / 1000)),
      nanos: (mills % 1000) * 1_000_000,
    });
    const updateTime = new Date(Date.now() - [0.5, 3, 20, 40, 120][i % 5] * 3_600_000).toISOString();
    const regular = 3059 + ((i * 70) % 400);
    return {
      id: `mock-${rank}-${i}`,
      displayName: { text: `Mock Station ${rank === "POPULARITY" ? "W" : ""}${i + 1}` },
      formattedAddress: `${100 + i} Test St, Mockville, NY 10000, USA`,
      location: {
        latitude: center.latitude + (miles * Math.cos(angle)) / 69,
        longitude: center.longitude + (miles * Math.sin(angle)) / (69 * Math.cos((center.latitude * Math.PI) / 180)),
      },
      googleMapsUri: "https://maps.google.com/?cid=1",
      businessStatus: "OPERATIONAL",
      ...(scenario !== "no-prices" && i % 6 !== 4
        ? { fuelOptions: { fuelPrices: [
            { type: "REGULAR_UNLEADED", price: money(regular), updateTime },
            { type: "PREMIUM", price: money(regular + 800), updateTime },
            ...(i % 2 ? [{ type: "DIESEL", price: money(regular + 600), updateTime }] : []),
          ] } }
        : {}),
    };
  });
}

createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  if (url.pathname === "/scenario") {
    const name = url.searchParams.get("name");
    if (name && !SCENARIOS.includes(name)) return json(res, 400, { scenarios: SCENARIOS });
    if (name) scenario = name;
    return json(res, 200, { scenario, calls });
  }

  calls++;
  let text = "";
  for await (const chunk of req) text += chunk;
  console.log(`${req.method} ${url.pathname.split("/").slice(0, 4).join("/")} [${scenario}] call #${calls}`);

  if (scenario === "quota") return json(res, 429, googleError(429, "RESOURCE_EXHAUSTED", "RATE_LIMIT_EXCEEDED"));
  if (scenario === "bad-key") return json(res, 400, googleError(400, "INVALID_ARGUMENT", "API_KEY_INVALID"));
  if (scenario === "down") return json(res, 503, googleError(503, "UNAVAILABLE"));
  if (scenario === "garbage") return res.end("<html>not json");
  if (scenario === "slow") await new Promise((r) => setTimeout(r, 12_000));

  if (url.pathname.startsWith("/v4/geocode/address/")) {
    if (/nowhere/i.test(url.pathname)) return json(res, 200, {});
    return json(res, 200, { results: [{
      location: { latitude: 40.93, longitude: -73.89 },
      formattedAddress: "1 Test St, Mockville, NY 10000, USA",
      postalAddress: { regionCode: "US" },
    }] });
  }
  if (url.pathname === "/v1/places:searchNearby") {
    if (!req.headers["x-goog-fieldmask"]) return json(res, 400, googleError(400, "INVALID_ARGUMENT"));
    if (scenario === "empty") return json(res, 200, {});
    const body = JSON.parse(text);
    return json(res, 200, { places: places(body.locationRestriction.circle, body.rankPreference) });
  }
  json(res, 404, googleError(404, "NOT_FOUND"));
}).listen(PORT, () => console.log(`Mock Google APIs on http://localhost:${PORT} (scenarios: ${SCENARIOS.join(", ")})`));
