import { useCallback, useEffect, useState } from "react";
import { UserPlus } from "lucide-react";
import { Card, CardContent } from "../ui/card";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "../ui/table";
import { biometricApi, type UnmappedPunchGroup } from "../../services/biometricApi";
import { getEmployeeFilterOptions } from "../../services/adminApi";
import { useLiveRefresh } from "../../hooks/useLiveRefresh";
import AddEmployeeDialog from "./AddEmployeeDialog";

const time = (iso?: string | null) => (iso ? new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" }) : "-");

/**
 * People who punch on a device but have no profile yet. Every scan is kept; this shows who they are (employee number
 * and the name held on the device) with their punches for the day, until HR adds their details.
 */
export default function UnassignedDevicePeople({ date }: { date?: string }) {
  const [rows, setRows] = useState<UnmappedPunchGroup[]>([]);
  const [target, setTarget] = useState<{ code: string; name: string } | null>(null);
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
  if (recent.length === 0) return null;
  const today = recent.filter((r) => (r.countOnDay ?? 0) > 0).length;

  return (
    <>
      <AddEmployeeDialog open={target !== null} onClose={() => setTarget(null)} onCreated={() => { setTarget(null); load(); }} departments={opts.departments} companies={opts.companies} initial={target ? { name: target.name, biometricCode: target.code } : undefined} />
      <Card className="border-border shadow-none hover:shadow-none mb-4">
        <CardContent className="p-5">
          <div className="mb-1 flex items-center gap-2">
            <span className="text-section font-semibold text-foreground">Not yet in Employee Master</span>
            <Badge variant="warning">{recent.length} on the device{today ? `, ${today} punched on this date` : ""}</Badge>
          </div>
          <p className="mb-3 text-caption text-muted-foreground">Every scan is saved. Add their details and the earlier punches join their attendance at once.</p>
          <div className="overflow-x-auto min-w-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Employee no.</TableHead>
                  <TableHead>Name on device</TableHead>
                  <TableHead>First scan</TableHead>
                  <TableHead>Last scan</TableHead>
                  <TableHead>Scans</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {recent.map((g) => (
                  <TableRow key={`${g.deviceSerial}|${g.deviceUserId}`} className="hover:bg-muted">
                    <TableCell className="font-mono text-caption">{g.suggestedEmpno ?? g.deviceUserId}</TableCell>
                    <TableCell className="text-foreground">{g.deviceName || <span className="text-muted-foreground">Code {g.deviceUserId}</span>}</TableCell>
                    <TableCell className="tabular">{(g.countOnDay ?? 0) > 0 ? time(g.firstOnDay) : "-"}</TableCell>
                    <TableCell className="tabular">{(g.countOnDay ?? 0) > 1 ? time(g.lastOnDay) : "-"}</TableCell>
                    <TableCell className="tabular text-muted-foreground">{g.countOnDay ?? 0} / {g.count}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1.5">
                        <Button write size="xs" onClick={() => setTarget({ code: g.deviceUserId, name: g.deviceName ?? "" })}><UserPlus className="w-3 h-3" /> Add details</Button>
                        <a href="/hrms/attendance/biometric" className="inline-flex items-center text-caption text-primary underline underline-offset-2">Link to existing</a>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </>
  );
}
