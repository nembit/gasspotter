import { describe, expect, it } from "vitest";
import { findPlace, nearestPlace } from "@/server/gazetteer";

describe("offline place lookup", () => {
  it.each([
    ["10701", "Yonkers, NY 10701"], ["10701-1234", "Yonkers, NY 10701"], ["yonkers, ny", "Yonkers, NY"],
    ["Yonkers NY", "Yonkers, NY"], ["Charlotte, North Carolina", "Charlotte, NC"], ["NYC", "New York, NY"],
    ["St. Louis, MO", "Saint Louis, MO"], ["Billings MT", "Billings, MT"], ["Austin, TX, USA", "Austin, TX"],
    ["Washington, DC", "Washington, DC"],
  ])("%s → %s", (query, label) => expect(findPlace(query)?.label).toBe(label));

  it("picks the largest city when the state is missing, and says so", () => {
    expect(findPlace("Chicago")).toMatchObject({ label: "Chicago, IL" });
    expect(findPlace("Portland")).toMatchObject({ label: "Portland, OR", assumedState: true });
    expect(findPlace("Portland, ME")).toMatchObject({ label: "Portland, ME", assumedState: false });
  });
  it("returns null for addresses, unknown or overseas military ZIPs, and nonsense", () => {
    for (const q of ["00000", "09012", "10200", "12 Main St, Yonkers, NY", "asdfgh", "M5V 2T6", "..."]) expect(findPlace(q)).toBeNull();
  });
  it("names the closest place to a point", () => {
    expect(nearestPlace({ lat: 40.9461, lng: -73.8669 })).toMatchObject({ label: "Yonkers, NY" });
    expect(nearestPlace({ lat: 51.5, lng: -0.12 }).distanceMiles).toBeGreaterThan(1000);
  });
});
