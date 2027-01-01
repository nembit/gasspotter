"use client";
import { Car, Download, Home, Pencil, Plus } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { brand } from "@/config/brand";
import { createBackup, KEYS, readBackup } from "@/lib/backup";
import { localDate } from "@/lib/dates";
import { downloadFile } from "@/lib/files";
import { fillUpStats } from "@/lib/fill-ups";
import type { Vehicle } from "@/lib/garage";
import { newId } from "@/lib/id";
import { MAP_APP_NAMES, MAP_APPS, type Place } from "@/lib/settings";
import { GRADE_LABELS } from "@/lib/types";
import { useActiveVehicle } from "@/lib/use-active-vehicle";
import { useInstall } from "@/lib/use-install";
import { writeStored } from "@/lib/use-stored-state";
import { useFillUps, useHiddenIds, usePlaces, useRecents, useSettings } from "@/lib/user-data";
import { GRADE_OPTIONS } from "./fill-up-dialog";
import { DiscountsCard } from "./discounts";
import { Button, IconButton } from "./ui/button";
import { Card, Page } from "./ui/card";
import { NumberField, PriceField, TextField } from "./ui/field";
import { Modal } from "./ui/modal";
import { Segmented } from "./ui/segmented";
import { Select } from "./ui/select";
import { toast } from "./ui/toast";
import { TripFields } from "./worth-it";

