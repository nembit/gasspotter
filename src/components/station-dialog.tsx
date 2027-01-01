"use client";
import { ExternalLink, EyeOff, ReceiptText, Scale, Share2, Star, Tag } from "lucide-react";
import type { ReactNode } from "react";
import { isMembersOnly } from "@/lib/discounts";
import { directionsUrl, googleDirectionsUrl } from "@/lib/directions";
import { versusAverage, type AreaPrices } from "@/lib/filters";
import { formatMiles } from "@/lib/geo";
import type { Preferences } from "@/lib/preferences";
import { MAP_APP_NAMES, MAP_APPS } from "@/lib/settings";
import { FUEL_GRADES, GRADE_LABELS, type CommunityReport, type FuelGrade, type Station } from "@/lib/types";
import { useNotes, useSettings } from "@/lib/user-data";
import { Freshness } from "./freshness";
import { Price } from "./price";
import { PriceReport } from "./price-report";
import { SavingsCalculator } from "./savings-calculator";
import { Button, buttonStyle, IconButton } from "./ui/button";
import { TextArea } from "./ui/field";
import { Modal } from "./ui/modal";
import { toast } from "./ui/toast";

export function StationDialog({ station, listed, reference, area, grade, now, preferences, saved, comparing, onToggleSaved, onToggleCompare, onLog, onDiscount, onHide, onReported, onPreferences, onClose }: {
  station: Station;
  /** The same station before the driver's own discount. */
  listed: Station;
  /** Nearest station with a price for this grade. */
  reference: Station | null;
  area: AreaPrices | null;
  grade: FuelGrade;
  now: number;
  preferences: Preferences;
  saved: boolean;
  comparing: boolean;
  onToggleSaved: () => void;
  onToggleCompare: () => void;
  onLog: () => void;
  onDiscount: () => void;
  onHide: () => void;
  onReported: (grade: FuelGrade, report: CommunityReport) => void;
  onPreferences: (next: Preferences) => void;
  onClose: () => void;
}) {
  const [{ mapApp }] = useSettings();
  const [notes, setNotes] = useNotes();
  const isDemo = station.id.startsWith("demo:");
  const fromDrivers = Object.values(station.prices).some((p) => p.source === "community");
  const price = station.prices[grade];
  const standing = area && price && versusAverage(price.priceMills, area.average);

  const share = async () => {
    const url = googleDirectionsUrl(station);
    const title = isDemo ? `${station.name} (fictional demo station)` : station.name;
    try {
      if (navigator.share) await navigator.share({ title, url });
      else {
        await navigator.clipboard.writeText(`${title}\n${url}`);
        toast("Link copied");
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") toast("Couldn’t share from this browser");
    }
  };

  return (
    <Modal
      title={station.name}
      subtitle={station.address}
      onClose={onClose}
      actions={
        <IconButton label="Save station" aria-pressed={saved} onClick={onToggleSaved}>
          <Star className={`size-5 ${saved ? "fill-current text-accent" : ""}`} aria-hidden="true" />
        </IconButton>
      }
    >
      <p className="text-sm text-muted">About {formatMiles(station.distanceMiles)} in a straight line. The drive will be longer.</p>
      {station.status === "temporarily_closed" && <p className="mt-2 font-medium text-warn">Reported as temporarily closed</p>}

      {isMembersOnly(station.name) && <p className="mt-2 text-sm text-muted">Warehouse clubs usually sell gas to members only.</p>}

      <dl className="mt-4 divide-y divide-line border-y border-line">
        {FUEL_GRADES.map((g) => {
          const p = station.prices[g];
          return (
            <div key={g} className="flex min-h-14 items-center justify-between gap-4 py-2">
              <dt>
                <span className={g === grade ? "font-semibold" : ""}>{GRADE_LABELS[g]}</span>
                {g === grade && standing && <span className="block text-sm whitespace-nowrap text-muted">{standing}</span>}
              </dt>
              <dd className="flex items-center gap-4 text-right text-sm">
                {p ? (
                  <>
                    <Freshness observedAt={p.observedAt} now={now} short />
                    <Price mills={p.priceMills} className="w-[4.75rem] text-3xl" />
                  </>
                ) : (
                  <span className="text-muted">Price unavailable</span>
                )}
              </dd>
            </div>
          );
        })}
      </dl>
      {station.discountMills === undefined ? (
        <Button variant="quiet" className="mt-1 w-full" onClick={onDiscount}>
          <Tag className="size-4.5" aria-hidden="true" />
          I get a discount here
        </Button>
      ) : (
        <p className="mt-3 flex items-center gap-2 font-medium text-accent">
          <Tag className="size-4.5 shrink-0" aria-hidden="true" />
          These include your {station.discountMills / 10}¢ off a gallon
        </p>
      )}
      <p className="mt-3 text-sm text-muted">
        {isDemo ? (
          "This station is fictional, and so are its prices. Directions lead to a made-up spot on the map."
        ) : (
          <>
            {fromDrivers ? "Some prices here come from drivers. Other prices" : "Prices"} reported by{" "}
            <span translate="no" className="google-attribution">Google Maps</span>, not checked by us. Cash, credit and member prices may differ.
          </>
        )}
      </p>
      {station.attributions.length > 0 && (
        <p className="mt-1 text-sm text-muted">
          Data from{" "}
          {station.attributions.map((a, i) => (
            <span key={a.name}>
              {i > 0 && ", "}
              {a.uri ? <a href={a.uri} target="_blank" rel="noopener noreferrer" className="underline">{a.name}</a> : a.name}
            </span>
          ))}
        </p>
      )}

      <div className="mt-4 grid grid-cols-4 gap-2">
        <Action icon={<Scale />} label={comparing ? "Comparing" : "Compare"} pressed={comparing} onClick={onToggleCompare} />
        <Action icon={<ReceiptText />} label="Log fill" onClick={onLog} />
        <Action icon={<Share2 />} label="Share" onClick={share} />
        <Action icon={<EyeOff />} label="Hide" onClick={onHide} />
      </div>

      <h3 className="mt-6 mb-2 font-semibold">Get directions</h3>
      <div className="grid grid-cols-3 gap-2">
        {MAP_APPS.map((app) => (
          <a
            key={app}
            href={directionsUrl(app, station)}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Directions in ${MAP_APP_NAMES[app]}`}
            className={buttonStyle(app === mapApp ? "primary" : "secondary", "px-2")}
          >
            {MAP_APP_NAMES[app].replace(" Maps", "")}
          </a>
        ))}
      </div>
      {station.mapsUri && (
        <a href={station.mapsUri} target="_blank" rel="noopener noreferrer" className={buttonStyle("quiet", "mt-2 w-full")}>
          See this station on Google Maps
          <ExternalLink className="size-4" aria-hidden="true" />
        </a>
      )}

      <PriceReport station={listed} initialGrade={grade} now={now} onReported={onReported} />

      {reference && reference.id !== station.id && price && (
        <SavingsCalculator
          key={station.id}
          station={station}
          reference={reference}
          grade={grade}
          preferences={preferences}
          onPreferences={onPreferences}
        />
      )}

      <section className="mt-6 border-t border-line pt-6">
        <TextArea
          label="Your note, saved only in this browser"
          placeholder="Pump 4 is slow, car wash in back"
          maxLength={300}
          value={notes[station.id] ?? ""}
          onChange={(e) => {
            const rest = Object.fromEntries(Object.entries(notes).filter(([id]) => id !== station.id));
            setNotes(e.target.value === "" ? rest : { [station.id]: e.target.value, ...rest });
          }}
        />
      </section>
    </Modal>
  );
}

function Action({ icon, label, pressed, onClick }: { icon: ReactNode; label: string; pressed?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-control text-sm font-medium transition-colors [&_svg]:size-5 ${
        pressed ? "bg-accent text-accent-ink" : "bg-control hover:bg-control-hover"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}
