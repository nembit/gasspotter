"use client";
import { Users } from "lucide-react";
import { useId, useState } from "react";
import { getFreshness } from "@/lib/freshness";
import { formatPrice } from "@/lib/price";
import { parseReportedPrice } from "@/lib/reports";
import { FUEL_GRADES, GRADE_LABELS, type ApiError, type CommunityReport, type FuelGrade, type Station } from "@/lib/types";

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
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [doubleChecked, setDoubleChecked] = useState(false);
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);
  const inputId = useId();
  const gradeId = useId();
  const messageId = useId();

  const mills = parseReportedPrice(text);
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
      setText("");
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
    <section className="mt-5 border-t border-line pt-5">
      <h3 className="font-semibold">At this station?</h3>
      {FUEL_GRADES.map((g) => {
        const r = station.reports?.[g];
        return r && <ReportLine key={g} grade={g} report={r} now={now} />;
      })}

      {report && !report.mine && !open && grade === initialGrade && (
        <button
          type="button"
          disabled={sending}
          onClick={() => send(report.priceMills)}
          className="mt-3 min-h-12 w-full rounded-xl bg-accent px-4 font-semibold text-accent-ink disabled:opacity-70"
        >
          I see {formatPrice(report.priceMills)} too
        </button>
      )}

      {!open ? (
        <button
          type="button"
          onClick={() => {
            setOpen(true);
            setMessage(null);
          }}
          className="mt-3 min-h-12 w-full rounded-xl bg-control px-4 font-semibold"
        >
          Report a price
        </button>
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
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor={gradeId} className="mb-1 block text-sm text-muted">Fuel</label>
              <select
                id={gradeId}
                value={grade}
                onChange={(e) => changeGrade(e.target.value as FuelGrade)}
                className="min-h-12 w-full rounded-xl border border-line bg-surface px-3 text-base"
              >
                {FUEL_GRADES.map((g) => <option key={g} value={g}>{GRADE_LABELS[g]}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor={inputId} className="mb-1 block text-sm text-muted">Price on the sign</label>
              <input
                id={inputId}
                autoFocus
                inputMode="decimal"
                autoComplete="off"
                maxLength={7}
                placeholder="3.19"
                value={text}
                aria-describedby={message ? messageId : undefined}
                onChange={(e) => {
                  setText(e.target.value);
                  setDoubleChecked(false);
                  setMessage(null);
                }}
                className="min-h-12 w-full rounded-xl border border-line bg-surface px-3 text-base tabular-nums placeholder:text-muted"
              />
            </div>
          </div>
          <div className="mt-2 flex gap-2">
            <button type="submit" disabled={sending} className="min-h-12 flex-1 rounded-xl bg-accent px-4 font-semibold text-accent-ink disabled:opacity-70">
              {sending ? "Sending…" : mills === null ? "Send report" : `Send ${formatPrice(mills)}`}
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setMessage(null);
                changeGrade(initialGrade);
              }}
              className="min-h-12 rounded-xl bg-control px-4 font-semibold"
            >
              Cancel
            </button>
          </div>
          <p className="mt-2 text-sm text-muted">Only report while parked. Use the credit price if the sign shows two.</p>
        </form>
      )}
      {message && (
        <p id={messageId} role={message.error ? "alert" : "status"} className={`mt-2 font-medium ${message.error ? "text-danger" : "text-accent"}`}>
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
