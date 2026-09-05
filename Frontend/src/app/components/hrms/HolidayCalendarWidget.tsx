import { useEffect, useMemo, useState } from "react";
import { Card, CardContent } from "../ui/card";
import { hrmsApi, Holiday } from "../../services/hrmsApi";

const WEEKDAY_LABELS = ["S", "M", "T", "W", "T", "F", "S"];

/**
 * F3.6 - the small holiday calendar inside the employee's leave container.
 * Read-only: marks this month's holidays and names the next upcoming one.
 * Source is the F10 holiday calendar HR maintains in Policy Configuration -
 * one edit there updates this for every employee.
 *
 * Hand-rolled month grid rather than `ui/calendar.tsx` - that component
 * depends on `react-day-picker`, which isn't an installed package (dead
 * code today, nothing else in the app imports it); adding a new
 * dependency for one small read-only grid isn't worth it.
 */
export default function HolidayCalendarWidget() {
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const now = new Date();
    Promise.all([hrmsApi.listHolidays(now.getFullYear()), hrmsApi.listHolidays(now.getFullYear() + 1)])
      .then(([thisYear, nextYear]) => {
        setHolidays([...(thisYear.data ?? []), ...(nextYear.data ?? [])]);
      })
      .catch((e) => console.error("Failed to load holidays", e))
      .finally(() => setLoading(false));
  }, []);

  const holidayByDay = useMemo(() => {
    const map = new Map<string, string>();
    for (const h of holidays) map.set(new Date(h.date).toDateString(), h.name);
    return map;
  }, [holidays]);

  const nextHoliday = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return holidays
      .filter((h) => new Date(h.date) >= today)
      .sort((a, b) => a.date.localeCompare(b.date))[0];
  }, [holidays]);

  const today = new Date();
  const monthLabel = today.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  const firstOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  const daysInMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
  const leadingBlanks = firstOfMonth.getDay();
  const cells: (number | null)[] = [
    ...Array(leadingBlanks).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  return (
    <Card className="border-border">
      <CardContent className="pt-6">
        <div className="text-overline text-muted-foreground mb-3">Holiday Calendar - {monthLabel}</div>
        {loading ? (
          <div className="text-body text-muted-foreground py-4 text-center">Loading...</div>
        ) : (
          <>
            <div className="grid grid-cols-7 gap-1 text-center max-w-xs">
              {WEEKDAY_LABELS.map((w, i) => (
                <div key={i} className="text-overline text-muted-foreground py-1">{w}</div>
              ))}
              {cells.map((day, i) => {
                if (day === null) return <div key={`b${i}`} />;
                const cellDate = new Date(today.getFullYear(), today.getMonth(), day);
                const holidayName = holidayByDay.get(cellDate.toDateString());
                const isToday = day === today.getDate();
                return (
                  <div
                    key={day}
                    title={holidayName}
                    className={`text-caption h-7 w-7 mx-auto flex items-center justify-center rounded-full ${
                      holidayName
                        ? "bg-crit-soft text-crit font-bold"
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
            <div className="flex items-center justify-between border-t border-border mt-3 pt-3">
              <span className="text-caption text-muted-foreground">Next holiday</span>
              {nextHoliday ? (
                <span className="text-caption font-medium text-foreground">
                  {new Date(nextHoliday.date).toLocaleDateString("en-GB", { day: "2-digit", month: "short" })} - {nextHoliday.name}
                </span>
              ) : (
                <span className="text-caption text-muted-foreground">None scheduled</span>
              )}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
