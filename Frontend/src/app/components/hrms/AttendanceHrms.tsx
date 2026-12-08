import Loader from "../ui/loader";
import { useLiveRefresh } from "../../hooks/useLiveRefresh";
import { RowActions } from "../ui/row-actions";
import { useIsMobile } from "../ui/use-mobile";
import { PencilLine } from "lucide-react";
import { formatHM } from "../../utils/hoursFormat";
import { useEffect, useState } from "react";
import PageContainer from "../shell/PageContainer";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Badge } from "../ui/badge";
import { Input } from "../ui/input";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "../ui/table";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../ui/dropdown-menu";
import { Button } from "../ui/button";
import { MoreVertical } from "lucide-react";
import { hrmsApi, AttendanceRecord, AttendanceSummary } from "../../services/hrmsApi";
import { getCurrentUser } from "../../utils/auth";
import { RegulariseDrawer } from "./RegulariseDrawer";

const PENALTY_VARIANTS: Record<string, "secondary" | "warning" | "critical"> = {
  NONE: "secondary",
  HALF_DAY: "warning",
  FULL_DAY: "critical",
};

function currentMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function fmtTime(iso: string | null): string {
  if (!iso) return "-";
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB");
}

function StatCard({ label, value, hint, tone }: { label: string; value: string | number; hint?: string; tone?: "good" | "crit" }) {
  const color = tone === "crit" ? "text-crit" : tone === "good" ? "text-good" : "text-foreground";
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-body font-medium text-muted-foreground">{label}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className={`text-display font-bold ${color}`}>{value}</div>
        {hint && <p className="text-caption text-muted-foreground mt-1">{hint}</p>}
      </CardContent>
    </Card>
  );
}

function SummaryRow({ summary }: { summary: AttendanceSummary | null }) {
  if (!summary) return null;
  const penalties = summary.halfDayPenalties + summary.fullDayPenalties;
  return (
    <div className="grid grid-cols-2 @3xl:grid-cols-4 gap-2 md:gap-4 mb-6">
      <StatCard label="Days Recorded" value={summary.totalDaysRecorded} hint="This month" />
      <StatCard
        label="Red Days"
        value={summary.redDays}
        hint="Missed or incomplete"
        tone={summary.redDays > 0 ? "crit" : "good"}
      />
      <StatCard
        label="Penalties (½ / Full)"
        value={`${summary.halfDayPenalties} / ${summary.fullDayPenalties}`}
        hint="Half day / full day"
        tone={penalties > 0 ? "crit" : "good"}
      />
      <StatCard label="Total Hours" value={summary.totalHoursWorked.toFixed(1)} hint="Logged this month" />
    </div>
  );
}

/** Phone: one small card per day. Status top left, date top right, in bottom left, out bottom right, menu at the end. */
function DayCards({ records, loading, onRegularise }: { records: AttendanceRecord[]; loading: boolean; onRegularise: (date: string) => void }) {
  if (loading) return <Loader />;
  if (records.length === 0) return <p className="py-8 text-center text-muted-foreground">No attendance records for this month.</p>;
  return (
    <ul className="space-y-2">
      {records.map((r) => {
        const status = !r.punchOut ? "In progress" : r.isLate ? "Late" : r.isShortHours ? "Short hours" : "On time";
        const tone = status === "Late" || status === "Short hours" ? "text-warn" : status === "On time" ? "text-good" : "text-muted-foreground";
        return (
          <li key={r.id} className="m-line flex min-h-24 items-center gap-1 py-4 pl-4 pr-1">
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between text-body">
                <span className={`font-semibold ${tone}`}>{status}{r.penalty !== "NONE" ? ` · ${r.penalty.replace("_", " ").toLowerCase()} cut` : ""}</span>
                <span className="font-medium text-foreground">{fmtDate(r.date)}</span>
              </div>
              <div className="mt-4 flex items-center justify-between text-body">
                <span><span className="text-muted-foreground">In </span><span className="font-semibold tabular"><Stamp time={fmtTime(r.punchIn)} via={r.inVia} /></span></span>
                <span><span className="text-muted-foreground">Out </span><span className="font-semibold tabular"><Stamp time={fmtTime(r.punchOut)} via={r.outVia} /></span></span>
              </div>
            </div>
            <RowActions moreActions={[{ kind: "custom", icon: PencilLine, label: "Regularise", onClick: () => onRegularise(r.date.slice(0, 10)) }]} />
          </li>
        );
      })}
    </ul>
  );
}

