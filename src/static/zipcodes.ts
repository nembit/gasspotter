import states from "zipcodes/lib/states.js";

/** Stands in for the "zipcodes" package on the static site. Filled by loadZips(). */
const zipcodes = { codes: {} as Record<string, unknown>, states: { abbr: states.abbr } };
export default zipcodes;

/** Reads the table written by scripts/prepare-assets.mjs: one "zip|lat|lng|state|city" line each. */
export function loadZips(table: string): void {
  for (const line of table.split("\n")) {
    const [zip, lat, lng, state, city] = line.split("|");
    if (city) zipcodes.codes[zip] = { zip, latitude: Number(lat), longitude: Number(lng), state, city, country: "US" };
  }
}
