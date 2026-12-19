import { useCallback, useEffect, useState } from "react";
import { GridTable } from "../ui/grid-table";
import { UserPlus, MoreVertical, Users2, ChevronDown, ChevronRight } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../ui/dropdown-menu";
import { formatHM } from "../../utils/hoursFormat";
import { Card, CardContent } from "../ui/card";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "../ui/table";
import { biometricApi, type UnmappedPunchGroup } from "../../services/biometricApi";
import { getEmployeeFilterOptions } from "../../services/adminApi";
import { useLiveRefresh } from "../../hooks/useLiveRefresh";
import AddEmployeeDialog from "./AddEmployeeDialog";
import { ResizableDrawer } from "../ui/resizable-drawer";

type Person = UnmappedPunchGroup;
const dayLabel = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("en-IN", { weekday: "short", day: "2-digit", month: "short", year: "numeric" });

/** Past days this person punched, even though they have no profile yet. */
function HistoryDrawer({ person, onClose }: { person: Person | null; onClose: () => void }) {
  const [rows, setRows] = useState<{ day: string; first: string; last: string; n: number }[] | null>(null);
  useEffect(() => {
    if (!person) return;
    setRows(null);
    biometricApi.unmappedHistory(person.deviceSerial, person.deviceUserId).then((r) => setRows(r.success ? r.data ?? [] : [])).catch(() => setRows([]));
  }, [person]);
  return (
    <ResizableDrawer open={!!person} onClose={onClose} title={person?.deviceName || `Code ${person?.deviceUserId ?? ""}`} subtitle="Attendance, last 120 days">
      {rows === null ? <p className="text-body text-muted-foreground">Loading...</p> : rows.length === 0 ? <p className="text-body text-muted-foreground">No punches yet.</p> : (
        <div className="divide-y divide-border">
          {rows.map((r) => (
            <div key={r.day} className="flex items-center justify-between py-2.5 text-body">
              <span className="text-foreground">{dayLabel(r.day)}</span>
              <span className="tabular text-muted-foreground">{time(r.first)}{r.n > 1 ? ` - ${time(r.last)}` : ""}</span>
            </div>
          ))}
        </div>
      )}
    </ResizableDrawer>
  );
}

const time = (iso?: string | null) => (iso ? new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" }) : "-");

/**
 * People who punch on a device but have no profile yet. Every scan is kept; this shows who they are (employee number
 * and the name held on the device) with their punches for the day, until HR adds their details.
 */
function useUnassigned(date?: string, onChanged?: () => void) {
  const [rows, setRows] = useState<UnmappedPunchGroup[]>([]);
  const [target, setTarget] = useState<{ code: string; name: string } | null>(null);
  const [history, setHistory] = useState<Person | null>(null);
  const [opts, setOpts] = useState<{ departments: string[]; companies: { value: string; label: string }[] }>({ departments: [], companies: [] });
  const load = useCallback(() => {
    biometricApi.listUnmapped(date).then((r) => setRows(r.success ? r.data ?? [] : [])).catch(() => { /* keep what is shown */ });
  }, [date]);
  useEffect(() => { load(); }, [load]);
  useLiveRefresh(() => load());
  useEffect(() => {
    getEmployeeFilterOptions().then((r) => { if (r?.success) setOpts({ departments: r.data.departments, companies: r.data.companies }); }).catch(() => { /* free text still works */ });
  }, []);
  // Only people seen recently: a code with no scan in the last 90 days is old history (see Biometric devices).
  const recent = rows.filter((r) => Date.now() - new Date(r.lastAt).getTime() < 90 * 86_400_000);
  const dialog = (
    <>
    <HistoryDrawer person={history} onClose={() => setHistory(null)} />
    <AddEmployeeDialog open={target !== null} onClose={() => setTarget(null)} onCreated={() => { setTarget(null); load(); onChanged?.(); }} departments={opts.departments} companies={opts.companies} initial={target ? { name: target.name, biometricCode: target.code } : undefined} />
    </>
  );
  return { recent, setTarget, setHistory, dialog };
}

/** The same people as rows of the daily attendance table, each with a three-dot menu to add them as an employee. */
export function UnassignedAttendanceRows({ date, colSpan = 7, onChanged }: { date: string; colSpan?: number; onChanged?: () => void }) {
  const { recent, setTarget, setHistory, dialog } = useUnassigned(date, onChanged);
  const [open, setOpen] = useState(true);
  const onDay = recent.filter((g) => (g.countOnDay ?? 0) > 0);
  if (onDay.length === 0) return <>{dialog}</>;
  return (
    <>
      <TableRow className="bg-amber-500/5 hover:bg-amber-500/10 cursor-pointer select-none border-y-2 border-amber-500/20" onClick={() => setOpen(!open)}>
        <TableCell colSpan={colSpan} className="py-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-foreground font-semibold">
              {open ? <ChevronDown className="h-4 w-4 text-amber-600" /> : <ChevronRight className="h-4 w-4 text-amber-600" />}
              <Users2 className="h-4 w-4 text-amber-600" />
              <span>Not in Employee Master</span>
              <Badge variant="outline" className="ml-2 font-normal text-caption border-amber-300 text-amber-700">{onDay.length} on this date</Badge>
            </div>
            <div className="text-caption text-muted-foreground">Punches are saved. Use the menu to add their details.</div>
          </div>
        </TableCell>
      </TableRow>
      {open && onDay.map((g) => {
        const many = (g.countOnDay ?? 0) > 1;
        const hours = many && g.firstOnDay && g.lastOnDay ? (new Date(g.lastOnDay).getTime() - new Date(g.firstOnDay).getTime()) / 3_600_000 : null;
        return (
          <TableRow key={`${g.deviceSerial}|${g.deviceUserId}`} className="hover:bg-muted cursor-pointer" onClick={() => setHistory(g)}>
            <TableCell className="font-mono text-caption">{g.suggestedEmpno ?? g.deviceUserId}</TableCell>
            <TableCell className="text-foreground">{g.deviceName || <span className="text-muted-foreground">Code {g.deviceUserId}</span>}</TableCell>
            <TableCell className="text-muted-foreground">No profile yet</TableCell>
            <TableCell className="tabular">{time(g.firstOnDay)}</TableCell>
            <TableCell className="tabular">{many ? time(g.lastOnDay) : "-"}</TableCell>
            <TableCell className="tabular">{hours != null ? `${formatHM(hours)}h` : "-"}</TableCell>
            <TableCell>
              <div className="flex items-center justify-between gap-2">
                <Badge variant="warning">No profile</Badge>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                    <Button size="xs" variant="ghost" aria-label={`Actions for ${g.deviceName || g.deviceUserId}`}><MoreVertical className="h-4 w-4" /></Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
                    <DropdownMenuItem onSelect={() => setTarget({ code: g.deviceUserId, name: g.deviceName ?? "" })}><UserPlus className="mr-2 h-3.5 w-3.5" /> Add as employee</DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => { window.location.href = "/hrms/attendance/biometric"; }}>Link to an existing employee</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </TableCell>
          </TableRow>
        );
      })}
      {dialog}
    </>
  );
}

