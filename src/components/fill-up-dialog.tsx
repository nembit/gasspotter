"use client";
import { Trash2 } from "lucide-react";
import { useId, useState } from "react";
import { costOf, type FillUp } from "@/lib/fill-ups";
import { localDate } from "@/lib/dates";
import { newId } from "@/lib/id";
import { formatDollars } from "@/lib/price";
import { FUEL_GRADES, GRADE_LABELS } from "@/lib/types";
import { useActiveVehicle } from "@/lib/use-active-vehicle";
import { useFillUps, usePreferences } from "@/lib/user-data";
import { Button, IconButton } from "./ui/button";
import { DateField } from "./ui/date-field";
import { PriceField, Switch, TextField } from "./ui/field";
import { Modal } from "./ui/modal";
import { Select } from "./ui/select";
import { toast } from "./ui/toast";

export const GRADE_OPTIONS = FUEL_GRADES.map((value) => ({ value, label: GRADE_LABELS[value] }));
const NO_VEHICLE = "none";

export type FillUpDraft = Partial<FillUp>;

/** Adds a fill-up, or edits one when the draft already has an ID. */
export function FillUpDialog({ draft, onClose }: { draft: FillUpDraft; onClose: () => void }) {
  const [fillUps, setFillUps] = useFillUps();
  const { garage, active } = useActiveVehicle();
  const [preferences] = usePreferences();
  const [today] = useState(() => localDate(Date.now()));
  const formId = useId();
  const [form, setForm] = useState({
    vehicleId: draft.id ? (draft.vehicleId ?? null) : (active?.id ?? null),
    date: draft.date ?? today,
    grade: draft.grade ?? preferences.grade,
    priceMills: draft.priceMills ?? null,
    gallons: draft.gallons ? String(draft.gallons) : "",
    odometer: draft.odometer ? String(draft.odometer) : "",
    full: draft.full ?? true,
    place: draft.place ?? "",
  });
  const [tried, setTried] = useState(false);
  const set = (patch: Partial<typeof form>) => setForm({ ...form, ...patch });

  const gallons = Number(form.gallons);
  const gallonsOk = gallons > 0 && gallons < 1000;
  const odometer = form.odometer.trim() === "" ? null : Number(form.odometer.replaceAll(",", ""));
  const odometerOk = odometer === null || (odometer > 0 && odometer < 10_000_000);

  const save = () => {
    setTried(true);
    if (!gallonsOk || form.priceMills === null || !odometerOk) return;
    const saved: FillUp = { ...form, id: draft.id ?? newId(), gallons, odometer, priceMills: form.priceMills, place: form.place.trim() };
    setFillUps([saved, ...fillUps.filter((f) => f.id !== saved.id)]);
    onClose();
    toast(draft.id ? "Fill-up updated" : "Fill-up saved");
  };
  const remove = () => {
    setFillUps(fillUps.filter((f) => f.id !== draft.id));
    onClose();
    toast("Fill-up deleted", { label: "Undo", run: () => setFillUps(fillUps) });
  };

  return (
    <Modal
      title={draft.id ? "Edit fill-up" : "Add fill-up"}
      onClose={onClose}
      actions={draft.id && (
        <IconButton label="Delete fill-up" variant="danger" onClick={remove}>
          <Trash2 className="size-5" aria-hidden="true" />
        </IconButton>
      )}
      footer={
        <Button type="submit" form={formId} variant="primary" className="flex-1">
          {gallonsOk && form.priceMills !== null ? `Save ${formatDollars(costOf({ gallons, priceMills: form.priceMills } as FillUp))} fill-up` : "Save fill-up"}
        </Button>
      }
    >
      <form
        id={formId}
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <div className="grid grid-cols-2 gap-3">
          <TextField
            label="Gallons"
            inputMode="decimal"
            maxLength={7}
            unit="gal"
            value={form.gallons}
            onChange={(e) => set({ gallons: e.target.value })}
            error={tried && !gallonsOk ? "Enter the gallons" : null}
          />
          <PriceField
            label="Price per gallon"
            value={form.priceMills}
            onChange={(priceMills) => set({ priceMills })}
            error={tried && form.priceMills === null ? "Enter a price like 3.19" : null}
          />
          <DateField label="Date" value={form.date} max={today} onChange={(date) => set({ date })} />
          <Select label="Fuel" options={GRADE_OPTIONS} value={form.grade} onChange={(grade) => set({ grade })} />
        </div>
        <TextField
          label="Odometer (optional)"
          inputMode="numeric"
          maxLength={9}
          unit="mi"
          value={form.odometer}
          onChange={(e) => set({ odometer: e.target.value })}
          hint="Needed to measure your real MPG"
          error={odometerOk ? null : "Enter a number of miles"}
        />
        <TextField label="Station (optional)" maxLength={80} value={form.place} onChange={(e) => set({ place: e.target.value })} />
        {garage.vehicles.length > 0 && (
          <Select
            label="Vehicle"
            options={[...garage.vehicles.map((v) => ({ value: v.id, label: v.name })), { value: NO_VEHICLE, label: "No vehicle" }]}
            value={garage.vehicles.some((v) => v.id === form.vehicleId) ? form.vehicleId! : NO_VEHICLE}
            onChange={(id) => set({ vehicleId: id === NO_VEHICLE ? null : id })}
          />
        )}
        <Switch label="Filled to the top" hint="MPG is measured from one full tank to the next" checked={form.full} onChange={(full) => set({ full })} />
      </form>
    </Modal>
  );
}
