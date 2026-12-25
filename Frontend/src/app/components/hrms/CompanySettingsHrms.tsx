import { formatDisplayDate } from "../../utils/dateFormat";
import ContactLinks from "./ContactLinks";
import { WriteButton } from "../ui/view-only";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus, Trash2, Pencil } from "lucide-react";
import PageContainer from "../shell/PageContainer";
import { Card, CardContent } from "../ui/card";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Switch } from "../ui/switch";
import { Combobox } from "../ui/combobox";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../ui/tabs";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "../ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "../ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { notify } from "../ui/notify";
import { getCurrentUser, hasArea } from "../../utils/auth";
import { hrmsApi, HrmsEmployee } from "../../services/hrmsApi";
import { Hint } from "../ui/hint";
import {
  companySettingsApi,
  Organization,
  Department,
  ShiftProfile,
  ShiftType,
  ShiftAssignment,
  Contractor,
  ContractorBillingSummary,
} from "../../services/companySettingsApi";

const WEEKDAYS: { value: number; label: string }[] = [
  { value: 1, label: "Mon" },
  { value: 2, label: "Tue" },
  { value: 3, label: "Wed" },
  { value: 4, label: "Thu" },
  { value: 5, label: "Fri" },
  { value: 6, label: "Sat" },
  { value: 7, label: "Sun" },
];

const SHIFT_TYPE_LABELS: Record<ShiftType, string> = { DAY: "Day", NIGHT: "Night", GENERAL: "General" };
const SHIFT_TYPE_BADGE: Record<ShiftType, "default" | "secondary" | "outline"> = {
  DAY: "default",
  NIGHT: "secondary",
  GENERAL: "outline",
};

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function daysAgoIso(days: number): string {
  return new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
}

export default function CompanySettingsHrms() {
  const user = getCurrentUser();

  if (!hasArea(user, "company_settings")) {
    return (
      <PageContainer title="Company Settings">
        <Card className="border-border">
          <CardContent className="pt-6 py-12 text-center">
            <div className="text-section font-bold text-foreground mb-1">You don't have access to Company Settings</div>
            <div className="flex justify-end"><Hint>This page is limited to Admins and Directors. Contact your administrator if you believe this is a mistake.</Hint></div>
          </CardContent>
        </Card>
      </PageContainer>
    );
  }

  return (
    <PageContainer title="Company Settings">

      <Tabs defaultValue="organization" className="w-full">
        <TabsList>
          <TabsTrigger value="organization">Organization</TabsTrigger>
          <TabsTrigger value="departments">Departments</TabsTrigger>
          <TabsTrigger value="shift-profiles">Shift Profiles</TabsTrigger>
          <TabsTrigger value="roster">Roster</TabsTrigger>
          <TabsTrigger value="contractors">Contractors</TabsTrigger>
        </TabsList>

        <TabsContent value="organization" className="mt-4">
          <OrganizationTab />
        </TabsContent>
        <TabsContent value="departments" className="mt-4">
          <DepartmentsTab />
        </TabsContent>
        <TabsContent value="shift-profiles" className="mt-4">
          <ShiftProfilesTab />
        </TabsContent>
        <TabsContent value="roster" className="mt-4">
          <RosterTab />
        </TabsContent>
        <TabsContent value="contractors" className="mt-4">
          <ContractorsTab />
        </TabsContent>
      </Tabs>
    </PageContainer>
  );
}

