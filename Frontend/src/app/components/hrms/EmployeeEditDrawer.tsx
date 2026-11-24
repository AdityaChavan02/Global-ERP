import { useEffect, useState } from "react";
import { FileText, Loader2 } from "lucide-react";

import { ResizableDrawer } from "../ui/resizable-drawer";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Button } from "../ui/button";
import { DatePicker } from "../ui/date-picker";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";

import { notify } from "../ui/notify";
import { getEmployeeByEmpNo, updateEmployee, EmployeeData } from "../../services/adminApi";
import { calculateCTCBreakdown } from "../../utils/ctcCalculator";
import { buildPayslipHtml } from "../../utils/hrDocumentBuilders";
import { downloadHtmlAsPdf } from "../../utils/pdfUtils";
import { EmployeeDocumentsPanel } from "./EmployeeDocumentsPanel";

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
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ctcInput, setCtcInput] = useState("");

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
          setData(rec);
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

  const loading = open && !!empNo && loadedFor !== empNo && !error;
  const set = (field: keyof EmployeeData, value: string) => setData((p) => ({ ...p, [field]: value }));

  const buildPatch = (): Partial<EmployeeData> => {
    const ctc = ctcInput.trim();
    if (!ctc) return data;
    const num = Number(ctc);
    return {
      ...data,
      ctcPA: ctc,
      ctcBreakdown: calculateCTCBreakdown(Number.isNaN(num) ? 0 : num) as unknown as EmployeeData["ctcBreakdown"],
    };
  };

  const handleSave = async () => {
    if (!empNo) return;
    setSaving(true);
    setError(null);
    try {
      const patch = buildPatch();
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

  const previewPayslip = () => {
    const num = Number(ctcInput);
    const breakdown = calculateCTCBreakdown(Number.isNaN(num) ? 0 : num);
    const m = breakdown.monthlyBreakdown || {};
    const now = new Date();
    downloadHtmlAsPdf(
      buildPayslipHtml({
        employeeCode: empNo ?? "",
        employeeName: data.name || "Employee",
        dateOfJoining: (data.employment as { doj?: string }[] | undefined)?.[0]?.doj || "-",
        designation: data.designation || "N/A",
        workingDays: 26,
        lopDays: 0,
        bankName: data.bankName || "-",
        bankAccount: data.bankAccountNumber || "-",
        uan: data.uanNumber || "-",
        pan: data.panNo || "-",
        payMonth: now.toLocaleString("default", { month: "long", year: "numeric" }),
        earnings: [
          { name: "Basic Salary", amount: m.basicSalary || 0, ytd: (m.basicSalary || 0) * 12 },
          { name: "House Rent Allowance (HRA)", amount: m.hra || 0, ytd: (m.hra || 0) * 12 },
          { name: "Conveyance Allowance", amount: m.conveyanceAllowance || 0, ytd: (m.conveyanceAllowance || 0) * 12 },
          { name: "Medical Allowance", amount: m.medicalAllowance || 0, ytd: (m.medicalAllowance || 0) * 12 },
          { name: "Special / Flexi Allowance", amount: m.flexiAllowance || 0, ytd: (m.flexiAllowance || 0) * 12 },
        ],
        deductions: [
          { name: "Provident Fund (EPF)", amount: m.pf || 0, ytd: (m.pf || 0) * 12 },
          { name: "Professional Tax (PT)", amount: m.pt || 0, ytd: (m.pt || 0) * 12 },
          { name: "ESI Contribution", amount: m.esi || 0, ytd: (m.esi || 0) * 12 },
          { name: "TDS / Income Tax", amount: m.tds || 0, ytd: (m.tds || 0) * 12 },
        ],
        employerContributes: [
          { name: "Employer PF Contribution", amount: m.pfEmployer || 0, ytd: (m.pfEmployer || 0) * 12 },
        ],
      }),
      "Payslip.pdf",
    );
  };

  const ctcNum = Number(ctcInput);
  const bd = calculateCTCBreakdown(Number.isNaN(ctcNum) ? 0 : ctcNum);
  const m = bd.monthlyBreakdown || {};
  const totalDed = (m.pf || 0) + (m.pt || 0) + (m.esi || 0) + (m.tds || 0);

  return (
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
                    <SelectField label="Department" value={data.department} options={DEPARTMENT_OPTIONS} onChange={(v) => set("department", v)} />
                    <SelectField label="Level" value={data.grade} options={LEVEL_OPTIONS} onChange={(v) => set("grade", v)} />
                    <Field label="Reporting Manager" value={data.reportingManager} onChange={(v) => set("reportingManager", v)} />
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
                      <p className="mt-1 text-caption text-muted-foreground">Onsite/Remote never punch the office device - attendance treats them differently.</p>
                    </div>
                    <div>
                      <Label className="text-label">Shift Category / Class</Label>
                      <Select
                        value={data.employeeClass ?? "OFFICE_STAFF"}
                        onValueChange={(v) => setData((p) => ({ ...p, employeeClass: v }))}
                      >
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="OFFICE_STAFF">Office Staff (09:30 - 18:30)</SelectItem>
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
                      <p className="mt-1 text-caption text-muted-foreground">Governs shift expectations and punch timing compliance.</p>
                      <label className="mt-3 flex items-start gap-2 text-caption text-foreground">
                        <input
                          type="checkbox"
                          className="mt-0.5"
                          checked={(data as any).shiftPattern === "DOUBLE"}
                          onChange={(e) => setData((p) => ({ ...p, shiftPattern: e.target.checked ? "DOUBLE" : "SINGLE" } as any))}
                        />
                        <span>
                          Works a full day (day shift then night shift, 24 hours).
                          <span className="block text-muted-foreground">They punch twice: in and out for the day shift, then in and out for the night shift. Hours beyond the regular hours are overtime (set in Policy Configuration).</span>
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
                          <p className="mt-1 text-caption text-muted-foreground">This worker own rate for hours beyond the regular 8. Blank uses the monthly rate divided by days and 8 hours.</p>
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
                    <Field label="Mobile" value={data.presentMobile} onChange={(v) => set("presentMobile", v)} />
                    <div>
                      <Field label="Personal email (payslips are sent here)" value={data.presentEmail} onChange={(v) => set("presentEmail", v.trim())} />
                      <p className="mt-1 text-caption text-muted-foreground">Leave blank if the person has no email: their payslip then goes to their department mailbox. Contract workers always use the department mailbox.</p>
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
                          Every monthly earning and statutory deduction is derived below. Saved with the record.
                        </p>
                      </div>
                      <Button size="sm" variant="secondary" onClick={previewPayslip} disabled={!ctcInput.trim()}>
                        <FileText className="h-3.5 w-3.5" /> Preview monthly payslip
                      </Button>
                    </div>

                    <div className="grid grid-cols-3 gap-3">
                      <div className="rounded-field border border-good/20 bg-good-soft p-3 text-center">
                        <div className="text-caption font-semibold text-good">Gross Monthly</div>
                        <div className="mt-0.5 text-section font-semibold text-good">{rupee(m.grossSalary || 0)}</div>
                      </div>
                      <div className="rounded-field border border-crit/20 bg-crit-soft p-3 text-center">
                        <div className="text-caption font-semibold text-crit">Monthly Deductions</div>
                        <div className="mt-0.5 text-section font-semibold text-crit">{rupee(totalDed)}</div>
                      </div>
                      <div className="rounded-field border border-primary/20 bg-primary/5 p-3 text-center">
                        <div className="text-caption font-semibold text-primary">Net Take-Home</div>
                        <div className="mt-0.5 text-section font-semibold text-primary">{rupee(m.netSalary || 0)}</div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      <div className="overflow-hidden rounded-field border border-border">
                        <div className="flex justify-between border-b bg-muted px-3 py-2 text-caption font-semibold text-foreground">
                          <span>Monthly Earnings</span><span>Amount (₹)</span>
                        </div>
                        <div className="divide-y divide-border text-caption">
                          <BreakRow label="Basic Salary (50%)" value={m.basicSalary} />
                          <BreakRow label="House Rent Allowance (HRA)" value={m.hra} />
                          <BreakRow label="Conveyance Allowance" value={m.conveyanceAllowance} />
                          <BreakRow label="Medical Allowance" value={m.medicalAllowance} />
                          <BreakRow label="Special / Flexi Allowance" value={m.flexiAllowance} />
                          <div className="flex justify-between border-t bg-good-soft/50 px-3 py-2 font-semibold text-good">
                            <span>Gross Monthly Salary</span><span>{rupee(m.grossSalary || 0)}</span>
                          </div>
                        </div>
                      </div>
                      <div className="overflow-hidden rounded-field border border-border">
                        <div className="flex justify-between border-b bg-muted px-3 py-2 text-caption font-semibold text-foreground">
                          <span>Monthly Deductions</span><span>Amount (₹)</span>
                        </div>
                        <div className="divide-y divide-border text-caption">
                          <BreakRow label="Employee PF (12%)" value={m.pf} tone="crit" />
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

                <section>
                  <h3 className="text-body font-semibold border-b border-border pb-2 mb-4">Documents</h3>
                  <EmployeeDocumentsPanel empNo={empNo} />
                </section>
              </div>
            </div>

            <div className="sticky bottom-0 flex justify-end gap-2 border-t border-border bg-card px-5 py-3">
              <Button variant="outline" onClick={onClose}>Cancel</Button>
              <Button onClick={handleSave} disabled={saving || !!error}>
                {saving ? "Saving..." : "Save changes"}
              </Button>
            </div>
          </>
        )}
      </div>
    </ResizableDrawer>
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
const DEPARTMENT_OPTIONS = ["Admin", "Housekeeping", "Lab", "Laser Shop", "Machine Shop", "Quality", "Store"];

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
