import { useState } from "react";
import { ChevronDown } from "lucide-react";
import type { LeaveSheet } from "../../services/hrmsApi";

const num = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/** The leave sheet on a phone: one line per person with the balance; a tap shows the months. */
export default function LeaveSheetPhone({ sheet, rows }: { sheet: LeaveSheet; rows: LeaveSheet["rows"] }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <ul className="space-y-2">
      {rows.map((r) => {
        const shown = open === r.empNo;
        const months = sheet.months.map((m, i) => ({ label: m.label, got: r.generated[i] ?? 0, used: r.utilised[i] ?? 0 })).filter((m) => m.got || m.used);
        return (
          <li key={r.empNo} className="rounded-card border border-border bg-card">
            <button type="button" aria-expanded={shown} onClick={() => setOpen(shown ? null : r.empNo)} className="flex w-full items-center gap-3 px-3 py-3 text-left">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-body font-semibold text-foreground">{r.name}</span>
                <span className="block truncate text-body text-muted-foreground">{[r.department, r.empNo].filter(Boolean).join(" · ")}</span>
              </span>
              <span className="text-right">
                <span className={`block text-section font-semibold tabular-nums ${r.balance < 0 ? "text-destructive" : "text-foreground"}`}>{num(r.balance)}</span>
                <span className="block text-caption text-muted-foreground">balance</span>
              </span>
              <ChevronDown className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${shown ? "rotate-180" : ""}`} />
            </button>
            {shown && (
              <div className="border-t border-border px-3 py-2 text-body">
                <dl className="grid grid-cols-3 gap-2 pb-2 text-center">
                  {([["Brought forward", r.previousYear], ["Earned", r.generatedTotal], ["Used", r.utilisedTotal]] as const).map(([k, v]) => (
                    <div key={k} className="rounded-field bg-muted px-1 py-2">
                      <dt className="text-caption text-muted-foreground">{k}</dt>
                      <dd className="font-semibold tabular-nums text-foreground">{num(v)}</dd>
                    </div>
                  ))}
                </dl>
                {months.map((m) => (
                  <div key={m.label} className="flex items-center gap-3 border-t border-border/60 py-1.5">
                    <span className="flex-1 text-foreground">{m.label}</span>
                    <span className="w-20 text-right tabular-nums text-muted-foreground">{m.got ? `+${num(m.got)}` : ""}</span>
                    <span className="w-20 text-right tabular-nums text-foreground">{m.used ? `used ${num(m.used)}` : ""}</span>
                  </div>
                ))}
                {months.length === 0 && <p className="py-1.5 text-muted-foreground">Nothing yet earned or used this year.</p>}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
