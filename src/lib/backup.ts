/** Everything the app keeps in the browser, and the only keys a backup may restore. */
export const KEYS = {
  preferences: "gas:preferences",
  recents: "gas:recents",
  saved: "gas:saved",
  hidden: "gas:hidden",
  notes: "gas:notes",
  places: "gas:places",
  filters: "gas:filters",
  settings: "gas:settings",
  garage: "gas:garage",
  service: "gas:service",
  fillUps: "gas:fill-ups",
  expenses: "gas:expenses",
  discounts: "gas:discounts",
  /** Used only by the demo site without a server. */
  demoReports: "gas:demo-reports",
} as const;

const FORMAT = "gas-backup";

export function createBackup(read: (key: string) => string | null, now: number): string {
  const data = Object.fromEntries(
    Object.values(KEYS).flatMap((key) => {
      const raw = read(key);
      return raw === null ? [] : [[key, JSON.parse(raw) as unknown]];
    }),
  );
  return JSON.stringify({ format: FORMAT, version: 1, savedAt: new Date(now).toISOString(), data }, null, 2);
}

/** Entries to write back, or null when the file isn't one of ours. Values are checked again whenever they're read. */
export function readBackup(text: string): [string, string][] | null {
  try {
    const file = JSON.parse(text) as { format?: unknown; data?: Record<string, unknown> };
    if (file?.format !== FORMAT || !file.data || typeof file.data !== "object") return null;
    const { data } = file;
    return Object.values(KEYS).flatMap((key) => (data[key] === undefined ? [] : [[key, JSON.stringify(data[key])] as [string, string]]));
  } catch {
    return null;
  }
}
