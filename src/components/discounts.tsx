"use client";
import { Pencil, Plus, Tag, Trash2 } from "lucide-react";
import { useState } from "react";
import type { Discount } from "@/lib/discounts";
import { newId } from "@/lib/id";
import { useDiscounts } from "@/lib/user-data";
import { Button, IconButton } from "./ui/button";
import { Card } from "./ui/card";
import { NumberField, TextField } from "./ui/field";
import { Modal } from "./ui/modal";
import { toast } from "./ui/toast";

export function DiscountsCard() {
  const [discounts] = useDiscounts();
  const [editing, setEditing] = useState<Partial<Discount> | null>(null);
  return (
    <Card
      title="Discounts"
      hint="Loyalty cards and memberships. Stations are ranked by what you’d really pay"
      action={
        <Button onClick={() => setEditing({})} disabled={discounts.length >= 30}>
          <Plus className="size-5" aria-hidden="true" />
          Add
        </Button>
      }
    >
      {discounts.length === 0 ? (
        <p className="flex items-center gap-2 text-muted"><Tag className="size-5 shrink-0" aria-hidden="true" />No discounts yet</p>
      ) : (
        <ul className="divide-y divide-line">
          {discounts.map((d) => (
            <li key={d.id} className="flex items-center justify-between gap-3 py-1">
              <span className="min-w-0">
                <span className="block truncate font-semibold">{d.match}</span>
                <span className="block text-sm text-muted">{d.centsOff}¢ off a gallon</span>
              </span>
              <IconButton label={`Edit ${d.match} discount`} variant="quiet" onClick={() => setEditing(d)}>
                <Pencil className="size-5" aria-hidden="true" />
              </IconButton>
            </li>
          ))}
        </ul>
      )}
      {editing && <DiscountDialog draft={editing} onClose={() => setEditing(null)} />}
    </Card>
  );
}

/** Adds a discount, or edits one when the draft already has an ID. */
export function DiscountDialog({ draft, onClose }: { draft: Partial<Discount>; onClose: () => void }) {
  const [discounts, setDiscounts] = useDiscounts();
  const [match, setMatch] = useState(draft.match ?? "");
  const [centsOff, setCentsOff] = useState(draft.centsOff ?? 10);
  const nameOk = match.replace(/[^a-z0-9]/gi, "").length >= 2;
  return (
    <Modal
      title={draft.id ? "Edit discount" : "Add discount"}
      onClose={onClose}
      actions={draft.id && (
        <IconButton
          label="Delete discount"
          variant="danger"
          onClick={() => {
            setDiscounts(discounts.filter((d) => d.id !== draft.id));
            onClose();
            toast("Discount deleted", { label: "Undo", run: () => setDiscounts(discounts) });
          }}
        >
          <Trash2 className="size-5" aria-hidden="true" />
        </IconButton>
      )}
      footer={
        <Button
          variant="primary"
          className="flex-1"
          disabled={!nameOk}
          onClick={() => {
            const saved: Discount = { id: draft.id ?? newId(), match: match.trim(), centsOff };
            setDiscounts(draft.id ? discounts.map((d) => (d.id === saved.id ? saved : d)) : [...discounts, saved].slice(0, 30));
            onClose();
            toast(`${centsOff}¢ off at ${saved.match}`);
          }}
        >
          Save discount
        </Button>
      }
    >
      <div className="space-y-4">
        <TextField label="Station name" placeholder="Shell" maxLength={40} value={match} onChange={(e) => setMatch(e.target.value)} hint="Applies to every station with this in its name" />
        <NumberField label="Off each gallon" unit="¢" max={200.01} value={centsOff} onChange={setCentsOff} hint="If you have two for the same station, the bigger one counts" />
      </div>
    </Modal>
  );
}
