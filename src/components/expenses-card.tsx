"use client";
import { ReceiptText, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { addDays, formatDate } from "@/lib/dates";
import { EXPENSE_KINDS, EXPENSE_NAMES, costsSince, type Expense, type ExpenseKind } from "@/lib/expenses";
import { costOf, type FillUp } from "@/lib/fill-ups";
import { newId } from "@/lib/id";
import { formatDollars } from "@/lib/price";
import { useExpenses, useGarage } from "@/lib/user-data";
import { Button, IconButton } from "./ui/button";
import { Card } from "./ui/card";
import { DateField } from "./ui/date-field";
import { TextField } from "./ui/field";
import { Modal } from "./ui/modal";
import { Select } from "./ui/select";
import { toast } from "./ui/toast";

const KIND_OPTIONS = EXPENSE_KINDS.map((value) => ({ value, label: EXPENSE_NAMES[value] }));
const NO_VEHICLE = "none";
const ROWS_AT_FIRST = 5;

/** Everything the car costs besides gas, next to the gas. */
export function ExpensesCard({ fillUps, vehicleId, today }: {
  /** Already limited to the chosen vehicle. */
  fillUps: FillUp[];
  /** Null for all vehicles. */
  vehicleId: string | null;
  today: string;
}) {
  const [all] = useExpenses();
  const [editing, setEditing] = useState<Expense | "new" | null>(null);
  const [showAll, setShowAll] = useState(false);
  const expenses = useMemo(
    () => all.filter((e) => vehicleId === null || e.vehicleId === vehicleId).sort((a, b) => b.date.localeCompare(a.date)),
    [all, vehicleId],
  );
  const yearAgo = addDays(today, -365);
  const costs = costsSince(expenses, fillUps.filter((f) => f.date > yearAgo).reduce((sum, f) => sum + costOf(f), 0), yearAgo);
  const rows = showAll ? expenses : expenses.slice(0, ROWS_AT_FIRST);

  return (
    <Card title="Other car costs" hint="Insurance, repairs, parking and the rest" action={<Button onClick={() => setEditing("new")}>Add</Button>}>
      {expenses.length === 0 ? (
        <p className="flex items-center gap-2 text-muted">
          <ReceiptText className="size-5 shrink-0" aria-hidden="true" />
          Add one to see what your car really costs in a year
        </p>
      ) : (
        <>
          <p className="text-sm text-muted">Last 12 months, with gas</p>
          <p className="font-sign text-4xl leading-tight font-bold tabular-nums">{formatDollars(costs.total)}</p>
          <ul className="mt-3 space-y-2.5">
            {costs.rows.map((r) => (
              <li key={r.name} className="text-sm">
                <span className="flex justify-between gap-3"><span>{r.name}</span><span className="tabular-nums">{formatDollars(r.mills)}</span></span>
                <span aria-hidden="true" className="mt-1 block h-1.5 overflow-hidden rounded-full bg-control">
                  <span className="block h-full rounded-full bg-accent" style={{ width: `${Math.max(1, (r.mills / costs.total) * 100)}%` }} />
                </span>
              </li>
            ))}
          </ul>
          <ul className="mt-5 divide-y divide-line border-t border-line">
            {rows.map((e) => (
              <li key={e.id}>
                <button type="button" onClick={() => setEditing(e)} className="flex min-h-14 w-full items-center justify-between gap-3 rounded-lg py-2 text-left">
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{e.note || EXPENSE_NAMES[e.kind]}</span>
                    <span className="block truncate text-sm text-muted">{formatDate(e.date)}{e.note && `, ${EXPENSE_NAMES[e.kind].toLowerCase()}`}</span>
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums">{formatDollars(e.amountMills)}</span>
                </button>
              </li>
            ))}
          </ul>
          {rows.length < expenses.length && (
            <Button className="mt-3 w-full" onClick={() => setShowAll(true)}>Show {expenses.length - rows.length} more</Button>
          )}
        </>
      )}
      {editing && <ExpenseDialog expense={editing === "new" ? null : editing} vehicleId={vehicleId} today={today} onClose={() => setEditing(null)} />}
    </Card>
  );
}

function ExpenseDialog({ expense, vehicleId, today, onClose }: { expense: Expense | null; vehicleId: string | null; today: string; onClose: () => void }) {
  const [all, setAll] = useExpenses();
  const [garage] = useGarage();
  const [kind, setKind] = useState<ExpenseKind>(expense?.kind ?? "service");
  const [amount, setAmount] = useState(expense ? (expense.amountMills / 1000).toFixed(2) : "");
  const [date, setDate] = useState(expense?.date ?? today);
  const [note, setNote] = useState(expense?.note ?? "");
  const [vehicle, setVehicle] = useState(expense ? expense.vehicleId : (vehicleId ?? garage.activeId));
  const [tried, setTried] = useState(false);
  const dollars = Number(amount.replaceAll(",", ""));
  const ok = dollars > 0 && dollars < 1_000_000;
  const save = () => {
    setTried(true);
    if (!ok) return;
    const saved: Expense = { id: expense?.id ?? newId(), vehicleId: vehicle, date, kind, amountMills: Math.round(dollars * 100) * 10, note: note.trim() };
    setAll([saved, ...all.filter((e) => e.id !== saved.id)]);
    onClose();
    toast(expense ? "Cost updated" : "Cost saved");
  };
  return (
    <Modal
      title={expense ? "Edit cost" : "Add cost"}
      onClose={onClose}
      actions={expense && (
        <IconButton
          label="Delete cost"
          variant="danger"
          onClick={() => {
            setAll(all.filter((e) => e.id !== expense.id));
            onClose();
            toast("Cost deleted", { label: "Undo", run: () => setAll(all) });
          }}
        >
          <Trash2 className="size-5" aria-hidden="true" />
        </IconButton>
      )}
      footer={<Button variant="primary" className="flex-1" onClick={save}>Save cost</Button>}
    >
      <div className="space-y-4">
        <Select label="What for" options={KIND_OPTIONS} value={kind} onChange={setKind} />
        <div className="grid grid-cols-2 gap-3">
          <TextField label="Amount" unit="$" inputMode="decimal" maxLength={10} value={amount} onChange={(e) => setAmount(e.target.value)} error={tried && !ok ? "Enter an amount" : null} />
          <DateField label="Date" value={date} max={today} onChange={setDate} />
        </div>
        <TextField label="Note (optional)" placeholder="New front tires" maxLength={80} value={note} onChange={(e) => setNote(e.target.value)} />
        {garage.vehicles.length > 0 && (
          <Select
            label="Vehicle"
            options={[...garage.vehicles.map((v) => ({ value: v.id, label: v.name })), { value: NO_VEHICLE, label: "No vehicle" }]}
            value={garage.vehicles.some((v) => v.id === vehicle) ? vehicle! : NO_VEHICLE}
            onChange={(id) => setVehicle(id === NO_VEHICLE ? null : id)}
          />
        )}
      </div>
    </Modal>
  );
}
