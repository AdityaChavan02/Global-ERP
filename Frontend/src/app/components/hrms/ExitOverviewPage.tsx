import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import { ChevronRight, Search } from "lucide-react";
import PageContainer from "../shell/PageContainer";
import { Input } from "../ui/input";
import { Badge } from "../ui/badge";
import { Combobox } from "../ui/combobox";
import { tasksApi, DirectoryEmployee } from "../../services/tasksApi";
import { exitApi, ExitCase, ExitSlice } from "../../services/exitApi";
import { day, progress } from "./exit/ExitUi";
import { useExitSteps } from "./exit/useExitSteps";
import { getCurrentUser, hasArea } from "../../utils/auth";
import ExitTabs from "./exit/ExitTabs";

const FINISHED = ["Closed", "Settled"];

/** Days from today to the last working day; null when no day is set. */
function daysLeft(v: string | null): number | null {
  if (!v) return null;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return null;
  const today = new Date();
  return Math.round((d.setHours(0, 0, 0, 0) - today.setHours(0, 0, 0, 0)) / 86400000);
}

/**
 * Everyone who is leaving, with how far each has got. Used for the overview, and on each step's own screen
 * to choose whom to work on.
 */
export function ExitCases({ step }: { step?: ExitSlice }) {
  const [cases, setCases] = useState<ExitCase[] | null>(null);
  const [people, setPeople] = useState<DirectoryEmployee[]>([]);
  const [search, setSearch] = useState("");
  const [show, setShow] = useState<"open" | "all">("open");
  const navigate = useNavigate();
  const STEPS = useExitSteps();
  // Only HR starts an exit; finance works on the ones already open.
  const canStart = hasArea(getCurrentUser(), "separation");

  useEffect(() => {
    let alive = true;
    exitApi.list().then((r) => alive && setCases(r.success ? r.data : [])).catch(() => alive && setCases([]));
    tasksApi.directory().then((r) => alive && r.success && setPeople(r.employees)).catch(() => undefined);
    return () => { alive = false; };
  }, []);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (cases ?? [])
      .filter((c) => show === "all" || !FINISHED.includes(c.status))
      .filter((c) => !q || c.employeeName.toLowerCase().includes(q) || c.employeeId.toLowerCase().includes(q))
      .sort((a, b) => (daysLeft(a.lastWorkingDay) ?? 9999) - (daysLeft(b.lastWorkingDay) ?? 9999));
  }, [cases, search, show]);

  const path = (STEPS.find((s) => s.slice === step) ?? STEPS[0]).path;
  const open = (cases ?? []).filter((c) => !FINISHED.includes(c.status)).length;

  return (
    <div className="space-y-4">
      {canStart && <div className="space-y-1">
        <div className="text-caption text-muted-foreground">Start or open an exit</div>
        <div className="max-w-md">
          <Combobox
            value=""
            onChange={(v) => v && navigate(`${path}?emp=${encodeURIComponent(v)}`)}
            options={people.map((d) => ({ value: d.EMPNO, label: d.name, hint: [d.department, d.EMPNO].filter(Boolean).join(" · ") }))}
            placeholder="Choose an employee"
            searchPlaceholder="Type a name or department..."
          />
        </div>
      </div>}

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-field border border-border p-0.5" role="group" aria-label="Which exits">
          {([["open", `Open (${open})`], ["all", `All (${cases?.length ?? 0})`]] as const).map(([k, label]) => (
            <button key={k} type="button" aria-pressed={show === k} onClick={() => setShow(k)} className={`min-h-10 rounded-field px-3 text-caption ${show === k ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>{label}</button>
          ))}
        </div>
        {(cases?.length ?? 0) > 5 && (
          <div className="relative min-w-40 flex-1 sm:max-w-xs">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input aria-label="Search exits" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name" className="pl-9" />
          </div>
        )}
      </div>

      {cases === null && <p className="py-8 text-center text-muted-foreground">Loading...</p>}
      {cases !== null && rows.length === 0 && <p className="rounded-card border border-dashed border-border py-8 text-center text-caption text-muted-foreground">{show === "open" ? "No one is on the way out." : "No exits recorded."}</p>}

      <ul className="grid gap-3 lg:grid-cols-2">
        {rows.map((c) => {
          const left = daysLeft(c.lastWorkingDay);
          const done = STEPS.filter((s) => progress(c, s.slice).done).length;
          return (
            <li key={c.id} className="rounded-card border border-border bg-card">
              <Link to={`${path}?emp=${encodeURIComponent(c.employeeId)}`} className="flex items-center gap-3 px-4 pt-3">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body font-semibold text-foreground">{c.employeeName}</span>
                  <span className="block truncate text-caption text-muted-foreground">{[c.department, c.employeeId].filter(Boolean).join(" · ")}</span>
                </span>
                <Badge variant="secondary">{c.status}</Badge>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
              </Link>
              <div className="px-4 pt-1 text-caption">
                {left === null ? <span className="text-muted-foreground">Last working day not set</span>
                  : <span className={left < 0 && done < STEPS.length ? "text-crit" : "text-muted-foreground"}>
                      Last day {day(c.lastWorkingDay)}{left > 0 ? `, ${left} days left` : left === 0 ? ", today" : done < STEPS.length ? ", passed with steps open" : ""}
                    </span>}
              </div>
              <div className="mx-4 mt-2 h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={done} aria-valuemin={0} aria-valuemax={STEPS.length} aria-label="Steps done">
                <div className="h-full bg-primary" style={{ width: `${(done / STEPS.length) * 100}%` }} />
              </div>
              <div className="flex flex-wrap gap-1.5 px-4 py-3">
                {STEPS.map((s) => {
                  const p = progress(c, s.slice);
                  return (
                    <Link key={s.slice} to={`${s.path}?emp=${encodeURIComponent(c.employeeId)}`} title={p.text}
                      className={`inline-flex min-h-9 items-center rounded-full border px-3 text-caption ${p.done ? "border-good/40 bg-good-soft text-good" : p.text === "Not started" ? "border-border text-muted-foreground" : "border-warn/40 text-foreground"}`}>
                      {p.done ? "✓ " : ""}{s.label}
                    </Link>
                  );
                })}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default function ExitOverviewPage() {
  return (
    <PageContainer title="Exit">
      <ExitTabs />
      <ExitCases />
    </PageContainer>
  );
}
