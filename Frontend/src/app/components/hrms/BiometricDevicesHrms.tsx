import { useCallback, useEffect, useMemo, useState } from "react";
import { useLiveRefresh } from "../../hooks/useLiveRefresh";
import { Pencil, UserPlus, MoreHorizontal, Clock, Plus, RotateCw, Link2, Trash2, Users, AlertTriangle, UserX, Wifi, PlugZap } from "lucide-react";
import PageContainer from "../shell/PageContainer";
import { Card, CardContent } from "../ui/card";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Combobox } from "../ui/combobox";
import { Select, SelectTrigger, SelectContent, SelectItem, SelectValue } from "../ui/select";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../ui/tabs";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "../ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "../ui/dialog";
import { notify } from "../ui/notify";
import AddEmployeeDialog from "./AddEmployeeDialog";
import { getEmployeeFilterOptions } from "../../services/adminApi";
import {
  biometricApi,
  BiometricDevice,
  BiometricDeviceUser,
  BiometricEnrollment,
  TerminalCommand,
  DeviceConnectionMode,
  DeviceUserStatus,
  UnenrolledEmployee,
  UnmappedPunchGroup,
} from "../../services/biometricApi";

function fmtWhen(iso: string | null): string {
  if (!iso) return "never";
  const d = new Date(iso);
  const mins = Math.round((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  if (mins < 60 * 24) return `${Math.round(mins / 60)} h ago`;
  return d.toLocaleDateString("en-GB");
}

const USER_STATUS_META: Record<DeviceUserStatus, { label: string; variant: "success" | "warning" | "destructive" | "secondary" }> = {
  matched: { label: "Matched", variant: "success" },
  "matched-inactive": { label: "Employee exited", variant: "warning" },
  "device-admin": { label: "Device admin", variant: "secondary" },
  unmatched: { label: "No employee", variant: "destructive" },
};

export default function BiometricDevicesHrms() {
  const [devices, setDevices] = useState<BiometricDevice[] | null>(null);
  const [users, setUsers] = useState<BiometricDeviceUser[] | null>(null);
  const [enrollments, setEnrollments] = useState<BiometricEnrollment[] | null>(null);
  const [unmapped, setUnmapped] = useState<UnmappedPunchGroup[] | null>(null);
  const [unenrolled, setUnenrolled] = useState<UnenrolledEmployee[] | null>(null);
  // Someone punched on the device who is not in Employee Master yet: add them straight from here.
  const [addTarget, setAddTarget] = useState<{ code: string; name: string } | null>(null);
  const [addOptions, setAddOptions] = useState<{ departments: string[]; companies: { value: string; label: string }[] }>({ departments: [], companies: [] });
  useEffect(() => {
    getEmployeeFilterOptions()
      .then((r) => { if (r?.success) setAddOptions({ departments: r.data.departments, companies: r.data.companies }); })
      .catch(() => { /* the form still works with free text */ });
  }, []);

  const [addDevice, setAddDevice] = useState(false);
  const [editDevice, setEditDevice] = useState<BiometricDevice | null>(null);
  const [mapTarget, setMapTarget] = useState<{ code: string; deviceSerial: string; deviceName?: string | null } | null>(null);
  const [commands, setCommands] = useState<TerminalCommand[]>([]);
  const [moreTarget, setMoreTarget] = useState<{ code: string; name: string; linked: boolean; blocked: boolean } | null>(null);
  const [nameTarget, setNameTarget] = useState<{ mode: "RENAME" | "ADD"; code: string; name: string } | null>(null);
  const [reconciling, setReconciling] = useState(false);
  const [progress, setProgress] = useState("");
  const [busyDevice, setBusyDevice] = useState<string | null>(null);
  const [testingDevice, setTestingDevice] = useState<string | null>(null);

  const load = useCallback(() => {
    biometricApi.listDevices().then((r) => setDevices(r.success ? r.data ?? [] : [])).catch(() => setDevices([]));
    biometricApi.listDeviceUsers().then((r) => setUsers(r.success ? r.data ?? [] : [])).catch(() => setUsers([]));
    biometricApi.listCommands().then((r) => setCommands(r.success ? r.data ?? [] : [])).catch(() => undefined);
    biometricApi.listEnrollments().then((r) => setEnrollments(r.success ? r.data ?? [] : [])).catch(() => setEnrollments([]));
    biometricApi.listUnmapped().then((r) => setUnmapped(r.success ? r.data ?? [] : [])).catch(() => setUnmapped([]));
    biometricApi.listUnenrolledEmployees().then((r) => setUnenrolled(r.success ? r.data ?? [] : [])).catch(() => setUnenrolled([]));
  }, []);

  useEffect(() => { load(); }, [load]);
  useLiveRefresh(() => load());

  // Employee options for the remap / enroll pickers: the unenrolled list plus
  // any employee already linked to a device user. Free text is allowed so HR
  // can type an EMPNO that is in neither list.
  const employeeOptions = useMemo(() => {
    const map = new Map<string, string>();
    (unenrolled ?? []).forEach((e) => map.set(e.EMPNO, `${e.EMPNO} - ${e.name}${e.department ? ` (${e.department})` : ""}`));
    (users ?? []).forEach((u) => { if (u.mappedEmpno && !map.has(u.mappedEmpno)) map.set(u.mappedEmpno, `${u.mappedEmpno}${u.employeeName ? ` - ${u.employeeName}` : ""}`); });
    return [...map.entries()].map(([value, label]) => ({ value, label }));
  }, [unenrolled, users]);

  const runReconcile = async () => {
    setReconciling(true);
    try {
      // The last 90 days, a week at a time, oldest first, so no request runs for minutes.
      let resolved = 0, days = 0;
      const day = (back: number) => new Date(Date.now() - back * 86_400_000).toLocaleDateString("en-CA");
      for (let back = 90; back > 0; back -= 7) {
        const r = await biometricApi.reconcile({ from: day(back), to: day(Math.max(0, back - 6)) });
        if (!r.success) { notify.error(r.message || "Reconcile didn't go through."); return; }
        resolved += r.data?.reResolved ?? 0; days += r.data?.foldedDays ?? 0;
        setProgress(`${Math.min(100, Math.round(((97 - back) / 90) * 100))}%`);
      }
      notify.success(`Reconcile of the last 90 days done: ${resolved} punches resolved, ${days} days re-folded.`);
      load();
    } catch { notify.error("Could not reach the server."); } finally { setReconciling(false); setProgress(""); }
  };

  const repull = async (d: BiometricDevice) => {
    setBusyDevice(d.id);
    try {
      const r = await biometricApi.repullRoster(d.id);
      if (r.success) notify.success(r.message || "Roster re-pull queued.");
      else notify.error(r.message || "We couldn't queue the re-pull just now. Please try again.");
    } catch { notify.error("Could not reach the server."); } finally { setBusyDevice(null); }
  };

  const testPoll = async (d: BiometricDevice) => {
    setTestingDevice(d.id);
    try {
      const r = await biometricApi.testPollDevice(d.id);
      if (r.success) notify.success(`Connected. ${r.ingested ?? 0} new punch(es) pulled from ${d.name}.`);
      else notify.error(r.error || r.message || "We couldn't connect to the device just now. Please try again.");
      load();
    } catch { notify.error("Could not reach the server."); } finally { setTestingDevice(null); }
  };

  const toggleActive = async (d: BiometricDevice) => {
    setBusyDevice(d.id);
    try {
      const r = await biometricApi.updateDevice(d.id, { isActive: !d.isActive });
      if (r.success) { notify.success(`${d.name} ${d.isActive ? "deactivated" : "activated"}.`); load(); }
      else notify.error(r.message || "We couldn't update the device just now. Please try again.");
    } catch { notify.error("Could not reach the server."); } finally { setBusyDevice(null); }
  };

  const removeEnrollment = async (e: BiometricEnrollment) => {
    try {
      const r = await biometricApi.deleteEnrollment(e.id);
      if (r.success) { notify.success("Override removed."); load(); }
      else notify.error(r.message || "We couldn't remove the override just now. Please try again.");
    } catch { notify.error("Could not reach the server."); }
  };

  const unmappedTotal = (unmapped ?? []).reduce((s, g) => s + g.count, 0);

  return (
    <PageContainer title="Biometric Devices">
      <AddEmployeeDialog
        open={addTarget !== null}
        onClose={() => setAddTarget(null)}
        onCreated={load}
        departments={addOptions.departments}
        companies={addOptions.companies}
        initial={addTarget ? { name: addTarget.name, biometricCode: addTarget.code } : undefined}
      />
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div className="flex items-center gap-2">
          <Button write size="sm" onClick={runReconcile} disabled={reconciling}>
            <RotateCw className="w-3.5 h-3.5" /> {reconciling ? `Reconciling ${progress}` : "Reconcile now"}
          </Button>
        </div>
      </div>

      <Tabs defaultValue="devices" className="w-full">
        <TabsList>
          <TabsTrigger value="devices">Devices {devices ? `(${devices.length})` : ""}</TabsTrigger>
          <TabsTrigger value="users">Device users {users ? `(${users.length})` : ""}</TabsTrigger>
          <TabsTrigger value="unmapped">Unmapped punches {unmappedTotal ? `(${unmappedTotal})` : ""}</TabsTrigger>
          <TabsTrigger value="unenrolled">Unenrolled staff {unenrolled ? `(${unenrolled.length})` : ""}</TabsTrigger>
        </TabsList>

        {/* ── Devices ─────────────────────────────────────────────── */}
        <TabsContent value="devices" className="mt-4">
          <Card className="border-border">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between mb-4">
                <div className="text-overline text-muted-foreground">Registered devices</div>
                <Button write size="sm" variant="outline" onClick={() => setAddDevice(true)}><Plus className="w-3.5 h-3.5" /> Add device</Button>
              </div>
              <div className="overflow-x-auto min-w-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Serial</TableHead>
                      <TableHead>Connection</TableHead>
                      <TableHead>Location</TableHead>
                      <TableHead>Last seen</TableHead>
                      <TableHead>Clock skew</TableHead>
                      <TableHead>State</TableHead>
                      <TableHead></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {devices === null && (
                      <TableRow><TableCell colSpan={8} className="text-center text-muted-foreground py-8">Loading...</TableCell></TableRow>
                    )}
                    {devices?.length === 0 && (
                      <TableRow><TableCell colSpan={8} className="text-center text-muted-foreground py-8">No devices registered. Add the office eSSL device by its serial number.</TableCell></TableRow>
                    )}
                    {devices?.map((d) => {
                      const skew = d.clockSkewSeconds;
                      const skewBad = skew != null && Math.abs(skew) > 300;
                      const isPull = d.connectionMode === "PULL_TCP";
                      return (
                        <TableRow key={d.id} className="hover:bg-muted">
                          <TableCell className="font-medium text-foreground">{d.name}</TableCell>
                          <TableCell className="font-mono text-caption text-muted-foreground">{d.serialNumber}</TableCell>
                          <TableCell>
                            {isPull ? (
                              <div className="flex flex-col gap-0.5">
                                <Badge variant="secondary" className="w-fit"><Wifi className="w-3 h-3" /> LAN pull</Badge>
                                <span className="font-mono text-caption text-muted-foreground">{d.ipAddress}:{d.port}</span>
                                {d.lastPollError && (
                                  <span className="text-caption text-destructive max-w-[220px] truncate" title={d.lastPollError}>
                                    {d.lastPollError}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <Badge variant="secondary">ADMS push</Badge>
                            )}
                          </TableCell>
                          <TableCell className="text-muted-foreground">{d.location || "-"}</TableCell>
                          <TableCell className="text-muted-foreground">{fmtWhen(d.lastSeenAt)}</TableCell>
                          <TableCell className={skewBad ? "text-destructive" : "text-muted-foreground"}>
                            {skew == null ? "-" : `${skew > 0 ? "+" : ""}${skew}s`}
                          </TableCell>
                          <TableCell>
                            <Badge variant={d.isActive ? "success" : "secondary"}>{d.isActive ? "Active" : "Inactive"}</Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1">
                              {isPull && (
                                <Button write size="xs" variant="ghost" disabled={testingDevice === d.id} onClick={() => testPoll(d)}>
                                  <PlugZap className="w-3 h-3" /> {testingDevice === d.id ? "Connecting." : "Test connection"}
                                </Button>
                              )}
                              <Button write size="xs" variant="ghost" onClick={() => setEditDevice(d)}>Edit</Button>
                              {!isPull && (
                                <Button write size="xs" variant="ghost" disabled={busyDevice === d.id} onClick={() => repull(d)}>
                                  <RotateCw className="w-3 h-3" /> Re-pull roster
                                </Button>
                              )}
                              <Button write size="xs" variant="ghost" disabled={busyDevice === d.id} onClick={() => toggleActive(d)}>
                                {d.isActive ? "Deactivate" : "Activate"}
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>

          {enrollments && enrollments.filter((e) => e.isActive).length > 0 && (
            <Card className="border-border mt-4">
              <CardContent className="pt-6">
                <div className="text-overline text-muted-foreground mb-3 flex items-center gap-1.5"><Link2 className="w-3.5 h-3.5" /> Manual enroll-number overrides</div>
                <div className="overflow-x-auto min-w-0">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Device code</TableHead>
                        <TableHead>Device</TableHead>
                        <TableHead>Employee</TableHead>
                        <TableHead></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {enrollments.filter((e) => e.isActive).map((e) => (
                        <TableRow key={e.id} className="hover:bg-muted">
                          <TableCell className="font-mono text-caption">{e.deviceUserId}</TableCell>
                          <TableCell className="text-muted-foreground">{e.deviceSerial || "all devices"}</TableCell>
                          <TableCell className="text-foreground">
                            {e.employee ? `${e.employee.EMPNO} - ${e.employee.name}` : e.employeeId}
                          </TableCell>
                          <TableCell className="text-right">
                            <Button write size="xs" variant="ghost" onClick={() => removeEnrollment(e)}>
                              <Trash2 className="w-3 h-3 text-destructive" /> Remove
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* ── Device users ───────────────────────────────────────── */}
        <TabsContent value="users" className="mt-4">
          <Card className="border-border">
            <CardContent className="pt-6">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="text-overline text-muted-foreground flex items-center gap-1.5"><Users className="w-3.5 h-3.5" /> Users enrolled on a device</div>
                {devices?.[0] && (
                  <div className="flex items-center gap-1.5">
                    <Button write size="xs" variant="outline" onClick={async () => {
                      const r = await biometricApi.createCommand({ serial: devices[0].serialNumber, kind: "SET_CLOCK" }).catch(() => null);
                      if (r?.success) { notify.success("Sent. The terminal sets its clock within a minute."); load(); } else notify.error(r?.message || "Could not send.");
                    }}><Clock className="w-3 h-3" /> Set terminal clock</Button>
                    <Button write size="xs" onClick={() => setNameTarget({ mode: "ADD", code: "", name: "" })}><UserPlus className="w-3 h-3" /> Add person</Button>
                  </div>
                )}
              </div>
              <div className="overflow-x-auto min-w-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Device code</TableHead>
                      <TableHead>Name on device</TableHead>
                      <TableHead className="hidden sm:table-cell">Resolves to</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="hidden sm:table-cell">Last seen</TableHead>
                      <TableHead></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {users === null && (
                      <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground py-8">Loading...</TableCell></TableRow>
                    )}
                    {users?.length === 0 && (
                      <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground py-8">No device roster captured yet. Use "Re-pull roster" on the device.</TableCell></TableRow>
                    )}
                    {users?.map((u) => {
                      const meta = USER_STATUS_META[u.status];
                      return (
                        <TableRow key={`${u.deviceSerial}|${u.deviceUserId}`} className="hover:bg-muted">
                          <TableCell className="font-mono text-caption">{u.deviceUserId}</TableCell>
                          <TableCell className="text-muted-foreground">
                            {u.deviceName || "-"}
                            {u.nameMismatch && (
                              <span title="The device name differs from the employee record" className="ml-1.5 text-warn">
                                <AlertTriangle className="w-3 h-3 inline" />
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="text-foreground hidden sm:table-cell">
                            {u.mappedEmpno ? `${u.mappedEmpno}${u.employeeName ? ` - ${u.employeeName}` : ""}` : "-"}
                          </TableCell>
                          <TableCell><Badge variant={meta.variant}>{meta.label}</Badge></TableCell>
                          <TableCell className="text-muted-foreground hidden sm:table-cell">{fmtWhen(u.lastSeenAt)}</TableCell>
                          <TableCell className="text-right whitespace-nowrap">
                            <Button write size="xs" variant="outline" className="mr-1" onClick={() => setNameTarget({ mode: "RENAME", code: u.deviceUserId, name: u.deviceName ?? "" })}>
                              <Pencil className="w-3 h-3" /> Edit name
                            </Button>
                            <Button write size="xs" variant="outline" className="mr-1" onClick={() => setMoreTarget({ code: u.deviceUserId, name: u.deviceName ?? "", linked: !!u.mappedEmpno, blocked: u.status === "matched-inactive" })}>
                              <MoreHorizontal className="w-3 h-3" /> More
                            </Button>
                            {(u.status === "unmatched" || u.status === "matched-inactive") && (
                              <Button write size="xs" variant="outline" onClick={() => setMapTarget({ code: u.deviceUserId, deviceSerial: u.deviceSerial, deviceName: u.deviceName })}>
                                <Link2 className="w-3 h-3" /> Map to employee
                              </Button>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
              {commands.length > 0 && (
                <div className="mt-5">
                  <div className="text-overline text-muted-foreground mb-2">Changes sent to the terminal</div>
                  <ul className="divide-y divide-border">
                    {commands.slice(0, 10).map((c) => (
                      <li key={c.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 text-body">
                        <span className="min-w-0 break-words"><span className="font-mono text-caption">{c.code}</span> {c.name} <span className="text-muted-foreground">({KIND_LABEL[c.kind] ?? c.kind}{c.status === "PENDING" && (c.attempts ?? 0) > 0 ? `, try ${(c.attempts ?? 0) + 1} of 3` : ""})</span></span>
                        <span className="flex items-center gap-2">
                          {c.status === "PENDING" && c.error && <span className="text-caption text-warn break-words">{c.error}. Trying again.</span>}
                          {c.status === "FAILED" && <Button write size="xs" variant="outline" onClick={async () => { const r = await biometricApi.retryCommand(c.id).catch(() => null); if (r?.success) { notify.success("Sent again."); load(); } else notify.error(r?.message || "Could not send again."); }}>Try again</Button>}
                          {c.status === "FAILED" && c.error && <span className="text-caption text-destructive break-words">{c.error}</span>}
                          <Badge variant={c.status === "DONE" ? "success" : c.status === "FAILED" ? "destructive" : "warning"}>{c.status === "DONE" ? "Done" : c.status === "FAILED" ? "Failed" : "Waiting"}</Badge>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── Unmapped punches ───────────────────────────────────── */}
        <TabsContent value="unmapped" className="mt-4">
          <Card className="border-border">
            <CardContent className="pt-6">
              <div className="text-overline text-muted-foreground mb-3">Punches with no employee</div>
              <div className="overflow-x-auto min-w-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Device code</TableHead>
                      <TableHead>Device</TableHead>
                      <TableHead>Punches</TableHead>
                      <TableHead>First</TableHead>
                      <TableHead>Last</TableHead>
                      <TableHead></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {unmapped === null && (
                      <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground py-8">Loading...</TableCell></TableRow>
                    )}
                    {unmapped?.length === 0 && (
                      <TableRow><TableCell colSpan={6} className="text-center text-good py-8">Nothing yet unmapped. Every recorded punch resolved to an employee.</TableCell></TableRow>
                    )}
                    {unmapped?.map((g) => (
                      <TableRow key={`${g.deviceSerial}|${g.deviceUserId}`} className="hover:bg-muted">
                        <TableCell className="font-mono text-caption">{g.deviceUserId}</TableCell>
                        <TableCell className="text-muted-foreground">{g.deviceSerial || "-"}</TableCell>
                        <TableCell className="tabular text-foreground">{g.count}</TableCell>
                        <TableCell className="text-muted-foreground">{new Date(g.firstAt).toLocaleString("en-GB")}</TableCell>
                        <TableCell className="text-muted-foreground">{new Date(g.lastAt).toLocaleString("en-GB")}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1.5">
                            <Button write size="xs" variant="outline" onClick={() => setMapTarget({ code: g.deviceUserId, deviceSerial: g.deviceSerial })}>
                              <Link2 className="w-3 h-3" /> Map to employee
                            </Button>
                            <Button write
                              size="xs"
                              onClick={() => setAddTarget({ code: g.deviceUserId, name: users?.find((u) => u.deviceUserId === g.deviceUserId)?.deviceName ?? "" })}
                            >
                              <Plus className="w-3 h-3" /> Add as employee
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── Unenrolled staff ───────────────────────────────────── */}
        <TabsContent value="unenrolled" className="mt-4">
          <Card className="border-border">
            <CardContent className="pt-6">
              <div className="text-overline text-muted-foreground mb-3 flex items-center gap-1.5"><UserX className="w-3.5 h-3.5" /> Active staff not on any device</div>
              <div className="overflow-x-auto min-w-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>EMPNO</TableHead>
                      <TableHead>Name</TableHead>
                      <TableHead>Department</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {unenrolled === null && (
                      <TableRow><TableCell colSpan={3} className="text-center text-muted-foreground py-8">Loading...</TableCell></TableRow>
                    )}
                    {unenrolled?.length === 0 && (
                      <TableRow><TableCell colSpan={3} className="text-center text-good py-8">Everyone active is enrolled on a device.</TableCell></TableRow>
                    )}
                    {unenrolled?.map((e) => (
                      <TableRow key={e.EMPNO} className="hover:bg-muted">
                        <TableCell className="font-mono text-caption">{e.EMPNO}</TableCell>
                        <TableCell className="text-foreground">{e.name}</TableCell>
                        <TableCell className="text-muted-foreground">{e.department || "-"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
      {moreTarget && devices?.[0] && (
        <TerminalMoreDialog target={moreTarget} serial={devices[0].serialNumber} onClose={() => setMoreTarget(null)} onSent={() => { setMoreTarget(null); load(); }} />
      )}
      {nameTarget && devices?.[0] && (
        <TerminalNameDialog target={nameTarget} serial={devices[0].serialNumber} known={new Set((users ?? []).map((u) => u.deviceUserId))} onClose={() => setNameTarget(null)} onSent={() => { setNameTarget(null); load(); }} />
      )}

      {addDevice && <AddDeviceDialog onClose={() => setAddDevice(false)} onSaved={() => { setAddDevice(false); load(); }} />}
      {editDevice && (
        <AddDeviceDialog
          device={editDevice}
          onClose={() => setEditDevice(null)}
          onSaved={() => { setEditDevice(null); load(); }}
        />
      )}
      {mapTarget && (
        <MapCodeDialog
          target={mapTarget}
          employeeOptions={employeeOptions}
          onClose={() => setMapTarget(null)}
          onSaved={() => { setMapTarget(null); load(); }}
        />
      )}
    </PageContainer>
  );
}

function AddDeviceDialog({ device, onClose, onSaved }: { device?: BiometricDevice; onClose: () => void; onSaved: () => void }) {
  const isEdit = !!device;
  const [serialNumber, setSerial] = useState(device?.serialNumber ?? "");
  const [name, setName] = useState(device?.name ?? "");
  const [location, setLocation] = useState(device?.location ?? "");
  const [connectionMode, setConnectionMode] = useState<DeviceConnectionMode>(device?.connectionMode ?? "PUSH");
  const [ipAddress, setIpAddress] = useState(device?.ipAddress ?? "");
  const [port, setPort] = useState(String(device?.port ?? 4370));
  const [pollIntervalSec, setPollIntervalSec] = useState(String(device?.pollIntervalSec ?? 60));
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (!serialNumber.trim() || !name.trim()) { notify.error("Please add serial number and name."); return; }
    if (connectionMode === "PULL_TCP" && !ipAddress.trim()) { notify.error("IP address is required for a LAN-pull device."); return; }
    setBusy(true);
    try {
      const body = {
        serialNumber: serialNumber.trim(),
        name: name.trim(),
        location: location.trim() || null,
        connectionMode,
        ipAddress: connectionMode === "PULL_TCP" ? ipAddress.trim() : null,
        port: Number(port) || 4370,
        pollIntervalSec: Number(pollIntervalSec) || 60,
      };
      const r = isEdit
        ? await biometricApi.updateDevice(device!.id, body)
        : await biometricApi.saveDevice(body);
      if (r.success) { notify.success("Device saved."); onSaved(); }
      else notify.error(r.message || "We couldn't save the device just now. Please try again.");
    } catch { notify.error("Could not reach the server."); } finally { setBusy(false); }
  };

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md" centered>
        <DialogHeader><DialogTitle>{isEdit ? `Edit ${device!.name}` : "Add a biometric device"}</DialogTitle></DialogHeader>
        <div className="space-y-3 mt-2">
          <div className="space-y-1">
            <Label className="text-caption">Serial number</Label>
            <Input value={serialNumber} onChange={(e) => setSerial(e.target.value)} placeholder="e.g. NYU7260400654 (any stable, unique id is fine)" autoFocus disabled={isEdit} />
          </div>
          <div className="space-y-1">
            <Label className="text-caption">Name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Factory floor MB160" />
          </div>
          <div className="space-y-1">
            <Label className="text-caption">Location (optional)</Label>
            <Input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="e.g. Shop floor" />
          </div>
          <div className="space-y-1">
            <Label className="text-caption">Connection</Label>
            <Select value={connectionMode} onValueChange={(v) => setConnectionMode(v as DeviceConnectionMode)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="PUSH">Device pushes to us (ADMS, needs a reachable server)</SelectItem>
                <SelectItem value="PULL_TCP">We connect to it on the LAN (eTimeTrackLite / older devices)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {connectionMode === "PULL_TCP" && (
            <div className="grid grid-cols-2 gap-3 rounded-field border border-border p-3 bg-muted/30">
              <div className="space-y-1 col-span-2">
                <Label className="text-caption">Device IP address</Label>
                <Input value={ipAddress} onChange={(e) => setIpAddress(e.target.value)} placeholder="e.g. 192.168.1.201" />
              </div>
              <div className="space-y-1">
                <Label className="text-caption">Port</Label>
                <Input value={port} onChange={(e) => setPort(e.target.value)} placeholder="4370" inputMode="numeric" />
              </div>
              <div className="space-y-1">
                <Label className="text-caption">Poll every (seconds)</Label>
                <Input value={pollIntervalSec} onChange={(e) => setPollIntervalSec(e.target.value)} placeholder="60" inputMode="numeric" />
              </div>
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button onClick={save} disabled={busy}>{busy ? "Saving." : "Save device"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function MapCodeDialog({
  target, employeeOptions, onClose, onSaved,
}: {
  target: { code: string; deviceSerial: string; deviceName?: string | null };
  employeeOptions: { value: string; label: string }[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [empno, setEmpno] = useState("");
  const [allDevices, setAllDevices] = useState(false);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!empno.trim()) { notify.error("Pick an employee."); return; }
    setBusy(true);
    try {
      const r = await biometricApi.remap({
        fromCode: target.code,
        toEmpno: empno.trim(),
        deviceSerial: allDevices ? "" : target.deviceSerial,
      });
      if (r.success) {
        const rec = r.reconcile;
        notify.success(`Mapped ${target.code} to ${empno.trim()}.${rec ? ` ${rec.reResolved} punches resolved.` : ""}`);
        onSaved();
      } else notify.error(r.message || "We couldn't map the code just now. Please try again.");
    } catch { notify.error("Could not reach the server."); } finally { setBusy(false); }
  };
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md" centered>
        <DialogHeader><DialogTitle>Map device code {target.code}</DialogTitle></DialogHeader>
        <p className="text-caption text-muted-foreground">
          Points this device code at an employee via an enrollment override.
          {target.deviceName ? ` The device shows this user as "${target.deviceName}".` : ""} A reconcile runs
          on save, so any stored punches for this code fold into attendance.
        </p>
        <div className="space-y-3 mt-3">
          <div className="space-y-1">
            <Label className="text-caption">Employee</Label>
            <Combobox
              value={empno}
              onChange={setEmpno}
              options={employeeOptions}
              allowCreate
              placeholder="Search by EMPNO or name"
            />
          </div>
          <label className="flex items-center gap-2 text-caption text-foreground">
            <input type="checkbox" checked={allDevices} onChange={(e) => setAllDevices(e.target.checked)} />
            Apply to every device (not just {target.deviceSerial || "this one"})
          </label>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button onClick={save} disabled={busy}>{busy ? "Saving." : "Map code"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function TerminalNameDialog({ target, serial, known, onClose, onSent }: { target: { mode: "RENAME" | "ADD"; code: string; name: string }; serial: string; known: Set<string>; onClose: () => void; onSent: () => void }) {
  const [code, setCode] = useState(target.code);
  const [name, setName] = useState(target.name);
  const [busy, setBusy] = useState(false);
  const add = target.mode === "ADD";
  const bytes = new TextEncoder().encode(name.trim()).length;
  const bad = !name.trim() || bytes > 24 || !/^[0-9]{1,9}$/.test(code) || (add && known.has(String(Number(code))));
  const send = async () => {
    setBusy(true);
    try {
      const r = await biometricApi.createCommand({ serial, kind: target.mode, code, name });
      if (r.success) { notify.success("Sent. The terminal changes within a minute."); onSent(); } else notify.error(r.message || "Could not send.");
    } catch { notify.error("Could not reach the server."); } finally { setBusy(false); }
  };
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>{add ? "Add person" : "Edit name"}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>Code on the terminal</Label>
            <Input value={code} disabled={!add} inputMode="numeric" onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 9))} />
            {add && known.has(String(Number(code))) && <p className="text-caption text-destructive mt-1">This code is already on the terminal.</p>}
          </div>
          <div>
            <Label>Name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
            {bytes > 24 && <p className="text-caption text-destructive mt-1">Too long for the terminal.</p>}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button write disabled={busy || bad} onClick={send}>{busy ? "Sending..." : "Send to terminal"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const KIND_LABEL: Record<string, string> = { ADD: "New", RENAME: "Name", SET_PRIVILEGE: "Privilege", SET_CARD: "Card", BLOCK: "Block", UNBLOCK: "Unblock", DELETE: "Delete", SET_CLOCK: "Clock" };

function TerminalMoreDialog({ target, serial, onClose, onSent }: { target: { code: string; name: string; linked: boolean; blocked: boolean }; serial: string; onClose: () => void; onSent: () => void }) {
  const [privilege, setPrivilege] = useState("0");
  const [card, setCard] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const send = async (body: { kind: "SET_PRIVILEGE" | "SET_CARD" | "BLOCK" | "UNBLOCK" | "DELETE"; value?: string; confirm?: string }, ok: string) => {
    setBusy(true);
    try {
      const r = await biometricApi.createCommand({ serial, code: target.code, ...body });
      if (r.success) { notify.success(ok); onSent(); } else notify.error(r.message || "Could not send.");
    } catch { notify.error("Could not reach the server."); } finally { setBusy(false); }
  };
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>{target.name || "Person"} (code {target.code})</DialogTitle></DialogHeader>
        <div className="space-y-5">
          <div>
            <Label>Privilege on the terminal</Label>
            <div className="flex gap-2 mt-1">
              <Select value={privilege} onValueChange={setPrivilege}>
                <SelectTrigger className="flex-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="0">Normal user</SelectItem>
                  <SelectItem value="2">Enroller</SelectItem>
                  <SelectItem value="6">Manager</SelectItem>
                  <SelectItem value="14">Administrator</SelectItem>
                </SelectContent>
              </Select>
              <Button write variant="outline" disabled={busy} onClick={() => send({ kind: "SET_PRIVILEGE", value: privilege }, "Sent. The terminal changes within a minute.")}>Set</Button>
            </div>
            {privilege !== "0" && <p className="text-caption text-muted-foreground mt-1">This person will be able to change settings on the terminal.</p>}
          </div>
          <div>
            <Label>Card number</Label>
            <div className="flex gap-2 mt-1">
              <Input value={card} inputMode="numeric" placeholder="0 clears the card" onChange={(e) => setCard(e.target.value.replace(/\D/g, "").slice(0, 10))} />
              <Button write variant="outline" disabled={busy || !card} onClick={() => send({ kind: "SET_CARD", value: card }, "Sent. The terminal changes within a minute.")}>Set</Button>
            </div>
          </div>
          {target.linked && (
            <div>
              <Label>{target.blocked ? "Punches are paused" : "Block punches"}</Label>
              <p className="text-caption text-muted-foreground mt-1">{target.blocked ? "This person's scans are kept but not counted as attendance." : "The terminal still accepts the scan, but it is not counted as attendance. Nothing is removed."}</p>
              <Button write variant="outline" className="mt-2" disabled={busy} onClick={() => send({ kind: target.blocked ? "UNBLOCK" : "BLOCK" }, target.blocked ? "Unblocked." : "Blocked.")}>{target.blocked ? "Unblock" : "Block"}</Button>
            </div>
          )}
          <div className="rounded-md border border-destructive/40 p-3">
            <Label className="text-destructive">Remove from the terminal</Label>
            <p className="text-caption text-muted-foreground mt-1">Removes this person and their fingerprints and face from the terminal only. The employee, punches and attendance in the product are not touched. To enrol them again they must scan fingers again. Type the code {target.code} to confirm.</p>
            <div className="flex gap-2 mt-2">
              <Input value={confirm} inputMode="numeric" onChange={(e) => setConfirm(e.target.value.replace(/\D/g, "").slice(0, 9))} />
              <Button write variant="destructive" disabled={busy || confirm !== target.code} onClick={() => send({ kind: "DELETE", confirm }, "Sent. The terminal removes them within a minute.")}>Delete</Button>
            </div>
          </div>
        </div>
        <DialogFooter><Button variant="outline" onClick={onClose}>Close</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
