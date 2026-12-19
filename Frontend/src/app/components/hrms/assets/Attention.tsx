import { useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";
import { Badge } from "../../ui/badge";
import { useLiveRefresh } from "../../../hooks/useLiveRefresh";
import { say } from "./AssetDialogs";
import { assetsApi, day, rupees, type Attention } from "./assetsApi";

type Row = { id: string; name: string; line: string; critical?: boolean };

function Block({ title, tone, rows, onOpen }: { title: string; tone: "crit" | "warn" | "plain"; rows: Row[]; onOpen?: (id: string) => void }) {
  if (!rows.length) return null;
  const colour = tone === "crit" ? "text-crit" : tone === "warn" ? "text-warn" : "text-foreground";
  return (
    <section className="min-w-0 rounded-card border border-border bg-card p-3">
      <h3 className={`mb-1 flex items-baseline justify-between gap-2 text-body font-semibold ${colour}`}>{title}<span className="text-section tabular">{rows.length}</span></h3>
      <ul className="max-h-72 divide-y divide-border overflow-y-auto">
        {rows.map((r, i) => (
          <li key={`${r.id}-${i}`}>
            <button type="button" disabled={!onOpen} onClick={() => onOpen?.(r.id)} className="flex w-full items-center gap-2 py-2 text-left">
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5"><span className="truncate text-body font-medium text-foreground">{r.name}</span>{r.critical && <Badge variant="critical">A</Badge>}</span>
                <span className="block break-words text-caption text-muted-foreground">{r.line}</span>
              </span>
              {onOpen && <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Budget({ months }: { months: NonNullable<Attention["months"]> }) {
  const total = months.reduce((s, m) => s + m.maintenance + m.replacement, 0);
  const max = Math.max(1, ...months.map((m) => m.maintenance + m.replacement));
  return (
    <section className="min-w-0 rounded-card border border-border bg-card p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-body font-semibold text-foreground">To budget, next 12 months</h3>
        <span className="text-section font-semibold tabular text-foreground">{rupees(total)}</span>
      </div>
      <div className="mt-3 flex h-32 items-stretch gap-1">
        {months.map((m) => (
          <div key={m.month} className="flex min-w-0 flex-1 flex-col justify-end" title={`${m.month}: maintenance ${rupees(m.maintenance)}, replacement ${rupees(m.replacement)}`}>
            {m.replacement > 0 && <div className="rounded-t bg-warn" style={{ height: `${(m.replacement / max) * 100}%` }} />}
            <div className={`bg-primary ${m.replacement > 0 ? "" : "rounded-t"}`} style={{ height: `${(m.maintenance / max) * 100}%`, minHeight: 2 }} />
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-1">{months.map((m) => <div key={m.month} className="min-w-0 flex-1 text-center text-caption text-muted-foreground">{new Date(`${m.month}-01T00:00:00`).toLocaleDateString("en-IN", { month: "narrow" })}</div>)}</div>
      <div className="mt-2 flex gap-4 text-caption text-muted-foreground"><span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-primary" />Maintenance</span><span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-warn" />Replacement</span></div>
    </section>
  );
}

/** The plant head's first screen: only what needs doing, and the money coming up. */
export default function AttentionView({ onOpen, version }: { onOpen: (id: string) => void; version: number }) {
  const [d, setD] = useState<Attention | null>(null);
  const load = () => assetsApi.attention().then(setD).catch(say);
  useEffect(() => { void load(); }, [version]);
  useLiveRefresh(() => void load());
  if (!d) return <div className="py-8 text-center text-body text-muted-foreground">Loading...</div>;
  const quiet = !d.down.length && !d.unready.length && !d.overdue.length && !d.warranty.length && !d.replace.length && !d.low.length;
  const where = (r: { code: string; inside: string | null; department: string | null }) => [r.code, r.inside ? `in ${r.inside}` : "", r.department ?? ""].filter(Boolean).join(" · ");
  return (
    <div className="space-y-3">
      {quiet && <div className="rounded-card border border-dashed border-border p-8 text-center text-body text-muted-foreground">Nothing yet needs attention.</div>}
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-3 @3xl:grid-cols-2">
        <Block title="Stopped now" tone="crit" onOpen={onOpen} rows={d.down.map((r) => ({ id: r.id, name: r.name, critical: r.criticality === "A", line: `${r.problem} · since ${day(r.since.slice(0, 10))} · ${where(r)}` }))} />
        <Block title="Critical, not ready" tone="warn" onOpen={onOpen} rows={d.unready.map((r) => ({ id: r.id, name: r.name, line: `${r.gaps.join(" · ")} · ${where(r)}` }))} />
        <Block title="Maintenance overdue" tone="crit" onOpen={onOpen} rows={d.overdue.map((r) => ({ id: r.id, name: r.name, critical: r.criticality === "A", line: `Due ${day(r.dueOn)} · ${where(r)}` }))} />
        <Block title="Warranty ending in 60 days" tone="warn" onOpen={onOpen} rows={d.warranty.map((r) => ({ id: r.id, name: r.name, line: `Till ${day(r.until)} · ${where(r)}` }))} />
        <Block title="Compare replacing" tone="warn" onOpen={onOpen} rows={d.replace.map((r) => ({ id: r.id, name: r.name, line: `${rupees(r.spent)} spent in a year; a new one is ${rupees(r.replacement)}` }))} />
        <Block title="Stock running low" tone="plain" rows={d.low.map((r) => ({ id: r.id, name: r.name, line: `${r.stock} ${r.unit} left` }))} />
      </div>
      {d.months && <Budget months={d.months} />}
    </div>
  );
}
