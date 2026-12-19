import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Card, CardContent } from "../ui/card";
import { dayKey as iso } from "../../utils/financialYear";
import { hrmsApi, Holiday, LeaveApplication, LEAVE_TYPE_LABELS } from "../../services/hrmsApi";

const WEEKDAY_LABELS = ["S", "M", "T", "W", "T", "F", "S"];

type DayKind = "holiday" | "halfday" | "leave" | "pending" | null;

/** Swatch classes per kind - the same colours in the grid and the list. */
const KIND_DOT: Record<Exclude<DayKind, null>, string> = {
  holiday: "bg-amber-400",
  halfday: "bg-orange-500",
  leave: "bg-emerald-500",
  pending: "bg-emerald-300",
};
const KIND_CELL: Record<Exclude<DayKind, null>, string> = {
  holiday: "bg-amber-100 text-amber-900 font-bold",
  halfday: "bg-orange-100 text-orange-900 font-bold",
  leave: "bg-emerald-100 text-emerald-900 font-bold",
  pending: "text-emerald-700 ring-1 ring-inset ring-emerald-300",
};


const dayName = (d: Date) => d.toLocaleDateString("en-GB", { weekday: "short" });
const dayMon = (d: Date) => d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" });

/**
 * F3.6 - the holiday calendar inside the employee's leave view. Marks this
 * month's public holidays plus the employee's own applied leave (half day,
 * approved, pending) in the grid, and lists them all in a column beside it.
 * Holiday source is the F10 calendar HR maintains in Policy Configuration.
 */
export default function HolidayCalendarWidget({
  leaveApplications = [],
}: {
  leaveApplications?: LeaveApplication[];
}) {
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const now = new Date();
    Promise.all([-1, 0, 1].map((step) => hrmsApi.listHolidays(now.getFullYear() + step)))
      .then((years) => setHolidays(years.flatMap((y) => y.data ?? [])))
      .catch((e) => console.error("We couldn't load holidays just now. Please try again in a moment.", e))
      .finally(() => setLoading(false));
  }, []);

  const today = new Date();
  // The month on screen, as steps from this month; the arrows move it.
  const [offset, setOffset] = useState(0);
  const shown = new Date(today.getFullYear(), today.getMonth() + offset, 1);
  const year = shown.getFullYear();
  const month = shown.getMonth();
  const monthLabel = shown.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  const isThisMonth = offset === 0;

  const holidayByDay = useMemo(() => {
    const m = new Map<string, string>();
    for (const h of holidays) m.set(h.date.slice(0, 10), h.name);
    return m;
  }, [holidays]);

  /** date-string -> the kind + a label, for every day the employee is off. */
  const leaveByDay = useMemo(() => {
    const m = new Map<string, { kind: Exclude<DayKind, null>; label: string }>();
    for (const a of leaveApplications) {
      if (a.status === "REJECTED" || a.status === "CANCELLED") continue;
      const kind: Exclude<DayKind, null> = a.halfDay ? "halfday" : a.status === "APPROVED" ? "leave" : "pending";
      const start = new Date(a.startDate + "T00:00:00");
      const end = new Date(a.endDate + "T00:00:00");
      for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
        m.set(iso(new Date(d)), {
          kind,
          label: `${LEAVE_TYPE_LABELS[a.leaveType]}${a.halfDay ? " (half day)" : ""}${a.status === "PENDING" ? " · pending" : ""}`,
        });
      }
    }
    return m;
  }, [leaveApplications]);

  const kindFor = (d: Date): DayKind => {
    if (holidayByDay.has(iso(d))) return "holiday";
    return leaveByDay.get(iso(d))?.kind ?? null;
  };

  const firstOfMonth = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (number | null)[] = [
    ...Array(firstOfMonth.getDay()).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  /** The combined list beside the grid, in date order. Cheap (<=31 days). */
  const monthItems: { date: Date; name: string; kind: Exclude<DayKind, null> }[] = [];
  for (let day = 1; day <= daysInMonth; day++) {
    const d = new Date(year, month, day);
    const holiday = holidayByDay.get(iso(d));
    if (holiday) monthItems.push({ date: d, name: holiday, kind: "holiday" });
    const leave = leaveByDay.get(iso(d));
    if (leave) monthItems.push({ date: d, name: leave.label, kind: leave.kind });
  }

  return (
    <Card className="h-full">
      <CardContent className="flex h-full flex-col pt-6">
        <div className="mb-3 flex items-center justify-between gap-2">
          <button type="button" aria-label="Previous month" disabled={offset <= -11} onClick={() => setOffset(offset - 1)} className="flex h-9 w-9 items-center justify-center rounded-full border border-border disabled:opacity-30"><ChevronLeft className="h-4 w-4" /></button>
          <div className="text-label font-semibold text-foreground">{monthLabel}</div>
          <button type="button" aria-label="Next month" disabled={offset >= 12} onClick={() => setOffset(offset + 1)} className="flex h-9 w-9 items-center justify-center rounded-full border border-border disabled:opacity-30"><ChevronRight className="h-4 w-4" /></button>
        </div>
        {loading ? (
          <div className="py-4 text-center text-body text-muted-foreground">Loading...</div>
        ) : (
          <div className="flex flex-1 flex-col gap-4 @lg:flex-row">
            {/* month grid */}
            <div className="grid shrink-0 grid-cols-7 gap-1 self-stretch text-center @lg:self-start">
              {WEEKDAY_LABELS.map((w, i) => (
                <div key={i} className="text-overline text-muted-foreground py-1">{w}</div>
              ))}
              {cells.map((day, i) => {
                if (day === null) return <div key={`b${i}`} />;
                const d = new Date(year, month, day);
                const kind = kindFor(d);
                const isToday = isThisMonth && day === today.getDate();
                const title = holidayByDay.get(iso(d)) ?? leaveByDay.get(iso(d))?.label;
                return (
                  <div
                    key={day}
                    title={title}
                    className={`mx-auto flex h-7 w-7 items-center justify-center rounded-full text-caption ${
                      kind
                        ? KIND_CELL[kind]
                        : isToday
                          ? "border border-primary text-primary font-medium"
                          : "text-foreground"
                    }`}
                  >
                    {day}
                  </div>
                );
              })}
            </div>

            {/* this month's holidays + leave, one below the other */}
            <div className="min-w-0 flex-1 space-y-1.5 border-t border-border pt-3 md:border-t-0 md:border-l md:pl-4 md:pt-0">
              <div className="text-overline text-muted-foreground">{isThisMonth ? "This month" : monthLabel}</div>
              {monthItems.length === 0 ? (
                <div className="text-caption text-muted-foreground">No holidays or leave in this month.</div>
              ) : (
                monthItems.map((it, i) => (
                  <div
                    key={i}
                    className={`flex items-center justify-between gap-2 rounded-field px-2.5 py-1.5 text-caption ${
                      it.kind === "holiday"
                        ? "bg-amber-200 text-black"
                        : it.kind === "halfday"
                          ? "bg-orange-200 text-black"
                          : it.kind === "pending"
                            ? "bg-emerald-100 text-black"
                            : "bg-emerald-200 text-black"
                    }`}
                  >
                    <span className="min-w-0 flex-1 font-bold md:truncate">
                      <span className={`mr-1.5 inline-block size-1.5 rounded-full align-middle ${KIND_DOT[it.kind]}`} />
                      {it.name}
                    </span>
                    <span className="shrink-0 font-bold tabular-nums">
                      {dayMon(it.date)} · {dayName(it.date)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