// ────────────────────────────────────────────────────────────────────
// Organization
// ────────────────────────────────────────────────────────────────────
function OrganizationTab() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState("");
  const [gstin, setGstin] = useState("");
  const [address, setAddress] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [employeeCodePrefix, setEmployeeCodePrefix] = useState("");
  const [weekOffDays, setWeekOffDays] = useState<number[]>([]);
  const [defaultShiftStartTime, setDefaultShiftStartTime] = useState("09:00");
  const [defaultShiftEndTime, setDefaultShiftEndTime] = useState("18:00");
  const [defaultGraceMinutes, setDefaultGraceMinutes] = useState("0");
  const [defaultMinDailyHours, setDefaultMinDailyHours] = useState("0");
  const [attendanceDayCutoffHour, setAttendanceDayCutoffHour] = useState("0");

  const applyOrg = (o: Organization) => {
    setName(o.name ?? "");
    setGstin(o.gstin ?? "");
    setAddress(o.address ?? "");
    setLogoUrl(o.logoUrl ?? "");
    setEmployeeCodePrefix(o.employeeCodePrefix ?? "");
    setWeekOffDays(o.weekOffDays ?? []);
    setDefaultShiftStartTime(o.defaultShiftStartTime ?? "09:00");
    setDefaultShiftEndTime(o.defaultShiftEndTime ?? "18:00");
    setDefaultGraceMinutes(String(o.defaultGraceMinutes ?? 0));
    setDefaultMinDailyHours(String(o.defaultMinDailyHours ?? 0));
    setAttendanceDayCutoffHour(String(o.attendanceDayCutoffHour ?? 0));
  };

  const load = useCallback(async () => {
    setLoading((v) => v);
    setError(null);
    try {
      const res = await companySettingsApi.getOrganization();
      if (res.data) applyOrg(res.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "We couldn't load organization settings just now. Please try again in a moment.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function toggleWeekOff(day: number) {
    setWeekOffDays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => a - b)));
  }

  async function save() {
    const graceMinutes = Number(defaultGraceMinutes);
    const minDailyHours = Number(defaultMinDailyHours);
    const cutoffHour = Number(attendanceDayCutoffHour);
    if (Number.isNaN(graceMinutes) || Number.isNaN(minDailyHours) || Number.isNaN(cutoffHour)) {
      notify.error("Grace minutes, minimum daily hours, and cutoff hour need to be numbers.");
      return;
    }
    setSaving(true);
    try {
      const res = await companySettingsApi.updateOrganization({
        name: name.trim(),
        gstin: gstin.trim() || undefined,
        address: address.trim() || undefined,
        logoUrl: logoUrl.trim() || undefined,
        employeeCodePrefix: employeeCodePrefix.trim(),
        weekOffDays,
        defaultShiftStartTime,
        defaultShiftEndTime,
        defaultGraceMinutes: graceMinutes,
        defaultMinDailyHours: minDailyHours,
        attendanceDayCutoffHour: cutoffHour,
      });
      if (res.success) {
        notify.success("Organization settings saved.");
        if (res.data) applyOrg(res.data);
      } else notify.error(res.message || "We couldn't save organization settings just now. Please try again.");
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "Could not reach the server.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <Card className="border-border">
        <CardContent className="pt-6 text-center text-muted-foreground py-8">Loading...</CardContent>
      </Card>
    );
  }

  if (error) {
    return <div className="text-body text-destructive bg-destructive/10 border border-destructive/20 rounded-field px-4 py-3">{error}</div>;
  }

  return (
    <div className="space-y-6">
      <Card className="border-border">
        <CardContent className="pt-6 space-y-4">
          <div className="text-section font-bold text-foreground">Company profile</div>
          <div className="grid gap-4 @md:grid-cols-2">
            <div className="space-y-1">
              <Label className="text-caption">Company name</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-caption">GSTIN</Label>
              <Input value={gstin} onChange={(e) => setGstin(e.target.value)} />
            </div>
            <div className="space-y-1 @md:col-span-2">
              <Label className="text-caption">Address</Label>
              <Input value={address} onChange={(e) => setAddress(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-caption">Logo URL</Label>
              <Input value={logoUrl} onChange={(e) => setLogoUrl(e.target.value)} placeholder="https://..." />
            </div>
            <div className="space-y-1">
              <Label className="text-caption">Employee code prefix</Label>
              <Input value={employeeCodePrefix} onChange={(e) => setEmployeeCodePrefix(e.target.value)} placeholder="e.g. EMP" />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="border-border">
        <CardContent className="pt-6 space-y-4">
          <div className="text-section font-bold text-foreground">Work week</div>
          <div className="flex flex-wrap gap-2">
            {WEEKDAYS.map((d) => {
              const active = weekOffDays.includes(d.value);
              return (
                <WriteButton
                  key={d.value}
                  type="button"
                  onClick={() => toggleWeekOff(d.value)}
                  className={`h-9 min-w-[3.5rem] rounded-field border px-3 text-body font-medium transition-colors ${
                    active
                      ? "bg-primary text-primary-foreground border-primary"
                      : "border-border text-foreground hover:bg-muted"
                  }`}
                >
                  {d.label}
                </WriteButton>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <Card className="border-border">
        <CardContent className="pt-6 space-y-4">
          <div className="text-section font-bold text-foreground">Default shift & attendance</div>
          <div className="grid gap-4 @md:grid-cols-2 @3xl:grid-cols-3">
            <div className="space-y-1">
              <Label className="text-caption">Shift start</Label>
              <Input type="time" value={defaultShiftStartTime} onChange={(e) => setDefaultShiftStartTime(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-caption">Shift end</Label>
              <Input type="time" value={defaultShiftEndTime} onChange={(e) => setDefaultShiftEndTime(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-caption">Grace period (minutes)</Label>
              <Input type="number" min={0} value={defaultGraceMinutes} onChange={(e) => setDefaultGraceMinutes(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-caption">Minimum daily hours</Label>
              <Input type="number" min={0} step="0.5" value={defaultMinDailyHours} onChange={(e) => setDefaultMinDailyHours(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-caption">Attendance day cutoff hour</Label>
              <Input
                type="number"
                min={0}
                max={23}
                value={attendanceDayCutoffHour}
                onChange={(e) => setAttendanceDayCutoffHour(e.target.value)}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button write onClick={save} disabled={saving}>
          {saving ? "Saving..." : "Save changes"}
        </Button>
      </div>
    </div>
  );
}

// ────────────────────────────────────────────────────────────────────
// Departments
// ────────────────────────────────────────────────────────────────────
function DepartmentsTab() {
  const [departments, setDepartments] = useState<Department[] | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Department | null>(null);

  const load = useCallback(() => {
    companySettingsApi
      .listDepartments()
      .then((r) => setDepartments(r.success ? r.data ?? [] : []))
      .catch(() => setDepartments([]));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function remove(d: Department) {
    try {
      const r = await companySettingsApi.deleteDepartment(d.id);
      if (r.success) {
        notify.success("Department removed.");
        load();
      } else notify.error(r.message || "We couldn't remove the department just now. Please try again.");
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "Could not reach the server.");
    }
  }

  return (
    <Card className="border-border">
      <CardContent className="pt-6">
        <div className="flex items-center justify-between mb-4">
          <div className="text-overline text-muted-foreground">Departments</div>
          <Button write
            size="sm"
            variant="outline"
            onClick={() => {
              setEditing(null);
              setDialogOpen(true);
            }}
          >
            <Plus className="w-3.5 h-3.5" /> Add department
          </Button>
        </div>
        <div className="overflow-x-auto min-w-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>ID</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Code</TableHead>
                <TableHead></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {departments === null && (
                <TableRow>
                  <TableCell colSpan={4} className="text-center text-muted-foreground py-8">
                    Loading...
                  </TableCell>
                </TableRow>
              )}
              {departments?.length === 0 && (
                <TableRow>
                  <TableCell colSpan={4} className="text-center text-muted-foreground py-8">
                    No departments yet.
                  </TableCell>
                </TableRow>
              )}
              {departments?.map((d) => (
                <TableRow key={d.id} className="hover:bg-muted">
                  <TableCell className="font-mono text-caption text-muted-foreground">{d.id}</TableCell>
                  <TableCell className="font-medium text-foreground">{d.name}</TableCell>
                  <TableCell className="text-muted-foreground">{d.code || "-"}</TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Button write
                        size="xs"
                        variant="ghost"
                        onClick={() => {
                          setEditing(d);
                          setDialogOpen(true);
                        }}
                      >
                        <Pencil className="w-3 h-3" /> Edit
                      </Button>
                      <Button write size="xs" variant="ghost" onClick={() => remove(d)}>
                        <Trash2 className="w-3 h-3 text-destructive" /> Remove
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
      {dialogOpen && (
        <DepartmentDialog
          department={editing}
          onClose={() => setDialogOpen(false)}
          onSaved={() => {
            setDialogOpen(false);
            load();
          }}
        />
      )}
    </Card>
  );
}

function DepartmentDialog({
  department,
  onClose,
  onSaved,
}: {
  department: Department | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const isEdit = !!department;
  const [id, setId] = useState(department?.id ?? "");
  const [name, setName] = useState(department?.name ?? "");
  const [code, setCode] = useState(department?.code ?? "");
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (!isEdit && !id.trim()) {
      notify.error("Please add department ID.");
      return;
    }
    if (!name.trim()) {
      notify.error("Please add department name.");
      return;
    }
    setBusy(true);
    try {
      const r = isEdit
        ? await companySettingsApi.updateDepartment(department!.id, { name: name.trim(), code: code.trim() || undefined })
        : await companySettingsApi.createDepartment({ id: id.trim(), name: name.trim(), code: code.trim() || undefined });
      if (r.success) {
        notify.success(isEdit ? "Department updated." : "Department added.");
        onSaved();
      } else notify.error(r.message || "We couldn't save the department just now. Please try again.");
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "Could not reach the server.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md" centered>
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit department" : "Add a department"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 mt-2">
          {!isEdit && (
            <div className="space-y-1">
              <Label className="text-caption">Department ID (slug)</Label>
              <Input value={id} onChange={(e) => setId(e.target.value)} placeholder="e.g. dept-marketing" autoFocus />
            </div>
          )}
          <div className="space-y-1">
            <Label className="text-caption">Name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Marketing" autoFocus={isEdit} />
          </div>
          <div className="space-y-1">
            <Label className="text-caption">Code (optional)</Label>
            <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="e.g. MKT" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button write onClick={save} disabled={busy}>
            {busy ? "Saving..." : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ────────────────────────────────────────────────────────────────────
// Shift profiles
// ────────────────────────────────────────────────────────────────────
function ShiftProfilesTab() {
  const [profiles, setProfiles] = useState<ShiftProfile[] | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<ShiftProfile | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(() => {
    companySettingsApi
      .listShiftProfiles()
      .then((r) => setProfiles(r.success ? r.data ?? [] : []))
      .catch(() => setProfiles([]));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function toggleActive(p: ShiftProfile) {
    setBusyId(p.id);
    try {
      const r = await companySettingsApi.updateShiftProfile(p.id, { isActive: !p.isActive });
      if (r.success) {
        notify.success(`${p.name} ${p.isActive ? "deactivated" : "activated"}.`);
        load();
      } else notify.error(r.message || "We couldn't update the shift profile just now. Please try again.");
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "Could not reach the server.");
    } finally {
      setBusyId(null);
    }
  }

  async function remove(p: ShiftProfile) {
    setBusyId(p.id);
    try {
      const r = await companySettingsApi.deleteShiftProfile(p.id);
      if (r.success) {
        // Backend deactivates instead of deleting when the profile has
        // roster history - that's expected, not an error.
        if (r.message) notify.info(r.message);
        else notify.success("Shift profile removed.");
        load();
      } else notify.error(r.message || "We couldn't remove the shift profile just now. Please try again.");
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "Could not reach the server.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Card className="border-border">
      <CardContent className="pt-6">
        <div className="flex items-center justify-between mb-2">
          <div className="text-overline text-muted-foreground">Shift profiles</div>
          <Button write
            size="sm"
            variant="outline"
            onClick={() => {
              setEditing(null);
              setDialogOpen(true);
            }}
          >
            <Plus className="w-3.5 h-3.5" /> Add shift profile
          </Button>
        </div>
        <div className="overflow-x-auto min-w-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Start</TableHead>
                <TableHead>End</TableHead>
                <TableHead>Crosses midnight</TableHead>
                <TableHead>Grace (min)</TableHead>
                <TableHead>Min hours</TableHead>
                <TableHead>State</TableHead>
                <TableHead></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {profiles === null && (
                <TableRow>
                  <TableCell colSpan={9} className="text-center text-muted-foreground py-8">
                    Loading...
                  </TableCell>
                </TableRow>
              )}
              {profiles?.length === 0 && (
                <TableRow>
                  <TableCell colSpan={9} className="text-center text-muted-foreground py-8">
                    No shift profiles yet.
                  </TableCell>
                </TableRow>
              )}
              {profiles?.map((p) => (
                <TableRow key={p.id} className="hover:bg-muted">
                  <TableCell className="font-medium text-foreground">{p.name}</TableCell>
                  <TableCell>
                    <Badge variant={SHIFT_TYPE_BADGE[p.type]}>{SHIFT_TYPE_LABELS[p.type]}</Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{p.startTime}</TableCell>
                  <TableCell className="text-muted-foreground">{p.endTime}</TableCell>
                  <TableCell className="text-muted-foreground">{p.crossesMidnight ? "Yes" : "No"}</TableCell>
                  <TableCell className="tabular text-muted-foreground">{p.graceMinutes}</TableCell>
                  <TableCell className="tabular text-muted-foreground">{p.minDailyHours}</TableCell>
                  <TableCell>
                    <Badge variant={p.isActive ? "success" : "secondary"}>{p.isActive ? "Active" : "Inactive"}</Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Button write
                        size="xs"
                        variant="ghost"
                        onClick={() => {
                          setEditing(p);
                          setDialogOpen(true);
                        }}
                      >
                        <Pencil className="w-3 h-3" /> Edit
                      </Button>
                      <Button write size="xs" variant="ghost" disabled={busyId === p.id} onClick={() => toggleActive(p)}>
                        {p.isActive ? "Deactivate" : "Activate"}
                      </Button>
                      <Button write size="xs" variant="ghost" disabled={busyId === p.id} onClick={() => remove(p)}>
                        <Trash2 className="w-3 h-3 text-destructive" /> Remove
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
      {dialogOpen && (
        <ShiftProfileDialog
          profile={editing}
          onClose={() => setDialogOpen(false)}
          onSaved={() => {
            setDialogOpen(false);
            load();
          }}
        />
      )}
    </Card>
  );
}

function ShiftProfileDialog({
  profile,
  onClose,
  onSaved,
}: {
  profile: ShiftProfile | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const isEdit = !!profile;
  const [name, setName] = useState(profile?.name ?? "");
  const [type, setType] = useState<ShiftType>(profile?.type ?? "GENERAL");
  const [startTime, setStartTime] = useState(profile?.startTime ?? "09:00");
  const [endTime, setEndTime] = useState(profile?.endTime ?? "18:00");
  const [crossesMidnight, setCrossesMidnight] = useState(profile?.crossesMidnight ?? false);
  const [graceMinutes, setGraceMinutes] = useState(String(profile?.graceMinutes ?? 0));
  const [minDailyHours, setMinDailyHours] = useState(String(profile?.minDailyHours ?? 0));
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (!name.trim()) {
      notify.error("Please add name.");
      return;
    }
    const grace = Number(graceMinutes);
    const minHours = Number(minDailyHours);
    if (Number.isNaN(grace) || Number.isNaN(minHours)) {
      notify.error("Grace minutes and minimum daily hours need to be numbers.");
      return;
    }
    setBusy(true);
    try {
      const payload = {
        name: name.trim(),
        type,
        startTime,
        endTime,
        crossesMidnight,
        graceMinutes: grace,
        minDailyHours: minHours,
      };
      const r = isEdit
        ? await companySettingsApi.updateShiftProfile(profile!.id, payload)
        : await companySettingsApi.createShiftProfile(payload);
      if (r.success) {
        notify.success(isEdit ? "Shift profile updated." : "Shift profile added.");
        onSaved();
      } else notify.error(r.message || "We couldn't save the shift profile just now. Please try again.");
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "Could not reach the server.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md" centered>
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit shift profile" : "Add a shift profile"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 mt-2">
          <div className="space-y-1">
            <Label className="text-caption">Name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Night Shift A" autoFocus />
          </div>
          <div className="space-y-1">
            <Label className="text-caption">Type</Label>
            <Select value={type} onValueChange={(v) => setType(v as ShiftType)}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="DAY">Day</SelectItem>
                <SelectItem value="NIGHT">Night</SelectItem>
                <SelectItem value="GENERAL">General</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-caption">Start time</Label>
              <Input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-caption">End time</Label>
              <Input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
            </div>
          </div>
          <div className="flex items-center justify-between gap-3 rounded-field border border-border px-3 py-2">
            <div>
              <div className="text-body font-medium text-foreground">Crosses midnight</div>
            </div>
            <Switch checked={crossesMidnight} onCheckedChange={setCrossesMidnight} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-caption">Grace (minutes)</Label>
              <Input type="number" min={0} value={graceMinutes} onChange={(e) => setGraceMinutes(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-caption">Min daily hours</Label>
              <Input type="number" min={0} step="0.5" value={minDailyHours} onChange={(e) => setMinDailyHours(e.target.value)} />
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button write onClick={save} disabled={busy}>
            {busy ? "Saving..." : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ────────────────────────────────────────────────────────────────────
// Roster
// ────────────────────────────────────────────────────────────────────
function RosterTab() {
  const today = todayIso();
  const weekAgo = daysAgoIso(7);

  const [employees, setEmployees] = useState<HrmsEmployee[]>([]);
  const [profiles, setProfiles] = useState<ShiftProfile[]>([]);
  const [assignments, setAssignments] = useState<ShiftAssignment[] | null>(null);

  const [filterEmployeeId, setFilterEmployeeId] = useState("");
  const [filterFrom, setFilterFrom] = useState(weekAgo);
  const [filterTo, setFilterTo] = useState(today);

  const [formEmployeeId, setFormEmployeeId] = useState("");
  const [formDate, setFormDate] = useState(today);
  const [formShiftProfileId, setFormShiftProfileId] = useState("");
  const [formIsException, setFormIsException] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    hrmsApi
      .listEmployees({ limit: 1000 })
      .then((r) => setEmployees(r.data ?? []))
      .catch(() => setEmployees([]));
    companySettingsApi
      .listShiftProfiles()
      .then((r) => setProfiles(r.success ? (r.data ?? []).filter((p) => p.isActive) : []))
      .catch(() => setProfiles([]));
  }, []);

  const load = useCallback(() => {
    setAssignments(null);
    companySettingsApi
      .listRoster({ employeeId: filterEmployeeId || undefined, from: filterFrom || undefined, to: filterTo || undefined })
      .then((r) => setAssignments(r.success ? r.data ?? [] : []))
      .catch(() => setAssignments([]));
  }, [filterEmployeeId, filterFrom, filterTo]);

  useEffect(() => {
    load();
  }, [load]);

  const employeeOptions = useMemo(
    () => employees.map((e) => ({ value: e.EMPNO, label: `${e.EMPNO} - ${e.name}${e.department ? ` (${e.department})` : ""}` })),
    [employees],
  );
  const profileOptions = useMemo(
    () => profiles.map((p) => ({ value: p.id, label: `${p.name} (${p.startTime}-${p.endTime})` })),
    [profiles],
  );

  async function assign() {
    if (!formEmployeeId.trim()) {
      notify.error("Pick an employee.");
      return;
    }
    if (!formDate) {
      notify.error("Pick a date.");
      return;
    }
    if (!formShiftProfileId) {
      notify.error("Pick a shift profile.");
      return;
    }
    setSaving(true);
    try {
      const r = await companySettingsApi.assignRoster({
        employeeId: formEmployeeId.trim(),
        date: formDate,
        shiftProfileId: formShiftProfileId,
        isException: formIsException,
      });
      if (r.success) {
        notify.success("Shift assigned.");
        setFormIsException(false);
        load();
      } else notify.error(r.message || "We couldn't assign the shift just now. Please try again.");
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "Could not reach the server.");
    } finally {
      setSaving(false);
    }
  }

  async function remove(a: ShiftAssignment) {
    try {
      const r = await companySettingsApi.deleteRosterAssignment(a.id);
      if (r.success) {
        notify.success("Assignment removed.");
        load();
      } else notify.error(r.message || "We couldn't remove the assignment just now. Please try again.");
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "Could not reach the server.");
    }
  }

  return (
    <div className="space-y-6">
      <Card className="border-border">
        <CardContent className="pt-6 space-y-4">
          <div className="text-section font-bold text-foreground">Assign / reassign a shift</div>
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-[16rem]">
              <Label className="text-caption mb-1 block">Employee</Label>
              <Combobox value={formEmployeeId} onChange={setFormEmployeeId} options={employeeOptions} placeholder="Search by EMPNO or name" />
            </div>
            <div>
              <Label className="text-caption mb-1 block">Date</Label>
              <Input type="date" className="w-40" value={formDate} onChange={(e) => setFormDate(e.target.value)} />
            </div>
            <div className="min-w-[14rem]">
              <Label className="text-caption mb-1 block">Shift profile</Label>
              <Select value={formShiftProfileId} onValueChange={setFormShiftProfileId}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select a shift" />
                </SelectTrigger>
                <SelectContent>
                  {profileOptions.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <label className="flex items-center gap-2 text-caption text-foreground pb-2">
              <Switch checked={formIsException} onCheckedChange={setFormIsException} /> One-off exception
            </label>
            <Button write disabled={saving} onClick={assign}>
              {saving ? "Assigning..." : "Assign shift"}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="border-border">
        <CardContent className="pt-6">
          <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
            <div className="text-overline text-muted-foreground">Roster</div>
            <div className="flex flex-wrap items-end gap-3">
              <div className="min-w-[14rem]">
                <Label className="text-caption mb-1 block">Employee (optional)</Label>
                <Combobox value={filterEmployeeId} onChange={setFilterEmployeeId} options={employeeOptions} placeholder="All employees" />
              </div>
              <div>
                <Label className="text-caption mb-1 block">From</Label>
                <Input type="date" className="w-40" value={filterFrom} onChange={(e) => setFilterFrom(e.target.value)} />
              </div>
              <div>
                <Label className="text-caption mb-1 block">To</Label>
                <Input type="date" className="w-40" value={filterTo} onChange={(e) => setFilterTo(e.target.value)} />
              </div>
              {filterEmployeeId && (
                <Button variant="ghost" size="sm" onClick={() => setFilterEmployeeId("")}>
                  Clear employee
                </Button>
              )}
            </div>
          </div>
          <div className="overflow-x-auto min-w-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Employee</TableHead>
                  <TableHead>Department</TableHead>
                  <TableHead>Shift</TableHead>
                  <TableHead>Exception</TableHead>
                  <TableHead>Assigned by</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {assignments === null && (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                      Loading...
                    </TableCell>
                  </TableRow>
                )}
                {assignments?.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                      No roster entries for this range.
                    </TableCell>
                  </TableRow>
                )}
                {assignments?.map((a) => (
                  <TableRow key={a.id} className="hover:bg-muted">
                    <TableCell className="text-muted-foreground">{formatDisplayDate(a.date)}</TableCell>
                    <TableCell className="text-foreground">
                      {a.employee ? `${a.employee.EMPNO} - ${a.employee.name}` : a.employeeId}
                    </TableCell>
                    <TableCell className="text-muted-foreground">{a.employee?.department || "-"}</TableCell>
                    <TableCell className="text-foreground">
                      {a.shiftProfile ? `${a.shiftProfile.name} (${a.shiftProfile.startTime}-${a.shiftProfile.endTime})` : a.shiftProfileId}
                    </TableCell>
                    <TableCell>{a.isException ? <Badge variant="warning">Exception</Badge> : "-"}</TableCell>
                    <TableCell className="text-muted-foreground">{a.assignedBy || "-"}</TableCell>
                    <TableCell className="text-right">
                      <Button write size="xs" variant="ghost" onClick={() => remove(a)}>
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
    </div>
  );
}

// ────────────────────────────────────────────────────────────────────
// Contractors
// ────────────────────────────────────────────────────────────────────
export function ContractorsTab() {
  const [contractors, setContractors] = useState<Contractor[] | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Contractor | null>(null);
  const [deleting, setDeleting] = useState<Contractor | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(() => {
    companySettingsApi
      .listContractors()
      .then((r) => setContractors(r.success ? r.data ?? [] : []))
      .catch(() => setContractors([]));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function confirmDelete() {
    if (!deleting) return;
    setBusyId(deleting.id);
    try {
      const r = await companySettingsApi.deleteContractor(deleting.id);
      if (r.success) {
        notify.success(`${deleting.name} deleted. ${r.data?.workersExited ?? 0} worker(s) exited.`);
        setDeleting(null);
        load();
      } else notify.error(r.message || "We couldn't remove the contractor just now. Please try again.");
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "Could not reach the server.");
    } finally {
      setBusyId(null);
    }
  }

  async function toggleActive(c: Contractor) {
    setBusyId(c.id);
    try {
      const r = await companySettingsApi.updateContractor(c.id, { isActive: !c.isActive });
      if (r.success) {
        notify.success(`${c.name} ${c.isActive ? "deactivated" : "activated"}.`);
        load();
      } else notify.error(r.message || "We couldn't update the contractor just now. Please try again.");
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "Could not reach the server.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <Card className="border-border">
        <CardContent className="pt-6">
          <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="text-overline text-muted-foreground">Labor contractors</div>
            <Button write
              size="sm"
              className="w-full md:w-auto"
              onClick={() => {
                setEditing(null);
                setDialogOpen(true);
              }}
            >
              <Plus className="w-3.5 h-3.5" /> Add contractor
            </Button>
          </div>
          <ul className="space-y-3 md:hidden">
            {contractors === null && <li className="py-8 text-center text-muted-foreground">Loading...</li>}
            {contractors?.length === 0 && <li className="rounded-card border border-dashed border-border px-4 py-10 text-center text-caption text-muted-foreground">No contractors yet.</li>}
            {contractors?.map((c) => (
              <li key={c.id} className="rounded-card border border-border bg-card p-4 shadow-sm">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-body font-semibold text-foreground">{c.name}</div>
                    <div className="truncate text-caption text-muted-foreground">{c.contactPerson || "No contact person"}</div>
                  </div>
                  <Badge variant={c.isActive ? "success" : "secondary"} className="shrink-0">{c.isActive ? "Active" : "Inactive"}</Badge>
                </div>
                {c.phone && <ContactLinks phone={c.phone} />}
                <dl className="mt-3 grid grid-cols-3 gap-x-3 border-t border-border pt-3 text-caption">
                  <div><dt className="text-caption uppercase tracking-wide text-muted-foreground">Per man-day</dt><dd className="font-semibold tabular-nums text-foreground">{c.ratePerManDay}</dd></div>
                  <div><dt className="text-caption uppercase tracking-wide text-muted-foreground">OT per hour</dt><dd className="font-semibold tabular-nums text-foreground">{c.otRatePerHour}</dd></div>
                  <div><dt className="text-caption uppercase tracking-wide text-muted-foreground">Employees</dt><dd className="font-semibold tabular-nums text-foreground">{c._count?.employees ?? 0}</dd></div>
                </dl>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  <Button write size="sm" variant="outline" onClick={() => { setEditing(c); setDialogOpen(true); }}><Pencil className="w-3.5 h-3.5" /> Edit</Button>
                  <Button write size="sm" variant="outline" disabled={busyId === c.id} onClick={() => toggleActive(c)}>{c.isActive ? "Deactivate" : "Activate"}</Button>
                  <Button write size="sm" variant="outline" className="text-destructive" disabled={busyId === c.id} onClick={() => setDeleting(c)}><Trash2 className="w-3.5 h-3.5" /> Delete</Button>
                </div>
              </li>
            ))}
          </ul>
          <div className="hidden min-w-0 overflow-x-auto md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Contact</TableHead>
                  <TableHead>Rate / man-day</TableHead>
                  <TableHead>OT rate / hour</TableHead>
                  <TableHead>Employees</TableHead>
                  <TableHead>State</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {contractors === null && (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                      Loading...
                    </TableCell>
                  </TableRow>
                )}
                {contractors?.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                      No contractors yet.
                    </TableCell>
                  </TableRow>
                )}
                {contractors?.map((c) => (
                  <TableRow key={c.id} className="hover:bg-muted">
                    <TableCell className="font-medium text-foreground">{c.name}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {c.contactPerson || "-"}
                      {c.phone ? ` - ${c.phone}` : ""}
                    </TableCell>
                    <TableCell className="tabular text-muted-foreground">{c.ratePerManDay}</TableCell>
                    <TableCell className="tabular text-muted-foreground">{c.otRatePerHour}</TableCell>
                    <TableCell className="tabular text-muted-foreground">{c._count?.employees ?? 0}</TableCell>
                    <TableCell>
                      <Badge variant={c.isActive ? "success" : "secondary"}>{c.isActive ? "Active" : "Inactive"}</Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button write
                          size="xs"
                          variant="ghost"
                          onClick={() => {
                            setEditing(c);
                            setDialogOpen(true);
                          }}
                        >
                          <Pencil className="w-3 h-3" /> Edit
                        </Button>
                        <Button write size="xs" variant="ghost" disabled={busyId === c.id} onClick={() => toggleActive(c)}>
                          {c.isActive ? "Deactivate" : "Activate"}
                        </Button>
                        <Button write size="xs" variant="ghost" className="text-destructive" disabled={busyId === c.id} onClick={() => setDeleting(c)}>
                          <Trash2 className="w-3 h-3" /> Delete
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

      {dialogOpen && (
        <ContractorDialog
          contractor={editing}
          onClose={() => setDialogOpen(false)}
          onSaved={() => {
            setDialogOpen(false);
            load();
          }}
        />
      )}

      <Dialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Delete {deleting?.name}?</DialogTitle></DialogHeader>
          <p className="text-body text-muted-foreground">
            This removes the contractor and exits all {deleting?._count?.employees ?? 0} worker(s) under it, so they stop appearing in attendance and payroll from today.
            Their past attendance, billing and payslips are kept. This cannot be undone from here.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(null)}>Cancel</Button>
            <Button write variant="destructive" disabled={!!busyId} onClick={confirmDelete}>Remove contractor</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ContractorBillingSummaryCard contractors={contractors ?? []} />
    </div>
  );
}

function ContractorDialog({
  contractor,
  onClose,
  onSaved,
}: {
  contractor: Contractor | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const isEdit = !!contractor;
  const [name, setName] = useState(contractor?.name ?? "");
  const [contactPerson, setContactPerson] = useState(contractor?.contactPerson ?? "");
  const [phone, setPhone] = useState(contractor?.phone ?? "");
  const [email, setEmail] = useState(contractor?.email ?? "");
  const [gstin, setGstin] = useState(contractor?.gstin ?? "");
  const [address, setAddress] = useState(contractor?.address ?? "");
  const [ratePerManDay, setRatePerManDay] = useState(String(contractor?.ratePerManDay ?? ""));
  const [otRatePerHour, setOtRatePerHour] = useState(String(contractor?.otRatePerHour ?? ""));
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (!name.trim()) {
      notify.error("Please add name.");
      return;
    }
    const rate = Number(ratePerManDay);
    const otRate = Number(otRatePerHour);
    if (Number.isNaN(rate) || Number.isNaN(otRate)) {
      notify.error("Rate per man-day and OT rate per hour need to be numbers.");
      return;
    }
    setBusy(true);
    try {
      const payload = {
        name: name.trim(),
        contactPerson: contactPerson.trim() || undefined,
        phone: phone.trim() || undefined,
        email: email.trim() || undefined,
        gstin: gstin.trim() || undefined,
        address: address.trim() || undefined,
        ratePerManDay: rate,
        otRatePerHour: otRate,
      };
      const r = isEdit
        ? await companySettingsApi.updateContractor(contractor!.id, payload)
        : await companySettingsApi.createContractor(payload);
      if (r.success) {
        notify.success(isEdit ? "Contractor updated." : "Contractor added.");
        onSaved();
      } else notify.error(r.message || "We couldn't save the contractor just now. Please try again.");
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "Could not reach the server.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md" centered>
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit contractor" : "Add a contractor"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 mt-2">
          <div className="space-y-1">
            <Label className="text-caption">Name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Sharma Labour Supply" autoFocus />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-caption">Contact person</Label>
              <Input value={contactPerson} onChange={(e) => setContactPerson(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-caption">Phone</Label>
              <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1">
            <Label className="text-caption">Email</Label>
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-caption">GSTIN</Label>
            <Input value={gstin} onChange={(e) => setGstin(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-caption">Address</Label>
            <Input value={address} onChange={(e) => setAddress(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-caption">Rate per man-day</Label>
              <Input type="number" min={0} value={ratePerManDay} onChange={(e) => setRatePerManDay(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-caption">OT rate per hour</Label>
              <Input type="number" min={0} value={otRatePerHour} onChange={(e) => setOtRatePerHour(e.target.value)} />
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button write onClick={save} disabled={busy}>
            {busy ? "Saving..." : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ContractorBillingSummaryCard({ contractors }: { contractors: Contractor[] }) {
  const [contractorId, setContractorId] = useState("");
  const [from, setFrom] = useState(daysAgoIso(30));
  const [to, setTo] = useState(todayIso());
  const [summary, setSummary] = useState<ContractorBillingSummary | null>(null);
  const [loading, setLoading] = useState(false);

  const contractorOptions = useMemo(() => contractors.map((c) => ({ value: c.id, label: c.name })), [contractors]);

  async function run() {
    if (!contractorId) {
      notify.error("Pick a contractor.");
      return;
    }
    setLoading((v) => v);
    setSummary(null);
    try {
      const r = await companySettingsApi.getContractorBillingSummary(contractorId, from, to);
      if (r.success && r.data) setSummary(r.data);
      else notify.error(r.message || "We couldn't load the billing summary just now. Please try again in a moment.");
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "Could not reach the server.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className="border-border">
      <CardContent className="pt-6 space-y-4">
        <div className="text-section font-bold text-foreground">Billing summary</div>
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[14rem]">
            <Label className="text-caption mb-1 block">Contractor</Label>
            <Select value={contractorId} onValueChange={setContractorId}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Select a contractor" />
              </SelectTrigger>
              <SelectContent>
                {contractorOptions.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-caption mb-1 block">From</Label>
            <Input type="date" className="w-40" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div>
            <Label className="text-caption mb-1 block">To</Label>
            <Input type="date" className="w-40" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          <Button disabled={loading} onClick={run}>
            {loading ? "Loading..." : "Generate"}
          </Button>
        </div>

        {summary && (
          <div className="space-y-3">
            <div className="overflow-x-auto min-w-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Employee</TableHead>
                    <TableHead>Present days</TableHead>
                    <TableHead>OT hours</TableHead>
                    <TableHead>Amount</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {summary.lines.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center text-muted-foreground py-8">
                        No attendance in this range.
                      </TableCell>
                    </TableRow>
                  )}
                  {summary.lines.map((l) => (
                    <TableRow key={l.employeeId} className="hover:bg-muted">
                      <TableCell className="text-foreground">{l.name}</TableCell>
                      <TableCell className="tabular text-muted-foreground">{l.presentDays}</TableCell>
                      <TableCell className="tabular text-muted-foreground">{l.otHours}</TableCell>
                      <TableCell className="tabular text-foreground font-medium">{l.amount.toLocaleString("en-IN")}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <div className="flex justify-end text-body font-semibold text-foreground">
              Total: {summary.totalAmount.toLocaleString("en-IN")}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
