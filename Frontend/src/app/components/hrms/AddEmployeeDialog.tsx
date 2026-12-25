import { sanitize } from "../../utils/fieldKinds";
import { DepartmentMultiSelect } from "./DepartmentMultiSelect";
import { CompanyNumberField } from "./CompanyNumberField";
import { useOfficeShift } from "../../hooks/useOfficeShift";
import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "../ui/dialog";
import { useIsMobile } from "../ui/use-mobile";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Checkbox } from "../ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { notify } from "../ui/notify";
import { Combobox } from "../ui/combobox";
import { DEFAULT_NATIONALITY, NATIONALITIES } from "../../config/nationalities";
import { createEmployeeManually, getNextEmployeeNumber, getEmployeeFilterOptions } from "../../services/adminApi";
import { ManagerSelect } from "./ManagerSelect";
import { usePeople } from "../../utils/reportingManager";

interface Props {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
  departments: string[];
  companies: { value: string; label: string }[];
  /** Pre-fill, e.g. from a device punch with no employee behind it. */
  initial?: { name?: string; biometricCode?: string };
}

const EMPTY = {
  nationality: DEFAULT_NATIONALITY, name: "", biometricCode: "", EMPNO: "", gender: "", dateOfBirth: "", presentMobile: "", companyMobile: "", useCompanyMobile: false, presentEmail: "",
  department: "", designation: "", dateOfJoining: "", employmentType: "PERMANENT", workMode: "OFFICE",
  employeeClass: "OFFICE_STAFF", customShiftStart: "", customShiftEnd: "", reportingManagerId: "", company: "sukhakarta",
  panNo: "", aadhaar: "", uanNumber: "", bankName: "", bankAccountNumber: "", bankIfscCode: "", ctcPA: "", monthlyRate: "", hourlyRate: "",
  overtimeEligible: false, overtimeThresholdHours: "",
  createLogin: false, level: "JUNIOR", loginEmail: "",
};

const titleCase = (s: string) => s.replace(/\s+/g, " ").trimStart().split(" ").map((w) => (/[A-Z]/.test(w) || !w ? w : w[0].toUpperCase() + w.slice(1))).join(" ");

function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <div>
      <Label className="text-caption mb-1 block">{label}</Label>
      {children}
      {hint && <div className="text-caption text-muted-foreground mt-0.5">{hint}</div>}
    </div>
  );
}

/** On a phone the parts that can be filled in later stay closed until asked for. */
function Section({ title, fold, children }: { title: string; fold?: boolean; children: React.ReactNode }) {
  const phone = useIsMobile();
  if (fold && phone) {
    return (
      <details className="rounded-card border border-border">
        <summary className="flex min-h-12 cursor-pointer items-center px-3 text-label font-semibold text-foreground">{title}</summary>
        <div className="grid grid-cols-1 gap-3 border-t border-border p-3">{children}</div>
      </details>
    );
  }
  return (
    <div className="space-y-3">
      <div className="text-label font-semibold text-foreground border-b border-border pb-1">{title}</div>
      <div className="grid grid-cols-1 @md:grid-cols-2 gap-3">{children}</div>
    </div>
  );
}

