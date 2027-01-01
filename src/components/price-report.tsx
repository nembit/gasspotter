"use client";
import { Users } from "lucide-react";
import { useState } from "react";
import { getFreshness } from "@/lib/freshness";
import { formatPrice } from "@/lib/price";
import { FUEL_GRADES, GRADE_LABELS, type ApiError, type CommunityReport, type FuelGrade, type Station } from "@/lib/types";
import { GRADE_OPTIONS } from "./fill-up-dialog";
import { Button } from "./ui/button";
import { PriceField } from "./ui/field";
import { Select } from "./ui/select";

/** Further than this from the listed price is probably a typo, so ask once more. */
const SURPRISING_DIFFERENCE = 0.15;

export function PriceReport({ station, initialGrade, now, onReported }: {
  station: Station;
  initialGrade: FuelGrade;
  now: number;
  onReported: (grade: FuelGrade, report: CommunityReport) => void;
}) {
  const [open, setOpen] = useState(false);
  const [grade, setGrade] = useState(initialGrade);
  const [mills, setMills] = useState<number | null>(null);
  const [sending, setSending] = useState(false);
  const [doubleChecked, setDoubleChecked] = useState(false);
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);

  const report = station.reports?.[grade];
  const listed = station.prices[grade];
  const surprising = mills !== null && listed && Math.abs(mills / listed.priceMills - 1) > SURPRISING_DIFFERENCE;

  const send = async (priceMills: number) => {
    setSending(true);
    setMessage(null);
    try {
      const response = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stationId: station.id, grade, priceMills }),
      });
      const body = await response.json();
      if (!response.ok) throw body.error as ApiError;
      const saved = body as CommunityReport;
      onReported(grade, saved);
      setOpen(false);
      setMills(null);
      setDoubleChecked(false);
      setMessage({
        error: false,
        text: saved.confirmed && saved.mine
          ? "Thanks. Other drivers agree, so this price now counts in the rankings."
          : "Thanks. Your report is showing. It counts in the rankings once another driver agrees.",
      });
    } catch (e) {
      const known = e as Partial<ApiError>;
      setMessage({ error: true, text: known.code && known.message ? known.message : "Your report wasn’t sent. Check your connection and try again." });
    } finally {
      setSending(false);
    }
  };

  const changeGrade = (next: FuelGrade) => {
    setGrade(next);
    setDoubleChecked(false);
    setMessage(null);
  };

  return (
    <section className="mt-6 border-t border-line pt-6">
      <h3 className="font-semibold">At this station?</h3>
      {FUEL_GRADES.map((g) => {
        const r = station.reports?.[g];
        return r && <ReportLine key={g} grade={g} report={r} now={now} />;
      })}

      {report && !report.mine && !open && grade === initialGrade && (
        <Button variant="primary" className="mt-3 w-full" disabled={sending} onClick={() => send(report.priceMills)}>
          I see {formatPrice(report.priceMills)} too
        </Button>
      )}

      {!open ? (
        <Button
          className="mt-3 w-full"
          onClick={() => {
            setOpen(true);
            setMessage(null);
          }}
        >
          Report a price
        </Button>
      ) : (
        <form
          noValidate
          className="mt-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (mills === null) return setMessage({ error: true, text: "Enter the price as shown on the sign, like 3.19." });
            if (surprising && !doubleChecked) {
              setDoubleChecked(true);
              return setMessage({ error: true, text: `That’s far from the listed ${formatPrice(listed!.priceMills)}. If it’s right, send it again.` });
            }
            void send(mills);
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            <Select label="Fuel" options={GRADE_OPTIONS} value={grade} onChange={changeGrade} />
            <PriceField
              label="Price on the sign"
              autoFocus
              value={mills}
              onChange={(next) => {
                setMills(next);
                setDoubleChecked(false);
                setMessage(null);
              }}
            />
          </div>
          <div className="mt-3 flex gap-2">
            <Button
              onClick={() => {
                setOpen(false);
                setMills(null);
                changeGrade(initialGrade);
              }}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={sending} className="flex-1">
              {sending ? "Sending…" : mills === null ? "Send report" : `Send ${formatPrice(mills)}`}
            </Button>
          </div>
          <p className="mt-2 text-sm text-muted">Only report while parked. Use the credit price if the sign shows two.</p>
        </form>
      )}
      {message && (
        <p role={message.error ? "alert" : "status"} className={`mt-2 font-medium ${message.error ? "text-danger" : "text-accent"}`}>
          {message.text}
        </p>
      )}
    </section>
  );
}

function ReportLine({ grade, report, now }: { grade: FuelGrade; report: CommunityReport; now: number }) {
  const others = report.reporters - (report.mine ? 1 : 0);
  const who = report.mine
    ? others > 0 ? `You and ${others} ${others === 1 ? "other driver" : "other drivers"}` : "You"
    : `${others} ${others === 1 ? "driver" : "drivers"}`;
  return (
    <p className="mt-2 flex items-start gap-2">
      <Users className="mt-1 size-4 shrink-0 text-accent" aria-hidden="true" />
      <span>
        {who} reported {GRADE_LABELS[grade].toLowerCase()} at <strong className="font-semibold">{formatPrice(report.priceMills)}</strong>,{" "}
        {getFreshness(report.reportedAt, now).label.replace(/^Updated /, "")}
        {!report.confirmed && <span className="text-muted"> (not confirmed yet)</span>}
      </span>
    </p>
  );
}
