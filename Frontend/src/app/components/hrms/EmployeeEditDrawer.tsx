import { PdfView } from "../ui/pdf-view";
import { useOfficeShift } from "../../hooks/useOfficeShift";
import { useEffect, useState } from "react";
import { FileText, Loader2 } from "lucide-react";

import { ResizableDrawer } from "../ui/resizable-drawer";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Button } from "../ui/button";
import { DatePicker } from "../ui/date-picker";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";

import { notify } from "../ui/notify";
import { getEmployeeByEmpNo, updateEmployee, getEmployeeFilterOptions, EmployeeData } from "../../services/adminApi";
import { request, API_BASE, refreshOnce } from "../../services/apiClient";
import { EmployeeDocumentsPanel } from "./EmployeeDocumentsPanel";
import { ManagerSelect } from "./ManagerSelect";
import { CompanyNumberField } from "./CompanyNumberField";
import { usePeople, GENDER_LABEL, levelOf, suggestManager } from "../../utils/reportingManager";
import { DepartmentMultiSelect } from "./DepartmentMultiSelect";
import { getCurrentUser, canEditArea } from "../../utils/auth";

const rupee = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

/**
 * The full employee record in a right drawer, editable. The Salary tab
 * carries the annual-CTC input and the live monthly breakdown (this used to
 * be a separate pop-up). Same drawer mechanics as the Tasks drawer.
 */