const THEME_OPTIONS = [
  { value: "system", label: "Automatic" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
] as const;
const MAP_OPTIONS = MAP_APPS.map((value) => ({ value, label: MAP_APP_NAMES[value] }));

export function SettingsView({ now }: { now: number }) {
  const [settings, setSettings] = useSettings();
  const [hidden, setHidden] = useHiddenIds();
  const install = useInstall();
  return (
    <Page title="Settings">
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          <VehiclesCard now={now} />
          <DiscountsCard />
          <PlacesCard />
        </div>
        <div className="space-y-4">
          <Card title="Prices and budget">
            <div className="grid grid-cols-2 gap-3">
              <PriceField
                label="Target price"
                value={settings.targetMills}
                onChange={(targetMills) => setSettings({ ...settings, targetMills })}
                hint="Stations at or under it are marked"
              />
              <TextField
                label="Monthly budget"
                unit="$"
                inputMode="numeric"
                maxLength={5}
                value={settings.budget ?? ""}
                onChange={(e) => setSettings({ ...settings, budget: Number(e.target.value) > 0 ? Math.floor(Number(e.target.value)) : null })}
                hint="Shown in your car log"
              />
            </div>
          </Card>
          <Card title="Is it worth the drive?" hint="What each station is judged by, compared with the nearest one">
            <TripFields name="settings-traffic" />
            <p className="mt-3 text-sm text-muted">Your time is what an hour of driving is worth to you. Set it to 0 to count only money.</p>
          </Card>
          <Card title="App">
            <div className="space-y-4">
              <Segmented legend="Appearance" name="theme" options={THEME_OPTIONS} value={settings.theme} onChange={(theme) => setSettings({ ...settings, theme })} />
              <Select label="Open directions in" options={MAP_OPTIONS} value={settings.mapApp} onChange={(mapApp) => setSettings({ ...settings, mapApp })} />
              {install?.kind === "button" && (
                <Button className="w-full" onClick={install.install}>
                  <Download className="size-5" aria-hidden="true" />
                  Install {brand.name}
                </Button>
              )}
              {install?.kind === "iphone" && (
                <p className="text-sm text-muted">To add {brand.name} to your home screen, tap Share in Safari, then “Add to Home Screen”.</p>
              )}
              {hidden.length > 0 && (
                <div className="flex items-center justify-between gap-3">
                  <p>{hidden.length} hidden {hidden.length === 1 ? "station" : "stations"}</p>
                  <Button
                    onClick={() => {
                      setHidden([]);
                      toast("Hidden stations are back", { label: "Undo", run: () => setHidden(hidden) });
                    }}
                  >
                    Show again
                  </Button>
                </div>
              )}
            </div>
          </Card>
          <DataCard now={now} />
        </div>
      </div>
    </Page>
  );
}

function VehiclesCard({ now }: { now: number }) {
  const { garage, update } = useActiveVehicle();
  const [fillUps] = useFillUps();
  const [editing, setEditing] = useState<Vehicle | "new" | null>(null);
  const measured = useMemo(
    () => new Map(garage.vehicles.map((v) => [v.id, fillUpStats(fillUps.filter((f) => f.vehicleId === v.id), localDate(now)).mpg])),
    [garage, fillUps, now],
  );
  return (
    <Card
      title="Vehicles"
      hint="The selected one sets your fuel, MPG and tank size"
      action={
        <Button onClick={() => setEditing("new")}>
          <Plus className="size-5" aria-hidden="true" />
          Add
        </Button>
      }
    >
      {garage.vehicles.length === 0 ? (
        <p className="flex items-center gap-2 text-muted"><Car className="size-5 shrink-0" aria-hidden="true" />No vehicles yet</p>
      ) : (
        <ul className="space-y-2">
          {garage.vehicles.map((v) => {
            const isActive = v.id === garage.activeId;
            const real = measured.get(v.id);
            return (
              <li key={v.id} className={`rounded-control border p-1 ${isActive ? "border-accent" : "border-line"}`}>
                <div className="flex items-center gap-1">
                  <button type="button" aria-pressed={isActive} onClick={() => update({ ...garage, activeId: v.id })} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-lg px-3 text-left">
                    <span aria-hidden="true" className={`grid size-5 shrink-0 place-items-center rounded-full border-2 ${isActive ? "border-accent" : "border-muted"}`}>
                      {isActive && <span className="size-2.5 rounded-full bg-accent" />}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{v.name}</span>
                      <span className="block truncate text-sm text-muted">{GRADE_LABELS[v.grade]}, {v.mpg} MPG, {v.tank} gal</span>
                    </span>
                  </button>
                  <IconButton label={`Edit ${v.name}`} variant="quiet" onClick={() => setEditing(v)}>
                    <Pencil className="size-5" aria-hidden="true" />
                  </IconButton>
                </div>
                {real != null && Math.abs(real - v.mpg) >= 0.5 && (
                  <div className="flex items-center justify-between gap-3 border-t border-line py-1 pl-3 text-sm">
                    <span>Your log measures {real.toFixed(1)} MPG</span>
                    <Button
                      variant="quiet"
                      onClick={() => update({ ...garage, vehicles: garage.vehicles.map((x) => (x.id === v.id ? { ...x, mpg: Math.round(real * 10) / 10 } : x)) })}
                    >
                      Use it
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {editing && (
        <VehicleDialog
          vehicle={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSave={(v) => {
            const isNew = editing === "new";
            update({
              vehicles: isNew ? [...garage.vehicles, v] : garage.vehicles.map((x) => (x.id === v.id ? v : x)),
              activeId: isNew ? v.id : garage.activeId,
            });
          }}
          onDelete={(id) => {
            const vehicles = garage.vehicles.filter((v) => v.id !== id);
            update({ vehicles, activeId: garage.activeId === id ? (vehicles[0]?.id ?? null) : garage.activeId });
            toast("Vehicle deleted. Its fill-ups are kept", { label: "Undo", run: () => update(garage) });
          }}
        />
      )}
    </Card>
  );
}

function VehicleDialog({ vehicle, onSave, onDelete, onClose }: {
  vehicle: Vehicle | null;
  onSave: (v: Vehicle) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}) {
  const [form, setForm] = useState<Vehicle>(vehicle ?? { id: newId(), name: "", mpg: 27, tank: 14, grade: "regular" });
  return (
    <Modal
      title={vehicle ? "Edit vehicle" : "Add vehicle"}
      onClose={onClose}
      footer={
        <>
          {vehicle && <Button variant="danger" onClick={() => { onDelete(vehicle.id); onClose(); }}>Delete</Button>}
          <Button
            variant="primary"
            className="flex-1"
            disabled={form.name.trim() === ""}
            onClick={() => {
              onSave({ ...form, name: form.name.trim() });
              onClose();
            }}
          >
            Save vehicle
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <TextField label="Name" placeholder="Honda Civic" maxLength={40} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <div className="grid grid-cols-2 gap-3">
          <NumberField label="MPG" value={form.mpg} onChange={(mpg) => setForm({ ...form, mpg })} />
          <NumberField label="Tank size" unit="gal" value={form.tank} onChange={(tank) => setForm({ ...form, tank })} />
        </div>
        <Select label="Fuel it takes" options={GRADE_OPTIONS} value={form.grade} onChange={(grade) => setForm({ ...form, grade })} />
      </div>
    </Modal>
  );
}

function PlacesCard() {
  const [places, setPlaces] = usePlaces();
  const [recents, setRecents] = useRecents();
  const [editing, setEditing] = useState<Place | "new" | null>(null);
  return (
    <Card
      title="Places"
      hint="One-tap searches for areas you check often"
      action={
        <Button onClick={() => setEditing("new")} disabled={places.length >= 12}>
          <Plus className="size-5" aria-hidden="true" />
          Add
        </Button>
      }
    >
      {places.length === 0 ? (
        <p className="flex items-center gap-2 text-muted"><Home className="size-5 shrink-0" aria-hidden="true" />Add home, work or anywhere else</p>
      ) : (
        <ul className="divide-y divide-line">
          {places.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-3 py-1">
              <span className="min-w-0">
                <span className="block truncate font-semibold">{p.name}</span>
                <span className="block truncate text-sm text-muted">{p.query}</span>
              </span>
              <IconButton label={`Edit ${p.name}`} variant="quiet" onClick={() => setEditing(p)}>
                <Pencil className="size-5" aria-hidden="true" />
              </IconButton>
            </li>
          ))}
        </ul>
      )}
      {recents.length > 0 && (
        <Button
          className="mt-4 w-full"
          onClick={() => {
            setRecents([]);
            toast("Recent searches cleared", { label: "Undo", run: () => setRecents(recents) });
          }}
        >
          Clear recent searches
        </Button>
      )}
      {editing && (
        <PlaceDialog
          place={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSave={(p) => setPlaces(editing === "new" ? [...places, p] : places.map((x) => (x.id === p.id ? p : x)))}
          onDelete={(id) => {
            setPlaces(places.filter((p) => p.id !== id));
            toast("Place deleted", { label: "Undo", run: () => setPlaces(places) });
          }}
        />
      )}
    </Card>
  );
}

function PlaceDialog({ place, onSave, onDelete, onClose }: {
  place: Place | null;
  onSave: (p: Place) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(place?.name ?? "");
  const [query, setQuery] = useState(place?.query ?? "");
  return (
    <Modal
      title={place ? "Edit place" : "Add place"}
      onClose={onClose}
      footer={
        <>
          {place && <Button variant="danger" onClick={() => { onDelete(place.id); onClose(); }}>Delete</Button>}
          <Button
            variant="primary"
            className="flex-1"
            disabled={name.trim() === "" || query.trim().length < 2}
            onClick={() => {
              onSave({ id: place?.id ?? newId(), name: name.trim(), query: query.trim() });
              onClose();
            }}
          >
            Save place
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <TextField label="Name" placeholder="Home" maxLength={30} value={name} onChange={(e) => setName(e.target.value)} />
        <TextField label="ZIP code or city" placeholder="10701 or Yonkers, NY" maxLength={120} value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
    </Modal>
  );
}

function DataCard({ now }: { now: number }) {
  const picker = useRef<HTMLInputElement>(null);
  const [confirming, setConfirming] = useState(false);
  const allKeys = Object.values(KEYS);
  const snapshot = () => allKeys.map((key): [string, string | null] => [key, localStorage.getItem(key)]);

  const save = () => {
    try {
      downloadFile(`${brand.name.toLowerCase()}-backup-${localDate(now)}.json`, createBackup((key) => localStorage.getItem(key), now), "application/json");
    } catch {
      toast("Couldn’t read this browser’s data");
    }
  };
  const restore = async (file: File) => {
    const entries = file.size < 5_000_000 ? readBackup(await file.text()) : null;
    if (!entries) return toast(`That isn’t a ${brand.name} backup`);
    const before = snapshot();
    const replaced = new Map<string, string | null>([...allKeys.map((k): [string, null] => [k, null]), ...entries]);
    if (!writeStored([...replaced])) return toast("This browser wouldn’t save the backup");
    toast("Backup restored", { label: "Undo", run: () => writeStored(before) });
  };
  return (
    <Card title="Your data" hint="Everything above, and your car log, stays in this browser. Save a backup before changing phones or clearing it">
      <input
        ref={picker}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void restore(file);
        }}
      />
      <div className="grid grid-cols-2 gap-2">
        <Button onClick={save}>Save backup</Button>
        <Button onClick={() => picker.current?.click()}>Restore backup</Button>
        {confirming ? (
          <>
            <Button onClick={() => setConfirming(false)}>Keep it</Button>
            <Button
              variant="danger"
              onClick={() => {
                const before = snapshot();
                setConfirming(false);
                if (writeStored(allKeys.map((key) => [key, null]))) toast("Everything deleted", { label: "Undo", run: () => writeStored(before) });
              }}
            >
              Yes, delete it all
            </Button>
          </>
        ) : (
          <Button variant="danger" className="col-span-2" onClick={() => setConfirming(true)}>Delete everything</Button>
        )}
      </div>
    </Card>
  );
}
