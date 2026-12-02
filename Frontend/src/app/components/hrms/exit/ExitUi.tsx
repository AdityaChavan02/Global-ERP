import type { ReactNode } from "react";
import { Check, ChevronDown } from "lucide-react";
import type { ExitCase, ExitSlice } from "../../../services/exitApi";

export type Obj = Record<string, unknown>;
export const asObj = (v: unknown): Obj => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});
export const asList = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

export const STEPS: { slice: ExitSlice; label: string; path: string }[] = [
  { slice: "checklist", label: "Checklist", path: "/hrms/exit/checklist" },
  { slice: "handover", label: "Handover", path: "/hrms/exit/handover" },
  { slice: "noDues", label: "No Dues", path: "/hrms/exit/no-dues" },
  { slice: "settlement", label: "Settlement", path: "/hrms/exit/settlement" },
  { slice: "exitInterview", label: "Interview", path: "/hrms/exit/interview" },
];

export const CHECKLIST_SIZE = 8;
export const CLEARANCES = 4;

/** How far one step has got, in a few words, and whether it is finished. */
export function progress(c: Partial<ExitCase> | null, slice: ExitSlice): { done: boolean; text: string } {
  const v = c ? (c as Obj)[slice] : null;
  const o = asObj(v);
  if (slice === "checklist") {
    const n = asList<Obj>(Array.isArray(v) ? v : o.items).filter((i) => i.done).length;
    return { done: n >= CHECKLIST_SIZE, text: n ? `${n} of ${CHECKLIST_SIZE}` : "Not started" };
  }
  if (slice === "noDues") {
    const n = Object.values(asObj(o.departments)).filter((d) => asObj(d).cleared).length;
    return { done: n >= CLEARANCES, text: n ? `${n} of ${CLEARANCES} cleared` : "Not started" };
  }
  if (slice === "settlement") {
    const net = String(o.netPayable ?? "");
    if (net) return { done: true, text: "Amount recorded" };
    return { done: false, text: Object.keys(asObj(o.lines)).length ? "Being worked out" : "Not started" };
  }
  if (slice === "handover") {
    const n = ["projects", "tasks", "documents", "access"].reduce((s, k) => s + asList(o[k]).length, 0);
    return { done: n > 0, text: n ? `${n} item${n === 1 ? "" : "s"}` : "Not started" };
  }
  const answered = asList(o.reasons).length > 0 || Object.keys(asObj(o.ratings)).length > 0;
  return { done: answered, text: answered ? (o.submittedBy === "employee" ? "Answered by employee" : "Recorded") : "Not started" };
}

export const day = (v: string | null | undefined) => {
  if (!v) return "";
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? v : d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
};

export function Card({ title, aside, children }: { title?: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-3 rounded-card border border-border bg-card p-4">
      {(title || aside) && (
        <div className="flex items-center justify-between gap-3">
          {title && <h2 className="text-label font-semibold text-foreground">{title}</h2>}
          {aside}
        </div>
      )}
      {children}
    </section>
  );
}

/** A section most visits do not need: closed until asked for. */
export function Fold({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <details className="group rounded-card border border-border bg-card">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 px-4 py-2 [&::-webkit-details-marker]:hidden">
        <span className="flex-1">
          <span className="block text-label font-semibold text-foreground">{title}</span>
          {note && <span className="block text-caption text-muted-foreground">{note}</span>}
        </span>
        <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
      </summary>
      <div className="space-y-3 border-t border-border p-4">{children}</div>
    </details>
  );
}

/** A large tick: the whole line is the button. */
export function Tick({ label, hint, on, onToggle, disabled }: { label: string; hint?: ReactNode; on: boolean; onToggle: () => void; disabled?: boolean }) {
  return (
    <button type="button" role="checkbox" aria-checked={on} disabled={disabled} onClick={onToggle} className="flex min-h-11 w-full items-start gap-3 text-left">
      <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 ${on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card"}`}>
        {on && <Check className="h-4 w-4" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-body text-foreground">{label}</span>
        {hint && <span className="block text-caption text-muted-foreground">{hint}</span>}
      </span>
    </button>
  );
}

/** One choice (or several) as buttons rather than small circles. */
export function Choices({ options, picked, onPick, label, columns }: { options: string[]; picked: string[]; onPick: (v: string) => void; label: string; columns?: number }) {
  return (
    <div role="group" aria-label={label} className={columns ? "grid gap-1.5" : "flex flex-wrap gap-2"} style={columns ? { gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` } : undefined}>
      {options.map((o) => {
        const on = picked.includes(o);
        return (
          <button key={o} type="button" aria-pressed={on} onClick={() => onPick(o)} className={`min-h-11 rounded-field border px-2.5 text-caption transition-colors ${on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-foreground hover:bg-muted"}`}>
            {o}
          </button>
        );
      })}
    </div>
  );
}

export const AREA = "w-full rounded-field border border-border bg-input px-3 py-2 text-body";