export default function AddEmployeeDialog({ open, onClose, onCreated, departments, companies, initial }: Props) {
  const shift = useOfficeShift();
  const { people } = usePeople(open);
  const [f, setF] = useState(EMPTY);
  const [nextEmpno, setNextEmpno] = useState("");
  const [designations, setDesignations] = useState<{ value: string }[]>([]);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<{ message: string; login: { email: string; role: string; tempPassword: string } | null } | null>(null);

  useEffect(() => {
    if (!open) return;
    setF({ ...EMPTY, ...(initial ?? {}) });
    setDepts((initial as { department?: string } | undefined)?.department ? [String((initial as { department?: string }).department)] : []);
    setResult(null);
    getNextEmployeeNumber().then((r) => setNextEmpno(r.data?.empno ?? "")).catch(() => setNextEmpno(""));
    getEmployeeFilterOptions().then((r) => setDesignations((r.data?.designations ?? []).map((value) => ({ value })))).catch(() => undefined);
  }, [open]);

  const set = (k: keyof typeof EMPTY, v: string | boolean) => setF((p) => ({ ...p, [k]: v }));
  const [depts, setDepts] = useState<string[]>([]);
  const chooseDepts = (d: string[]) => { setDepts(d); setF((p) => ({ ...p, department: d[0] ?? "" })); };

  const submit = async () => {
    if (!f.name.trim()) return notify.error("Enter the employee's name.");
    if (!f.biometricCode.trim()) return notify.error("Enter the biometric code.");
    if (!f.gender) return notify.error("Choose the gender.");
    if (f.presentMobile.replace(/\D/g, "").length !== 10) return notify.error("Enter the 10-digit personal mobile number.");
    if (!f.department.trim()) return notify.error("Choose or type a department.");
    if (!f.designation.trim()) return notify.error("Choose or type a designation.");
    if (!f.dateOfJoining) return notify.error("Enter the date of joining.");
    if (f.aadhaar.replace(/\D/g, "").length !== 12) return notify.error("Enter the 12-digit Aadhaar number.");
    if (f.overtimeEligible && !Number(f.overtimeThresholdHours)) return notify.error("Enter the hours after which overtime starts.");
    setSaving(true);
    try {
      const body: Record<string, unknown> = { ...f, designation: titleCase(f.designation), departments: depts, department: depts[0] ?? f.department };
      delete body.EMPNO; // the number is fixed by the system
      if (f.company.startsWith("contractor:") || f.employmentType === "CONTRACTOR_LABOR") {
        body.employmentType = "CONTRACTOR_LABOR";
      }
      delete body.company;
      delete body.createLogin;
      if (f.company.startsWith("contractor:")) body.contractorId = f.company.slice("contractor:".length);
      body.grade = f.level;
      if (!f.createLogin) delete body.level;
      const res = await createEmployeeManually(body);
      notify.success(res.message);
      setResult({ message: res.message, login: res.login });
      onCreated();
    } catch (e: any) {
      notify.error(e?.message ?? "We couldn't add the employee just now. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-[760px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add employee</DialogTitle>
        </DialogHeader>

        {result ? (
          <div className="space-y-3 py-2">
            <div className="rounded-field border border-border bg-muted/30 p-3 text-body">{result.message}</div>
            {result.login && (
              <div className="rounded-field border border-amber-300 bg-amber-50 p-3 text-body space-y-1">
                <div className="font-semibold">Login created ({result.login.role.toLowerCase()})</div>
                <div>Email: <span className="font-mono">{result.login.email}</span></div>
                <div>Temporary password: <span className="font-mono">{result.login.tempPassword}</span></div>
                <div className="text-caption text-muted-foreground">Shown once. Hand it over now.</div>
              </div>
            )}
            <DialogFooter>
              <Button onClick={onClose}>Done</Button>
            </DialogFooter>
          </div>
        ) : (
          <div className="space-y-5 py-1">
            <Section title="Who">
              <Field label="Full name *">
                <Input value={f.name} onChange={(e) => set("name", sanitize("name", e.target.value))} />
              </Field>
              <Field label="Biometric code (PIN on the device) *">
                <Input value={f.biometricCode} onChange={(e) => set("biometricCode", e.target.value)} placeholder="e.g. 46" inputMode="numeric" readOnly={!!initial?.biometricCode} disabled={!!initial?.biometricCode} />
              </Field>
              <Field label="Employee number" hint="Set by the system.">
                <Input value={f.biometricCode && /^\d+$/.test(f.biometricCode) ? `EMP${f.biometricCode.padStart(3, "0")}` : nextEmpno} readOnly disabled />
              </Field>
              <Field label="Gender *">
                <Select value={f.gender || undefined} onValueChange={(v) => set("gender", v)}>
                  <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="MALE">Male</SelectItem>
                    <SelectItem value="FEMALE">Female</SelectItem>
                    <SelectItem value="OTHER">Other</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Nationality"><Combobox value={f.nationality} options={NATIONALITIES} allowCreate onChange={(v) => set("nationality", v)} /></Field>
              <Field label="Date of birth"><Input type="date" value={f.dateOfBirth} onChange={(e) => set("dateOfBirth", e.target.value)} /></Field>
              <Field label="Personal mobile * (signs in with this)"><Input value={f.presentMobile} inputMode="tel" onChange={(e) => set("presentMobile", sanitize("phone10", e.target.value))} /></Field>
              <CompanyNumberField number={f.companyMobile} use={f.useCompanyMobile} onChange={(n) => setF((p) => ({ ...p, ...n }))} />
              <Field label="Personal email"><Input type="email" value={f.presentEmail} onChange={(e) => set("presentEmail", e.target.value)} /></Field>
            </Section>

            <Section title="Job">
              <Field label="Departments *">
                <DepartmentMultiSelect value={depts} options={departments} onChange={chooseDepts} />
              </Field>
              <Field label="Designation *"><Combobox value={f.designation} options={designations} allowCreate placeholder="Choose or type a designation" searchPlaceholder="Search, or type a new one" onChange={(v) => set("designation", titleCase(v))} /></Field>
              <Field label="Date of joining *"><Input type="date" value={f.dateOfJoining} onChange={(e) => set("dateOfJoining", e.target.value)} /></Field>
              <Field label="Company *">
                <Select value={f.company} onValueChange={(v) => set("company", v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {companies.map((c) => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Employment type *">
                <Select value={f.employmentType} onValueChange={(v) => set("employmentType", v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="PERMANENT">Permanent</SelectItem>
                    <SelectItem value="PROBATION">Probation / Trainee</SelectItem>
                    <SelectItem value="INTERN">Intern</SelectItem>
                    <SelectItem value="APPRENTICE">Apprentice</SelectItem>
                    <SelectItem value="CONTRACT">Contract</SelectItem>
                    <SelectItem value="FIXED_TERM">Fixed-term</SelectItem>
                    <SelectItem value="TRAINEE">Trainee</SelectItem>
                    <SelectItem value="CONTRACTOR_LABOR">Contractor labour</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Shift class *">
                <Select value={f.employeeClass} onValueChange={(v) => set("employeeClass", v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="OFFICE_STAFF">Office staff ({shift.start} - {shift.end})</SelectItem>
                    <SelectItem value="OPERATOR">Operator (day / night shift)</SelectItem>
                    <SelectItem value="HOUSEKEEPING">Housekeeping (08:00 - 16:00)</SelectItem>
                    <SelectItem value="CUSTOM">Custom (set the timing)</SelectItem>
                  </SelectContent>
                </Select>
                {f.employeeClass === "CUSTOM" && (
                  <div className="mt-2 flex items-center gap-2">
                    <Input type="time" value={(f as any).customShiftStart} onChange={(e) => set("customShiftStart" as any, e.target.value)} className="w-32" />
                    <span className="text-caption text-muted-foreground">to</span>
                    <Input type="time" value={(f as any).customShiftEnd} onChange={(e) => set("customShiftEnd" as any, e.target.value)} className="w-32" />
                  </div>
                )}
              </Field>
              <Field label="Works at *">
                <Select value={f.workMode} onValueChange={(v) => set("workMode", v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="OFFICE">Office (uses the device)</SelectItem>
                    <SelectItem value="ONSITE">Project site</SelectItem>
                    <SelectItem value="REMOTE">Remote</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Reporting manager">
                {open && <ManagerSelect department={f.department} level={f.level} value={f.reportingManagerId} onChange={(v) => set("reportingManagerId", v)} people={people} />}
              </Field>
            </Section>

            <Section title="Pay and statutory" fold={!(f.company.startsWith("contractor:") || f.employmentType === "CONTRACTOR_LABOR")}>
              {f.company.startsWith("contractor:") || f.employmentType === "CONTRACTOR_LABOR" ? (
                <Field label="Monthly pay rate (INR) *">
                  <Input inputMode="numeric" value={f.monthlyRate} onChange={(e) => set("monthlyRate", e.target.value)} />
                </Field>
              ) : null}
              {f.company.startsWith("contractor:") || f.employmentType === "CONTRACTOR_LABOR" ? (
                <Field label="Hourly rate (INR per hour)">
                  <Input inputMode="decimal" value={f.hourlyRate} onChange={(e) => set("hourlyRate", e.target.value)} />
                </Field>
              ) : null}
              {f.company.startsWith("contractor:") || f.employmentType === "CONTRACTOR_LABOR" ? null : (
                <Field label="Annual CTC (INR)"><Input inputMode="numeric" value={f.ctcPA} onChange={(e) => set("ctcPA", e.target.value)} /></Field>
              )}
              <Field label="PAN"><Input value={f.panNo} onChange={(e) => set("panNo", sanitize("pan", e.target.value))} /></Field>
              <Field label="Aadhaar *"><Input value={f.aadhaar} inputMode="numeric" onChange={(e) => set("aadhaar", sanitize("digits12", e.target.value))} /></Field>
              <Field label="UAN (PF)"><Input value={f.uanNumber} inputMode="numeric" onChange={(e) => set("uanNumber", sanitize("digits12", e.target.value))} /></Field>
              <Field label="Bank name"><Input value={f.bankName} onChange={(e) => set("bankName", e.target.value)} /></Field>
              <Field label="Bank account number"><Input value={f.bankAccountNumber} inputMode="numeric" onChange={(e) => set("bankAccountNumber", sanitize("bankAccount", e.target.value))} /></Field>
              <Field label="IFSC"><Input value={f.bankIfscCode} onChange={(e) => set("bankIfscCode", sanitize("ifsc", e.target.value))} /></Field>
            </Section>

            <Section title="Overtime" fold>
              <div className="@md:col-span-2 flex items-center gap-2">
                <Checkbox id="add-emp-ot" checked={f.overtimeEligible} onCheckedChange={(c) => set("overtimeEligible", c === true)} />
                <label htmlFor="add-emp-ot" className="text-body cursor-pointer">Paid overtime for this person</label>
              </div>
              {f.overtimeEligible && (
                <Field label="Overtime starts after (hours a day)" hint="For example 12 or 10.">
                  <Input inputMode="decimal" value={f.overtimeThresholdHours} onChange={(e) => set("overtimeThresholdHours", e.target.value)} />
                </Field>
              )}
            </Section>

            <Section title="Login" fold>
              <Field label="Level">
                <Select value={f.level} onValueChange={(v) => set("level", v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="JUNIOR">Junior</SelectItem>
                    <SelectItem value="MANAGER">Manager</SelectItem>
                    <SelectItem value="SENIOR">Senior management</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              <div className="@md:col-span-2 flex items-center gap-2">
                <Checkbox id="add-emp-login" checked={f.createLogin} onCheckedChange={(c) => set("createLogin", c === true)} />
                <label htmlFor="add-emp-login" className="text-body cursor-pointer">Create a login for this person</label>
              </div>
              {f.createLogin && (
                <>
                  <Field label="Login email" hint="Left blank, the company email is generated.">
                    <Input type="email" value={f.loginEmail} onChange={(e) => set("loginEmail", e.target.value)} />
                  </Field>
                </>
              )}
            </Section>

            <DialogFooter>
              <Button variant="ghost" onClick={onClose} disabled={saving}>Cancel</Button>
              <Button onClick={submit} disabled={saving}>{saving ? "Adding..." : "Add employee"}</Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
