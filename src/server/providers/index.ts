import { UsageBudget } from "../budget";
import { getGoogleConfig, getMode } from "../config";
import { createDemoProvider } from "./demo";
import { createGoogleProvider } from "./google";
import type { FuelDataProvider } from "./types";

let google: FuelDataProvider | undefined;
const demo = createDemoProvider();

/** Live mode never falls back to demo data: a missing key throws instead. */
export function getProvider(): FuelDataProvider {
  if (getMode() === "demo") return demo;
  if (!google) {
    const config = getGoogleConfig();
    google = createGoogleProvider(config, new UsageBudget(config.usageFile, config.limits));
  }
  return google;
}
