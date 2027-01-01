"use client";
import { countFilters, NO_FILTERS, type Filters } from "@/lib/filters";
import { Button } from "./ui/button";
import { PriceField, Switch, TextField } from "./ui/field";
import { Modal } from "./ui/modal";

export function FiltersDialog({ filters, name, count, onFilters, onName, onClose }: {
  filters: Filters;
  name: string;
  /** Stations left with these filters. */
  count: number;
  onFilters: (next: Filters) => void;
  onName: (name: string) => void;
  onClose: () => void;
}) {
  const set = (patch: Partial<Filters>) => onFilters({ ...filters, ...patch });
  return (
    <Modal
      title="Filter stations"
      onClose={onClose}
      footer={
        <>
          <Button
            disabled={countFilters(filters, name) === 0}
            onClick={() => {
              onFilters(NO_FILTERS);
              onName("");
            }}
          >
            Clear
          </Button>
          <Button variant="primary" className="flex-1" onClick={onClose}>
            Show {count} {count === 1 ? "station" : "stations"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <TextField label="Name or street" maxLength={60} value={name} onChange={(e) => onName(e.target.value)} />
          <PriceField label="Price at most" value={filters.maxMills} onChange={(maxMills) => set({ maxMills })} />
        </div>
        <div>
          <Switch label="Hide outdated prices" hint="Older than three days, or with no date" checked={filters.hideOld} onChange={(hideOld) => set({ hideOld })} />
          <Switch label="Hide stations without a price" checked={filters.hideUnpriced} onChange={(hideUnpriced) => set({ hideUnpriced })} />
          <Switch label="Hide closed stations" checked={filters.hideClosed} onChange={(hideClosed) => set({ hideClosed })} />
          <Switch label="Hide members-only stations" hint="Warehouse clubs such as Costco" checked={filters.hideClubs} onChange={(hideClubs) => set({ hideClubs })} />
        </div>
      </div>
    </Modal>
  );
}