export function EmployeeEditDrawer({
  empNo,
  open,
  onClose,
  onSaved,
}: {
  empNo: string | null;
  open: boolean;
  onClose: () => void;
  onSaved?: (empNo: string, patch: Partial<EmployeeData>) => void;
}) {
  const [data, setData] = useState<Partial<EmployeeData>>({});
  const shift = useOfficeShift();
  const { people } = usePeople(open);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ctcInput, setCtcInput] = useState("");
  // An old pay grade ("B") is shown as a level but not saved back unless HR picks a level, so it never changes a login by accident.
  const [legacyGrade, setLegacyGrade] = useState<{ shown: string } | null>(null);

  useEffect(() => {
    if (!open || !empNo) return;
    let cancelled = false;
    getEmployeeByEmpNo(empNo)
      .then((r) => r)
      .catch(() => null)
      .then((emp) => {
        if (cancelled) return;
        if (emp) {
          const rec = (emp as { data?: EmployeeData }).data ?? (emp as EmployeeData);
          // Only three levels exist. An old pay grade (such as "B") counts as Junior, and shows as Junior.
          const lv = levelOf(rec.grade);
          const grade = lv === "SENIOR" ? "Senior Management" : lv === "MANAGER" ? "Manager" : "Junior";
          const deps = rec.departments?.length ? rec.departments : rec.department ? [rec.department] : [];
          setLegacyGrade(["Junior", "Manager", "Senior Management"].includes(String(rec.grade)) ? null : { shown: grade });
          setData({ ...rec, grade, departments: deps });
          setCtcInput(String(rec.ctcPA ?? ""));
          setError(null);
        } else {
          setError("Could not load this employee.");
        }
        setLoadedFor(empNo);
      });
    return () => {
      cancelled = true;
    };
  }, [open, empNo]);

  const [deptOptions, setDeptOptions] = useState<string[]>(DEPARTMENT_OPTIONS);
  useEffect(() => {
    if (!open) return;
    getEmployeeFilterOptions().then((r) => setDeptOptions([...new Set([...DEPARTMENT_OPTIONS, ...(r.data?.departments ?? [])])])).catch(() => undefined);
  }, [open]);
  const loading = open && !!empNo && loadedFor !== empNo && !error;
  const set = (field: keyof EmployeeData, value: string) => setData((p) => ({ ...p, [field]: value }));

  // The CTC figures come from the server, from the same calculation payroll uses, so what is shown is what is paid.
  type Calc = { basis: "SAME_SHAPE" | "STANDARD_SPLIT"; monthly: Record<string, number> };
  const [calc, setCalc] = useState<Calc | null>(null);
  const [calcError, setCalcError] = useState<string | null>(null);
  const [payslipUrl, setPayslipUrl] = useState<string | null>(null);
  const [payslipBusy, setPayslipBusy] = useState(false);
  useEffect(() => {
    const ctc = Number(ctcInput.replace(/[^\d.]/g, ""));
    if (!open || !empNo || !(ctc > 0)) { setCalc(null); setCalcError(null); return; }
    let alive = true;
    const t = setTimeout(() => {
      request<{ success: boolean; basis: Calc["basis"]; monthly: Calc["monthly"]; message?: string }>(`/payroll-calc/structure-preview`, { method: "POST", body: JSON.stringify({ empNo, ctc }) })
        .then((r) => { if (!alive) return; if (r.success) { setCalc({ basis: r.basis, monthly: r.monthly }); setCalcError(null); } else { setCalc(null); setCalcError(r.message || "Could not work this out."); } })
        .catch((e) => { if (alive) { setCalc(null); setCalcError(e?.message || "Could not work this out."); } });
    }, 350);
    return () => { alive = false; clearTimeout(t); };
  }, [ctcInput, open, empNo]);

  const closePayslip = () => { if (payslipUrl) URL.revokeObjectURL(payslipUrl); setPayslipUrl(null); };
  const previewPayslip = async () => {
    const ctc = Number(ctcInput.replace(/[^\d.]/g, ""));
    if (!empNo || !(ctc > 0)) return;
    setPayslipBusy(true);
    try {
      const send = () => fetch(`${API_BASE}/payroll-calc/sample-payslip`, { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ empNo, ctc }) });
      let r = await send();
      if (r.status === 401 && (await refreshOnce())) r = await send();
      if (!r.ok) { notify.error((await r.json().catch(() => ({})))?.message || "Could not draw the payslip."); return; }
      closePayslip();
      setPayslipUrl(URL.createObjectURL(await r.blob()));
    } catch { notify.error("Could not draw the payslip."); }
    finally { setPayslipBusy(false); }
  };

  const m = calc?.monthly ?? {};
  const totalDed = m.totalDeductions ?? 0;

  const handleSave = async () => {
    if (!empNo) return;
    setSaving(true);
    setError(null);
    try {
      // The CTC is saved as typed; payroll recalculates from it on the server. The old derived breakdown is no longer stored.
      const { ctcBreakdown: _stale, ...rest } = data as Partial<EmployeeData> & { ctcBreakdown?: unknown };
      if (legacyGrade && rest.grade === legacyGrade.shown) delete (rest as { grade?: string }).grade;
      const patch: Partial<EmployeeData> = ctcInput.trim() && canEditArea(getCurrentUser(), "payroll") ? { ...rest, ctcPA: ctcInput.trim() } : rest;
      await updateEmployee(empNo, patch);
      notify.success("Employee record updated.");
      onSaved?.(empNo, patch);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save.");
    } finally {
      setSaving(false);
    }
  };


  return (
    <>
    <ResizableDrawer
      open={open}
      onClose={onClose}
      title={data.name || empNo || "Employee"}
      subtitle={empNo ? `${empNo}${data.designation ? ` · ${data.designation}` : ""}` : undefined}
      size="regular"
    >
      <div className="flex min-h-full flex-col">
        {loading ? (
          <div className="flex flex-1 items-center justify-center py-16 text-caption text-muted-foreground">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading record...
          </div>
        ) : (data as any).limitedView ? (
          <div className="flex-1 space-y-5 p-5">
            <p className="rounded-field bg-muted px-3 py-2 text-caption text-muted-foreground">
              View only. As a department head you can see the ordinary details and the emergency contact. Personal and financial details are visible to HR only.
            </p>
            <section>
              <h3 className="text-body font-semibold border-b border-border pb-2 mb-3">Details</h3>
              <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-body">
                {([
                  ["Name", data.name],
                  ["Employee no.", data.EMPNO || empNo],
                  ["Designation", data.designation],
                  ["Department", data.department],
                  ["Joined", data.dateOfJoining ? new Date(String(data.dateOfJoining)).toLocaleDateString("en-GB") : null],
                  ["Status", data.status],
                  ["Employment", (data as any).employmentType],
                ] as [string, unknown][]).map(([k, v]) => (
                  <div key={k}><dt className="text-caption text-muted-foreground">{k}</dt><dd className="text-foreground font-medium">{v ? String(v) : "-"}</dd></div>
                ))}
              </dl>
            </section>
            <section>
              <h3 className="text-body font-semibold border-b border-border pb-2 mb-3">In an emergency</h3>
              <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-body">
                {([
                  ["Their mobile", (data as any).presentMobile],
                  ["Blood group", (data as any).bloodGroup],
                  ["Emergency contact", (data as any).emergencyContactPerson],
                  ["Emergency contact mobile", (data as any).emergencyMobile],
                ] as [string, unknown][]).map(([k, v]) => (
                  <div key={k}><dt className="text-caption text-muted-foreground">{k}</dt><dd className="text-foreground font-medium">{v ? String(v) : "-"}</dd></div>
                ))}
              </dl>
            </section>
          </div>
        ) : (
          <>
            <div className="flex-1 space-y-6 p-5">
              {error && <div className="rounded-field bg-crit-soft px-3 py-2 text-caption text-crit">{error}</div>}

              <div className="space-y-8">
                
                <section>
                  <h3 className="text-body font-semibold border-b border-border pb-2 mb-4">Personal Information</h3>
                  <div className="grid grid-cols-2 gap-4">
                    <Field label="Name" value={data.name} onChange={(v) => set("name", v)} />
                    <div>
                      <Label className="text-label">Date of Birth</Label>
                      <DatePicker value={data.dateOfBirth?.split("T")[0] || null} onChange={(v) => set("dateOfBirth", v ?? "")} className="w-full" />
                    </div>
                    <div>
                      <Label className="text-label">Gender</Label>
                      <Select value={(data as any).gender || undefined} onValueChange={(v) => setData((p) => ({ ...p, gender: v } as any))}>
                        <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                        <SelectContent>
                          {Object.entries(GENDER_LABEL).map(([v, label]) => <SelectItem key={v} value={v}>{label}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <SelectField label="Marital Status" value={data.maritalStatus} options={MARITAL_OPTIONS} onChange={(v) => set("maritalStatus", v)} />
                    <Field label="Nationality" value={data.nationality} onChange={(v) => set("nationality", v)} />
                    <SelectField label="Blood Group" value={data.bloodGroup} options={BLOOD_OPTIONS} onChange={(v) => set("bloodGroup", v)} />
                  </div>
                </section>

                <section>
                  <h3 className="text-body font-semibold border-b border-border pb-2 mb-4">Employment</h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label className="text-label">EMPNO</Label>
                      <Input value={data.EMPNO || empNo || ""} disabled />
                    </div>
                    <Field label="Designation" value={data.designation} onChange={(v) => set("designation", v)} />
                    <div>
                      <Label className="text-label">Departments</Label>
                      <DepartmentMultiSelect
                        value={data.departments ?? []}
                        options={deptOptions}
                        onChange={(deps) => setData((p) => {
                          const next: any = { ...p, departments: deps, department: deps[0] ?? "" };
                          // A new department hands the person to that department's head (saving does the same on the server).
                          const s = deps.length ? suggestManager({ empNo: empNo ?? undefined, department: deps[0], level: people.find((x) => x.empNo === empNo)?.level ?? p.grade }, people) : null;
                          if (s && deps.join("|") !== (p.departments ?? []).join("|")) { next.reportingManagerId = s.empNo; next.reportingManagerIds = [s.empNo]; }
                          return next;
                        })}
                      />
                    </div>
                    <SelectField label="Level" value={data.grade} options={LEVEL_OPTIONS} onChange={(v) => set("grade", v)} />
                    <div>
                      <Label className="text-label">Reporting Manager</Label>
                      {loadedFor === empNo && (
                        <ManagerSelect
                          key={empNo}
                          empNo={empNo ?? undefined}
                          department={data.department}
                          level={data.grade}
                          note={(data as any).reportingManagerId ? null : data.reportingManager}
                          value={(data as any).reportingManagerId ?? ""}
                          onChange={(v) => setData((p) => ({ ...p, reportingManagerId: v, ...(v ? {} : { reportingManager: "" }) } as any))}
                          values={((data as any).reportingManagerIds?.length ? (data as any).reportingManagerIds : (data as any).reportingManagerId ? [(data as any).reportingManagerId] : []) as string[]}
                          onChangeMany={(ids) => setData((p) => ({ ...p, reportingManagerIds: ids, reportingManagerId: ids[0] ?? "", ...(ids.length ? {} : { reportingManager: "" }) } as any))}
                          people={people}
                        />
                      )}
                    </div>
                    <div>
                      <Label className="text-label">Work Mode</Label>
                      <Select value={data.workMode ?? "OFFICE"} onValueChange={(v) => setData((p) => ({ ...p, workMode: v as EmployeeData["workMode"] }))}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="OFFICE">Office</SelectItem>
                          <SelectItem value="ONSITE">Onsite</SelectItem>
                          <SelectItem value="REMOTE">Remote</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label className="text-label">Shift Category / Class</Label>
                      <Select
                        value={data.employeeClass ?? "OFFICE_STAFF"}
                        onValueChange={(v) => setData((p) => ({ ...p, employeeClass: v }))}
                      >
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="OFFICE_STAFF">Office Staff ({shift.start} - {shift.end})</SelectItem>
                          <SelectItem value="OPERATOR">Operator (2 Shifts: 08:00-20:00 / 20:00-08:00)</SelectItem>
                          <SelectItem value="HOUSEKEEPING">Housekeeping (08:00 - 16:00)</SelectItem>
                          <SelectItem value="CUSTOM">Custom (HR sets the timing)</SelectItem>
                        </SelectContent>
                      </Select>
                      {data.employeeClass === "CUSTOM" && (
                        <div className="mt-2 flex items-center gap-2">
                          <Input type="time" value={(data as any).customShiftStart ?? ""} onChange={(e) => setData((p) => ({ ...p, customShiftStart: e.target.value } as any))} className="w-32" />
                          <span className="text-caption text-muted-foreground">to</span>
                          <Input type="time" value={(data as any).customShiftEnd ?? ""} onChange={(e) => setData((p) => ({ ...p, customShiftEnd: e.target.value } as any))} className="w-32" />
                        </div>
                      )}
                      <label className="mt-3 flex items-start gap-2 text-caption text-foreground">
                        <input
                          type="checkbox"
                          className="mt-0.5"
                          checked={(data as any).shiftPattern === "DOUBLE"}
                          onChange={(e) => setData((p) => ({ ...p, shiftPattern: e.target.checked ? "DOUBLE" : "SINGLE" } as any))}
                        />
                        <span>
                          Works a full day (day shift then night shift, 24 hours).
                        </span>
                      </label>
                      {(data as any).employmentType === "CONTRACTOR_LABOR" && (
                        <div className="mt-3">
                          <Label className="text-label">Hourly rate (INR per hour)</Label>
                          <Input
                            inputMode="decimal"
                            value={(data as any).hourlyRate ?? ""}
                            onChange={(e) => setData((p) => ({ ...p, hourlyRate: e.target.value === "" ? null : Number(e.target.value) } as any))}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                </section>

                <section>
                  <h3 className="text-body font-semibold border-b border-border pb-2 mb-4">Contact</h3>
                  <div className="grid grid-cols-2 gap-4">
                    <Field label="Present Address" value={data.presentAddress} onChange={(v) => set("presentAddress", v)} className="col-span-2" />
                    <Field label="Permanent Address" value={data.permanentAddress} onChange={(v) => set("permanentAddress", v)} className="col-span-2" />
                    <Field label="Personal mobile (signs in with this)" value={data.presentMobile} onChange={(v) => set("presentMobile", v)} />
                    <CompanyNumberField number={(data as any).companyMobile} use={(data as any).useCompanyMobile} onChange={(n) => setData((p) => ({ ...p, ...n } as any))} />
                    <div>
                      <Field label="Personal email (payslips are sent here)" value={data.presentEmail} onChange={(v) => set("presentEmail", v.trim())} />
                    </div>
                    <Field label="Emergency Contact" value={data.emergencyContactPerson} onChange={(v) => set("emergencyContactPerson", v)} />
                    <Field label="Emergency Mobile" value={data.emergencyMobile} onChange={(v) => set("emergencyMobile", v)} />
                  </div>
                </section>

                <section>
                  <h3 className="text-body font-semibold border-b border-border pb-2 mb-4">Statutory</h3>
                  <div className="grid grid-cols-2 gap-4">
                    <Field label="PAN" value={data.panNo} onChange={(v) => set("panNo", v)} />
                    <Field label="Aadhaar" value={data.aadhaar} onChange={(v) => set("aadhaar", v)} />
                    <Field label="Bank Name" value={data.bankName} onChange={(v) => set("bankName", v)} />
                    <Field label="Bank Account" value={data.bankAccountNumber} onChange={(v) => set("bankAccountNumber", v)} />
                    <Field label="IFSC" value={data.bankIfscCode} onChange={(v) => set("bankIfscCode", v)} />
                    <Field label="UAN" value={data.uanNumber} onChange={(v) => set("uanNumber", v)} />
                    <Field label="Passport No" value={data.passportNo} onChange={(v) => set("passportNo", v)} />
                  </div>
                </section>

                {canEditArea(getCurrentUser(), "payroll") && (
                <section>
                  <h3 className="text-body font-semibold border-b border-border pb-2 mb-4">Salary</h3>
                  <div className="space-y-5">
                    <div className="flex flex-wrap items-end justify-between gap-3">
                      <div className="flex-1 min-w-[220px]">
                        <Label className="text-label">Annual CTC (in ₹)</Label>
                        <div className="relative">
                          <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-body font-semibold text-muted-foreground">₹</span>
                          <Input
                            type="number"
                            value={ctcInput}
                            onChange={(e) => setCtcInput(e.target.value)}
                            placeholder="e.g. 600000"
                            className="pl-8 font-semibold"
                          />
                        </div>
                        <p className="mt-1 text-caption text-muted-foreground">
                          {calcError ? <span className="text-crit">{calcError}</span> : calc?.basis === "SAME_SHAPE" ? "Worked out the way payroll pays this person: their salary structure at this CTC, with PF and ESI from Policy Configuration. Saved with the record." : "No salary structure yet: the standard split of this CTC, with PF and ESI from Policy Configuration."}
                        </p>
                      </div>
                      <Button size="sm" variant="secondary" onClick={previewPayslip} disabled={!calc || payslipBusy}>
                        {payslipBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileText className="h-3.5 w-3.5" />} Preview monthly payslip
                      </Button>
                    </div>

                    <div className="grid grid-cols-3 gap-3">
                      <div className="rounded-field border border-good/20 bg-good-soft p-3 text-center">
                        <div className="text-caption font-semibold text-good">Gross Monthly</div>
                        <div className="mt-0.5 text-section font-semibold text-good">{rupee(m.gross || 0)}</div>
                      </div>
                      <div className="rounded-field border border-crit/20 bg-crit-soft p-3 text-center">
                        <div className="text-caption font-semibold text-crit">Monthly Deductions</div>
                        <div className="mt-0.5 text-section font-semibold text-crit">{rupee(totalDed)}</div>
                      </div>
                      <div className="rounded-field border border-primary/20 bg-primary/5 p-3 text-center">
                        <div className="text-caption font-semibold text-primary">Net Take-Home</div>
                        <div className="mt-0.5 text-section font-semibold text-primary">{rupee(m.net || 0)}</div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 @lg:grid-cols-2">
                      <div className="overflow-hidden rounded-field border border-border">
                        <div className="flex justify-between border-b bg-muted px-3 py-2 text-caption font-semibold text-foreground">
                          <span>Monthly Earnings</span><span>Amount (₹)</span>
                        </div>
                        <div className="divide-y divide-border text-caption">
                          <BreakRow label="Basic Salary" value={m.basic} />
                          <BreakRow label="House Rent Allowance (HRA)" value={m.hra} />
                          <BreakRow label="Conveyance Allowance" value={m.conveyance} />
                          <BreakRow label="Medical Allowance" value={m.medical} />
                          <BreakRow label="Special / Flexi Allowance" value={m.flexi} />
                          <div className="flex justify-between border-t bg-good-soft/50 px-3 py-2 font-semibold text-good">
                            <span>Gross Monthly Salary</span><span>{rupee(m.gross || 0)}</span>
                          </div>
                        </div>
                      </div>
                      <div className="overflow-hidden rounded-field border border-border">
                        <div className="flex justify-between border-b bg-muted px-3 py-2 text-caption font-semibold text-foreground">
                          <span>Monthly Deductions</span><span>Amount (₹)</span>
                        </div>
                        <div className="divide-y divide-border text-caption">
                          <BreakRow label="Employee PF" value={m.pf} tone="crit" />
                          <BreakRow label="Professional Tax (PT)" value={m.pt} tone="crit" />
                          <BreakRow label="Employee ESI" value={m.esi} tone="crit" />
                          <BreakRow label="Income Tax / TDS" value={m.tds} tone="crit" />
                          <div className="flex justify-between px-3 py-1.5 italic text-muted-foreground/70">
                            <span>Employer PF Contribution</span><span>{rupee(m.pfEmployer || 0)}</span>
                          </div>
                          <div className="flex justify-between border-t bg-crit-soft/50 px-3 py-2 font-semibold text-crit">
                            <span>Total Monthly Deductions</span><span>{rupee(totalDed)}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </section>
                )}

                <section>
                  <h3 className="text-body font-semibold border-b border-border pb-2 mb-4">Documents</h3>
                  <EmployeeDocumentsPanel empNo={empNo} />
                </section>
              </div>
            </div>

            <div className="sticky bottom-0 flex justify-end gap-2 border-t border-border bg-card px-5 py-3">
              <Button variant="outline" onClick={onClose}>Cancel</Button>
              <Button write onClick={handleSave} disabled={saving || !!error}>
                {saving ? "Saving..." : "Save changes"}
              </Button>
            </div>
          </>
        )}
      </div>
    </ResizableDrawer>
    <ResizableDrawer open={!!payslipUrl} onClose={closePayslip} title="Sample payslip" subtitle="A full month with no loss of pay" size="wide">
      {payslipUrl && <PdfView url={payslipUrl} title="Sample payslip" />}
    </ResizableDrawer>
    </>
  );
}

function Field({
  label,
  value,
  onChange,
  className,
}: {
  label: string;
  value?: string | null;
  onChange: (v: string) => void;
  className?: string;
}) {
  return (
    <div className={className}>
      <Label className="text-label">{label}</Label>
      <Input value={value || ""} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

function BreakRow({ label, value, tone }: { label: string; value?: number; tone?: "crit" }) {
  return (
    <div className="flex justify-between px-3 py-1.5">
      <span>{label}</span>
      <span className={`font-semibold ${tone === "crit" ? "text-crit" : ""}`}>{rupee(value || 0)}</span>
    </div>
  );
}

const MARITAL_OPTIONS = ["Single", "Married", "Divorced", "Widowed"];
const BLOOD_OPTIONS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
const LEVEL_OPTIONS = ["Junior", "Manager", "Senior Management"];
const DEPARTMENT_OPTIONS = ["Admin", "Housekeeping", "Lab", "Laser", "Machine Shop", "Quality", "Store"];

/** A field with a fixed list of choices. A stored value that is not in the list stays selectable. */
function SelectField({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value?: string | null;
  options: string[];
  onChange: (v: string) => void;
}) {
  const list = value && !options.includes(value) ? [value, ...options] : options;
  return (
    <div>
      <Label className="text-label">{label}</Label>
      <Select value={value || undefined} onValueChange={onChange}>
        <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
        <SelectContent>
          {list.map((o) => (
            <SelectItem key={o} value={o}>{o}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