export default function UnassignedDevicePeople({ date, onChanged }: { date?: string; onChanged?: () => void }) {
  const { recent, setTarget, setHistory, dialog } = useUnassigned(date, onChanged);
  const [open, setOpen] = useState(true);
  if (recent.length === 0) return <>{dialog}</>;
  const today = recent.filter((r) => (r.countOnDay ?? 0) > 0).length;

  return (
    <>
      {dialog}
      <Card className="border-border shadow-none hover:shadow-none mb-4">
        <CardContent className="p-5">
          <button type="button" className="mb-1 flex w-full items-center gap-2 text-left" onClick={() => setOpen(!open)} aria-expanded={open}>
            {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
            <span className="text-section font-semibold text-foreground">Not yet in Employee Master</span>
            <Badge variant="warning">{recent.length} on the device{today ? `, ${today} punched on this date` : ""}</Badge>
          </button>
          {open && (<>
          <p className="mb-3 text-caption text-muted-foreground">Every scan is saved. Add their details and the earlier punches join their attendance at once.</p>
          <GridTable<typeof recent[number]> data={recent} getRowId={(g) => `${g.deviceSerial}|${g.deviceUserId}`} storageKey="unassigned-device-people" columns={[
            { id: "no", header: "Employee no.", accessorFn: (g) => g.suggestedEmpno ?? g.deviceUserId, cell: ({ getValue }) => <span className="font-mono text-caption">{getValue() as string}</span> },
            { id: "name", header: "Name on device", accessorFn: (g) => g.deviceName ?? "", cell: ({ row }) => <button type="button" className="text-left text-foreground hover:text-primary hover:underline" onClick={() => setHistory(row.original)}>{row.original.deviceName || <span className="text-muted-foreground">Code {row.original.deviceUserId}</span>}</button> },
            { id: "first", header: "First scan", enableSorting: false, cell: ({ row }) => <span className="tabular">{(row.original.countOnDay ?? 0) > 0 ? time(row.original.firstOnDay) : "-"}</span> },
            { id: "last", header: "Last scan", enableSorting: false, cell: ({ row }) => <span className="tabular">{(row.original.countOnDay ?? 0) > 1 ? time(row.original.lastOnDay) : "-"}</span> },
            { id: "scans", header: "Scans", accessorFn: (g) => g.count, cell: ({ row }) => <span className="tabular text-muted-foreground">{row.original.countOnDay ?? 0} / {row.original.count}</span> },
            { id: "act", header: "", enableSorting: false, enableHiding: false, cell: ({ row }) => { const g = row.original; return (
              <div className="flex justify-end gap-1.5">
                <Button write size="xs" onClick={() => setTarget({ code: g.deviceUserId, name: g.deviceName ?? "" })}><UserPlus className="w-3 h-3" /> Add details</Button>
                <a href="/hrms/attendance/biometric" className="inline-flex items-center text-caption text-primary underline underline-offset-2">Link to existing</a>
              </div>); } },
          ]} />
          </>)}
        </CardContent>
      </Card>
    </>
  );
}
