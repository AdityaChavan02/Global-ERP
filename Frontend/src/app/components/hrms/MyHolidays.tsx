import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import PageContainer from "../shell/PageContainer";
import { hrmsApi, Holiday, LeaveApplication, LEAVE_TYPE_LABELS } from "../../services/hrmsApi";
import { dayKey, financialYearMonths, financialYearOf } from "../../utils/financialYear";

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];
const monthTitle = (y: number, m: number) => new Date(y, m, 1).toLocaleDateString("en-GB", { month: "long" });
const longDay = (key: string) => new Date(`${key}T00:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });

/** The company holiday calendar for one financial year (April to March) on one screen, with the person's own leave marked. */
export default function MyHolidays() {
  const today = dayKey(new Date());
  const [year, setYear] = useState(() => financialYearOf(new Date()));
  const [holidays, setHolidays] = useState<Holiday[] | null>(null);
  const [leave, setLeave] = useState<LeaveApplication[]>([]);
  const [picked, setPicked] = useState("");
  // A phone shows one month at a time, chosen from a list; wider screens show the whole year.
  const [phoneMonth, setPhoneMonth] = useState(() => new Date().getMonth());

  useEffect(() => {
    hrmsApi.listMyLeaveApplications().then((r) => setLeave(r.data ?? [])).catch(() => setLeave([]));
  }, []);
  useEffect(() => {
    setHolidays(null);
    setPicked("");
    Promise.all([year, year + 1].map((y) => hrmsApi.listHolidays(y)))
      .then((r) => setHolidays(r.flatMap((x) => x.data ?? [])))
      .catch(() => setHolidays([]));
  }, [year]);

  // Holidays are stored as UTC midnight of the day, so the day is the first ten characters.
  const list = useMemo(
    () => (holidays ?? [])
      .map((h) => ({ key: h.date.slice(0, 10), name: h.name, optional: h.type === "OPTIONAL" }))
      .filter((h) => h.key >= `${year}-04-01` && h.key <= `${year + 1}-03-31`)
      .sort((a, b) => a.key.localeCompare(b.key)),
    [holidays, year],
  );
  const byDay = useMemo(() => new Map(list.map((h) => [h.key, h])), [list]);

  const myLeave = useMemo(() => {
    const m = new Map<string, string>();
    for (const a of leave) {
      if (a.status === "REJECTED" || a.status === "CANCELLED") continue;
      const end = new Date(`${a.endDate.slice(0, 10)}T00:00:00`);
      for (const d = new Date(`${a.startDate.slice(0, 10)}T00:00:00`); d <= end; d.setDate(d.getDate() + 1)) {
        m.set(dayKey(d), `${LEAVE_TYPE_LABELS[a.leaveType]}${a.halfDay ? " (half day)" : ""}${a.status === "PENDING" ? ", pending" : ""}`);
      }
    }
    return m;
  }, [leave]);

  const next = list.find((h) => h.key >= today);
  const about = picked ? [byDay.get(picked)?.name, myLeave.get(picked)].filter(Boolean).join(" · ") : "";
  const arrow = "flex h-9 w-9 items-center justify-center rounded-full border border-border hover:bg-muted";

  return (
    <PageContainer title="Holiday Calendar">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button type="button" aria-label="Previous financial year" onClick={() => setYear(year - 1)} className={arrow}><ChevronLeft className="h-4 w-4" /></button>
            <div className="text-body font-semibold tabular-nums text-foreground">April {year} – March {year + 1}</div>
            <button type="button" aria-label="Next financial year" onClick={() => setYear(year + 1)} className={arrow}><ChevronRight className="h-4 w-4" /></button>
          </div>
          <p className="text-caption text-muted-foreground" aria-live="polite">
            {about ? <><span className="font-semibold text-foreground">{longDay(picked)}</span> · {about}</>
              : holidays === null ? "Loading..."
              : <>{list.length} holiday{list.length === 1 ? "" : "s"}{next ? <> · next: <span className="font-semibold text-foreground">{next.name}</span>, {longDay(next.key)}</> : null}</>}
          </p>
        </div>

        <select aria-label="Month" value={phoneMonth} onChange={(e) => setPhoneMonth(Number(e.target.value))} className="h-11 w-full rounded-field border border-border bg-card px-3 text-body font-semibold text-foreground @2xl:hidden">
          {financialYearMonths(year).map(({ y, m }) => <option key={m} value={m}>{monthTitle(y, m)} {y}</option>)}
        </select>

        <div className="flex flex-col gap-3 @5xl:flex-row @5xl:items-start">
          <div className="grid min-w-0 flex-1 grid-cols-1 gap-1.5 @2xl:grid-cols-4 @2xl:gap-3">
            {financialYearMonths(year).map(({ y, m }) => (
              <section key={`${y}-${m}`} className={`min-w-0 rounded-card border border-border bg-card p-3 @2xl:block @2xl:p-2.5 ${m === phoneMonth ? "" : "hidden"}`}>
                <h2 className="mb-1 text-center text-caption font-semibold text-foreground">{monthTitle(y, m)}</h2>
                <div className="grid grid-cols-7 text-center text-body leading-9 tabular-nums @2xl:text-[12px] @2xl:leading-[22px]">
                  {WEEKDAYS.map((w, i) => <div key={i} className="text-muted-foreground">{w}</div>)}
                  {Array.from({ length: new Date(y, m, 1).getDay() }, (_, i) => <div key={`b${i}`} />)}
                  {Array.from({ length: new Date(y, m + 1, 0).getDate() }, (_, i) => {
                    const key = dayKey(new Date(y, m, i + 1));
                    const h = byDay.get(key);
                    const mine = myLeave.get(key);
                    const tone = h ? (h.optional ? "bg-amber-100 font-bold text-amber-900" : "bg-amber-400 font-bold text-black")
                      : mine ? "bg-emerald-200 font-bold text-emerald-950" : "text-foreground";
                    const cls = `mx-auto h-9 w-full max-w-9 rounded-full ${tone} ${key === today ? "ring-2 ring-primary" : ""} @2xl:h-[22px] @2xl:max-w-[22px]`;
                    return h || mine
                      ? <button key={key} type="button" title={h?.name ?? mine} aria-label={`${longDay(key)}: ${[h?.name, mine].filter(Boolean).join(", ")}`} onClick={() => setPicked(picked === key ? "" : key)} className={cls}>{i + 1}</button>
                      : <div key={key} className={cls}>{i + 1}</div>;
                  })}
                </div>
              </section>
            ))}
          </div>

          <aside className="rounded-card border border-border bg-card p-3 @5xl:w-64 @5xl:shrink-0">
            <div className="mb-2 flex flex-wrap gap-x-3 gap-y-1 text-caption text-muted-foreground">
              <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-amber-400" />Holiday</span>
              <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-amber-100 ring-1 ring-amber-300" />Optional</span>
              <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-emerald-200" />Your leave</span>
            </div>
            {holidays !== null && list.length === 0 && <p className="py-4 text-center text-caption text-muted-foreground">No holidays added for this year yet.</p>}
            <ul className="divide-y divide-border">
              {list.map((h) => (
                <li key={`${h.key}-${h.name}`} className={`flex items-baseline justify-between gap-2 py-1.5 text-caption ${h.key < today ? "text-muted-foreground" : "text-foreground"}`}>
                  <span className="min-w-0 font-semibold">{h.name}{h.optional ? " (optional)" : ""}</span>
                  <span className="shrink-0 tabular-nums">{longDay(h.key)}</span>
                </li>
              ))}
            </ul>
          </aside>
        </div>
      </div>
    </PageContainer>
  );
}