function RecordsTable({ records, loading, onRegularise }: { records: AttendanceRecord[]; loading: boolean; onRegularise: (date: string) => void }) {
  const phone = useIsMobile();
  if (phone) return <DayCards records={records} loading={loading} onRegularise={onRegularise} />;
  return (

    <div className="overflow-x-auto min-w-0">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Date</TableHead>
            <TableHead>Punch In</TableHead>
            <TableHead>Punch Out</TableHead>
            <TableHead>Hours</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Penalty</TableHead>
            <TableHead className="w-12"></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading && (
            <TableRow>
              <TableCell colSpan={7} className="text-center text-muted-foreground py-8">Loading...</TableCell>
            </TableRow>
          )}
          {!loading && records.length === 0 && (
            <TableRow>
              <TableCell colSpan={7} className="text-center text-muted-foreground py-8">No attendance records for this month.</TableCell>
            </TableRow>
          )}
          {!loading &&
            records.map((r) => {
              // Extract the YYYY-MM-DD local date string
              const localDateStr = r.date.slice(0, 10);
              return (
                <TableRow key={r.id} className="hover:bg-muted">
                  <TableCell className="text-foreground">{fmtDate(r.date)}</TableCell>
                  <TableCell className="text-muted-foreground"><Stamp time={fmtTime(r.punchIn)} via={r.inVia} />{r.shiftKind && <span className="block text-caption">{r.shiftKind} shift</span>}{r.punchIn2 && <span className="block text-caption">Night: {fmtTime(r.punchIn2)}</span>}</TableCell>
                  <TableCell className="text-muted-foreground"><Stamp time={fmtTime(r.punchOut)} via={r.outVia} />{r.punchOut2 && <span className="block text-caption">Night: {fmtTime(r.punchOut2)}</span>}</TableCell>
                  <TableCell className="text-muted-foreground">{formatHM(r.hoursWorked)}</TableCell>
                  <TableCell>
                    {r.punchOut ? (
                      <Badge variant={r.isRedDay ? "warning" : "success"}>
                        {r.isRedDay ? (r.isLate && r.isShortHours ? "Late + Short Hours" : r.isLate ? "Late" : "Short Hours") : "On Time"}
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-muted-foreground">In Progress</Badge>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge variant={PENALTY_VARIANTS[r.penalty]}>{r.penalty.replace("_", " ")}</Badge>
                  </TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground">
                          <MoreVertical className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => onRegularise(localDateStr)}>
                          Regularise...
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              );
            })}
        </TableBody>
      </Table>
    </div>
  );
}

/** A time; one from an approved correction is highlighted yellow and names who corrected it when hovered. */
function Stamp({ time, via }: { time: string; via?: string | null }) {
  if (via?.startsWith("Regularised")) return <span title={via} className="cursor-help rounded bg-yellow-200 px-1 text-foreground dark:bg-yellow-500/30">{time}</span>;
  return <>{time}{via && <span className="ml-1 text-caption opacity-70">{via}</span>}</>;
}

export default function AttendanceHrms() {
  const user = getCurrentUser();
  const empno = user?.employee_id ?? null;

  const [month, setMonth] = useState(currentMonth());
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [summary, setSummary] = useState<AttendanceSummary | null>(null);
  const [loading, setLoading] = useState(true);

  const [regOpen, setRegOpen] = useState(false);
  const [regDate, setRegDate] = useState<string | null>(null);

  async function load(silent = false) {
    if (!silent) setLoading(true);
    try {
      const [recordsRes, summaryRes] = await Promise.all([
        hrmsApi.listMyAttendance(month),
        hrmsApi.getMyAttendanceSummary(month),
      ]);
      const recs = recordsRes.data ?? [];
      setRecords(recs);
      setSummary(summaryRes.data ?? null);
    } catch {
      // A quiet refresh that fails leaves what is on screen.
      if (!silent) {
        setRecords([]);
        setSummary(null);
      }
    } finally {
      setLoading(false);
    }
  }

  useLiveRefresh(() => void load(true), !!empno && month === new Date().toLocaleDateString("en-CA").slice(0, 7));

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month]);

  if (!empno) {
    return (
      <PageContainer title="Attendance">
        <Card className="border-border max-w-2xl">
          <CardContent className="pt-6 text-body text-muted-foreground text-center py-8">
            No employee record is linked to this account.
          </CardContent>
        </Card>
      </PageContainer>
    );
  }

  return (
    <PageContainer title="Attendance">
      <div className="space-y-6">
        <SummaryRow summary={summary} />
        <Card className="border-border">
          <CardContent className="pt-6">
            <div className="flex items-center justify-between mb-4">
              <div className="text-overline text-muted-foreground">My Records</div>
              <Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="w-40 max-md:w-48 h-8 text-body" />
            </div>
            <RecordsTable
              records={records}
              loading={loading}
              onRegularise={(date) => {
                setRegDate(date);
                setRegOpen(true);
              }}
            />
          </CardContent>
        </Card>
      </div>

      <RegulariseDrawer
        open={regOpen}
        onClose={() => setRegOpen(false)}
        initialDate={regDate}
        onSubmitted={() => {
          setRegOpen(false);
          load(true);
        }}
      />
    </PageContainer>
  );
}
