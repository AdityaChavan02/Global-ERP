import { COMPANY_INFO } from "../../lib/docTemplates/companyInfo";
import { MedicalPolicyEditor } from "../hr/MedicalPolicy";
import { PdfView } from "../ui/pdf-view";
import { useOfficeShift } from "../../hooks/useOfficeShift";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "../ui/avatar";
import { FileText, Loader2, Search, X } from "lucide-react";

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
import { Combobox } from "../ui/combobox";
import { DEFAULT_NATIONALITY, NATIONALITIES } from "../../config/nationalities";
import { DepartmentMultiSelect } from "./DepartmentMultiSelect";
import { AddressFields, type AddressParts, type PlaceOptions } from "./AddressFields";
import { sanitize, problemOf, INPUT_MODE, type Kind } from "../../utils/fieldKinds";
import { getCurrentUser, canEditArea } from "../../utils/auth";

import { askConfirm } from "../ui/confirm-dialog";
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
          const base = withAddressParts({ ...rec, grade, departments: deps });
          baseline.current = JSON.stringify(base);
          const draft = readDraft(empNo);
          if (draft) { setData({ ...base, ...draft.fields }); setDraftAt(draft.at); } else { setData(base); setDraftAt(null); }
          setCtcInput(String(rec.ctcPA ?? ""));
          setError(null);
        } else {
          setError("We couldn't load this employee just now. Please try again in a moment.");
        }
        setLoadedFor(empNo);
      });
    return () => {
      cancelled = true;
    };
  }, [open, empNo]);

  const [places, setPlaces] = useState<PlaceOptions | undefined>(undefined);
  const [draftAt, setDraftAt] = useState<number | null>(null);
  const baseline = useRef("");
  // Field search: type a field name, pick it, and the panel scrolls to it and focuses it.
  const bodyRef = useRef<HTMLDivElement>(null);
  const [fsOpen, setFsOpen] = useState(false);
  const [fq, setFq] = useState("");
  const fieldMatches = fq.trim() ? Array.from(bodyRef.current?.querySelectorAll("label") ?? []).filter((l) => (l.textContent ?? "").toLowerCase().includes(fq.trim().toLowerCase())).slice(0, 8) : [];
  const jumpTo = (l: HTMLLabelElement) => {
    l.scrollIntoView({ block: "center", behavior: "smooth" });
    const el = (l.htmlFor ? document.getElementById(l.htmlFor) : null) ?? l.parentElement?.querySelector<HTMLElement>("input,textarea,select,button[role=combobox]");
    window.setTimeout(() => el?.focus({ preventScroll: true }), 250);
    setFsOpen(false); setFq("");
  };
  const [deptOptions, setDeptOptions] = useState<string[]>(DEPARTMENT_OPTIONS);
  const [companies, setCompanies] = useState<{ value: string; label: string }[]>([{ value: "sukhakarta", label: `${COMPANY_INFO.name}` }]);
  useEffect(() => {
    if (!open) return;
    getEmployeeFilterOptions().then((r) => {
      setDeptOptions([...new Set([...DEPARTMENT_OPTIONS, ...(r.data?.departments ?? [])])]);
      if (r.data?.companies?.length) setCompanies(r.data.companies);
      const a = (r.data as { addresses?: PlaceOptions } | undefined)?.addresses;
      if (a) setPlaces(a);
    }).catch(() => undefined);
  }, [open]);
  const loading = open && !!empNo && loadedFor !== empNo && !error;

  // Autosave: whatever is typed is kept in this browser tab, so closing the panel or refreshing never loses it. It is
  // only sent to the server when "Save changes" is pressed with everything filled in.
  useEffect(() => {
    if (!open || !empNo || loadedFor !== empNo) return;
    const t = setTimeout(() => {
      if (JSON.stringify(data) === baseline.current) { clearDraft(empNo); setDraftAt(null); return; }
      writeDraft(empNo, data);
      setDraftAt(Date.now());
    }, 500);
    return () => clearTimeout(t);
  }, [data, open, empNo, loadedFor]);
  const discardDraft = () => {
    if (!empNo) return;
    clearDraft(empNo); setDraftAt(null);
    try { setData(JSON.parse(baseline.current)); } catch { /* keep what is shown */ }
  };

  // What must be filled in before the record can be submitted (a draft is kept meanwhile).
  const missing: string[] = [];
  if (!String(data.name ?? "").trim()) missing.push("Name");
  if (!(data.departments?.length)) missing.push("Department");
  if (!String(data.designation ?? "").trim()) missing.push("Designation");
  const wrong: string[] = [];
  const chk = (label: string, kind: Kind, v: unknown) => { const pr = problemOf(kind, v as string); if (pr) wrong.push(`${label}: ${pr}`); };
  chk("Name", "name", data.name); chk("Emergency contact name", "name", data.emergencyContactPerson); chk("Nationality", "name", data.nationality);
  chk("Personal mobile", "phone10", data.presentMobile); chk("Emergency mobile", "phone10", data.emergencyMobile); chk("Email", "email", data.presentEmail);
  chk("PAN", "pan", data.panNo); chk("IFSC", "ifsc", data.bankIfscCode); chk("UAN", "digits12", data.uanNumber); chk("Bank account", "bankAccount", data.bankAccountNumber);
  if (!/^X+/i.test(String(data.aadhaar ?? ""))) chk("Aadhaar", "digits12", data.aadhaar);
  chk("Pin code", "pincode", (data as any).presentPincode); chk("Permanent pin code", "pincode", (data as any).permanentPincode);
  const blocked = missing.length > 0 || wrong.length > 0;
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
        .then((r) => { if (!alive) return; if (r.success) { setCalc({ basis: r.basis, monthly: r.monthly }); setCalcError(null); } else { setCalc(null); setCalcError(r.message || "We couldn't work this out just now. Please try again."); } })
        .catch((e) => { if (alive) { setCalc(null); setCalcError(e?.message || "We couldn't work this out just now. Please try again."); } });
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
      if (!r.ok) { notify.error((await r.json().catch(() => ({})))?.message || "We couldn't draw the payslip just now. Please try again."); return; }
      closePayslip();
      setPayslipUrl(URL.createObjectURL(await r.blob()));
    } catch { notify.error("We couldn't draw the payslip just now. Please try again."); }
    finally { setPayslipBusy(false); }
  };

  const m = calc?.monthly ?? {};
  const totalDed = m.totalDeductions ?? 0;

  const partsOf = (d: Record<string, any>, k: "present" | "permanent"): AddressParts => ({ line: d[`${k}AddressLine`] ?? "", city: d[`${k}City`] ?? "", state: d[`${k}State`] ?? "", pincode: d[`${k}Pincode`] ?? "" });
  const setParts = (k: "present" | "permanent", v: AddressParts) => setData((p) => ({ ...p, [`${k}AddressLine`]: v.line, [`${k}City`]: v.city, [`${k}State`]: v.state, [`${k}Pincode`]: v.pincode } as any));

  const handleSave = async () => {
    if (!empNo) return;
    if (blocked) { setError(missing.length ? `Fill in: ${missing.join(", ")}.` : `Fix: ${wrong.join("; ")}.`); return; }
    setSaving(true);
    setError(null);
    try {
      // The CTC is saved as typed; payroll recalculates from it on the server. The old derived breakdown is no longer stored.
      const { ctcBreakdown: _stale, ...rest } = data as Partial<EmployeeData> & { ctcBreakdown?: unknown };
      if (legacyGrade && rest.grade === legacyGrade.shown) delete (rest as { grade?: string }).grade;
      const patch: Partial<EmployeeData> = ctcInput.trim() && canEditArea(getCurrentUser(), "payroll") ? { ...rest, ctcPA: ctcInput.trim() } : rest;
      await updateEmployee(empNo, patch);
      clearDraft(empNo); setDraftAt(null);
      notify.success("Employee record updated.");
      onSaved?.(empNo, patch);
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "We couldn't save that just now. Please try again.";
      setError(msg);
      notify.error(msg);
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
      headerAction={<button type="button" aria-label="Find a field" title="Find a field" onClick={() => setFsOpen((v) => !v)} className="mr-6 flex h-8 w-8 items-center justify-center rounded-field text-muted-foreground hover:bg-muted hover:text-foreground"><Search className="h-4 w-4" /></button>}
    >
      <div ref={bodyRef} className="flex min-h-full flex-col">
        {fsOpen && (
          <div className="sticky top-0 z-20 border-b border-border bg-background p-3">
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input autoFocus value={fq} onChange={(e) => setFq(e.target.value)} placeholder="Find a field, for example mobile or PAN" className="pl-8 pr-8" />
              <button type="button" aria-label="Close search" onClick={() => { setFsOpen(false); setFq(""); }} className="absolute right-2 top-2.5 text-muted-foreground"><X className="h-4 w-4" /></button>
            </div>
            {fq.trim() && (
              <ul className="mt-2 max-h-56 overflow-auto rounded-field border border-border">
                {fieldMatches.length === 0 ? <li className="px-3 py-2 text-caption text-muted-foreground">No field with that name.</li> : fieldMatches.map((l, i) => (
                  <li key={i}><button type="button" onClick={() => jumpTo(l as HTMLLabelElement)} className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-body hover:bg-muted">
                    <span>{(l.textContent ?? "").replace(/\s*\*$/, "")}</span><span className="text-caption text-muted-foreground">{l.closest("section")?.querySelector("h3")?.textContent ?? ""}</span>
                  </button></li>
                ))}
              </ul>
            )}
          </div>
        )}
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
              {draftAt && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-field border border-border bg-muted/50 px-3 py-2 text-caption text-muted-foreground">
                  <span>Draft kept on this screen ({new Date(draftAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}). It is sent only when you press Save changes. Identity, bank and salary numbers are never kept in a draft.</span>
                  <button type="button" className="font-medium text-foreground underline" onClick={discardDraft}>Discard draft</button>
                </div>
              )}

              <div className="space-y-8">
                <PhotoField name={data.name} photo={(data as any).photoDataUrl} onChange={(url) => setData((p) => ({ ...p, photoDataUrl: url } as any))} />
                
                <section>
                  <h3 className="text-body font-semibold border-b border-border pb-2 mb-4">Personal Information</h3>
                  <div className="grid grid-cols-2 gap-4">
                    <Field label="Name" kind="name" required value={data.name} onChange={(v) => set("name", v)} />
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
                    <div>
                      <Label className="text-label">Nationality</Label>
                      <Combobox value={data.nationality || DEFAULT_NATIONALITY} options={NATIONALITIES} allowCreate onChange={(v) => set("nationality", v)} />
                    </div>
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
                    <Field label="Designation" required value={data.designation} onChange={(v) => set("designation", v)} />
                    <div>
                      <Label className="text-label">Date of Joining</Label>
                      <DatePicker value={String((data as any).dateOfJoining ?? "").split("T")[0] || null} onChange={(v) => setData((p) => ({ ...p, dateOfJoining: v ?? "" } as any))} className="w-full" />
                    </div>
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
                    <div>
                      <Label className="text-label">Company</Label>
                      <Select
                        value={(data as any).contractorId ? `contractor:${(data as any).contractorId}` : "sukhakarta"}
                        onValueChange={(v) => {
                          const id = v.startsWith("contractor:") ? v.slice("contractor:".length) : null;
                          setData((p) => ({ ...p, contractorId: id, ...(id ? { employmentType: "CONTRACTOR_LABOR" } : {}) } as any));
                        }}
                      >
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>{companies.map((c) => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}</SelectContent>
                      </Select>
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
                    <div className="col-span-2 space-y-3">
                      <div className="text-label font-medium">Present address</div>
                      <AddressFields places={places} value={partsOf(data, "present")} onChange={(v) => setParts("present", v)} />
                      <label className="flex items-center gap-2 text-body">
                        <input type="checkbox" checked={!!(data as any).permanentSameAsPresent} onChange={(e) => setData((p) => ({ ...p, permanentSameAsPresent: e.target.checked } as any))} />
                        Use this as the permanent address too
                      </label>
                      {!(data as any).permanentSameAsPresent && (
                        <>
                          <div className="text-label font-medium pt-1">Permanent address</div>
                          <AddressFields places={places} value={partsOf(data, "permanent")} onChange={(v) => setParts("permanent", v)} />
                        </>
                      )}
                    </div>
                                        <Field label="Personal mobile (signs in with this)" kind="phone10" required value={data.presentMobile} onChange={(v) => set("presentMobile", v)} />
                    <CompanyNumberField number={(data as any).companyMobile} use={(data as any).useCompanyMobile} onChange={(n) => setData((p) => ({ ...p, ...n } as any))} />
                    <div>
                      <Field label="Personal email (payslips are sent here)" kind="email" value={data.presentEmail} onChange={(v) => set("presentEmail", v)} />
                    </div>
                  </div>
                </section>

                <section>
                  <h3 className="text-body font-semibold border-b border-border pb-2 mb-4">Emergency contact</h3>
                  <div className="grid grid-cols-2 gap-4">
                    <Field label="Emergency contact name" kind="name" value={data.emergencyContactPerson} onChange={(v) => set("emergencyContactPerson", v)} />
                    <SelectField label="Emergency contact is their" value={(data as any).emergencyContactRelation} options={RELATIONS} onChange={(v) => setData((p) => ({ ...p, emergencyContactRelation: v } as any))} />
                    <Field label="Emergency contact mobile" kind="phone10" value={data.emergencyMobile} onChange={(v) => set("emergencyMobile", v)} />
                  </div>
                </section>

                <section>
                  <h3 className="text-body font-semibold border-b border-border pb-2 mb-4">Statutory</h3>
                  <div className="grid grid-cols-2 gap-4">
                    <Field label="PAN" kind="pan" value={data.panNo} onChange={(v) => set("panNo", v)} />
                    <Field label="Aadhaar" kind="digits12" value={data.aadhaar} onChange={(v) => set("aadhaar", v)} />
                    <Field label="Bank Name" value={data.bankName} onChange={(v) => set("bankName", v)} />
                    <Field label="Bank Account" kind="bankAccount" value={data.bankAccountNumber} onChange={(v) => set("bankAccountNumber", v)} />
                    <Field label="IFSC" kind="ifsc" value={data.bankIfscCode} onChange={(v) => set("bankIfscCode", v)} />
                    <Field label="UAN" kind="digits12" value={data.uanNumber} onChange={(v) => set("uanNumber", v)} />
                    <Field label="Passport No" kind="passport" value={data.passportNo} onChange={(v) => set("passportNo", v)} />
                  </div>
                </section>

                <SignInSection empNo={empNo} data={data as any} onChanged={(patch) => setData((p) => ({ ...p, ...patch } as any))} />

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

                {empNo && (
                  <section>
                    <h3 className="text-body font-semibold border-b border-border pb-2 mb-4">Medical policy</h3>
                    <MedicalPolicyEditor empNo={empNo} canEditPolicy />
                  </section>
                )}
              </div>
            </div>

            <div className="sticky bottom-0 flex items-center justify-end gap-2 border-t border-border bg-card px-5 py-3">
              {blocked && <span className="mr-auto text-caption text-muted-foreground">{missing.length ? `To save, fill in: ${missing.join(", ")}` : `To save, fix: ${wrong[0]}`}</span>}
              <Button variant="outline" onClick={onClose}>Close (draft is kept)</Button>
              <Button write onClick={handleSave} disabled={saving || blocked}>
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
  kind = "text",
  required,
}: {
  label: string;
  value?: string | null;
  onChange: (v: string) => void;
  className?: string;
  kind?: Kind;
  required?: boolean;
}) {
  const problem = problemOf(kind, value);
  return (
    <div className={className}>
      <Label className="text-label">{label}{required ? " *" : ""}</Label>
      <Input value={value || ""} inputMode={INPUT_MODE[kind]} aria-invalid={!!problem} onChange={(e) => onChange(sanitize(kind, e.target.value))} />
      {problem && <p className="mt-1 text-caption text-crit">{problem}</p>}
    </div>
  );
}

/** Whether this person can sign in, and a way for HR to give or take away that access (for example for a chosen contract worker). */
function SignInSection({ empNo, data, onChanged }: { empNo: string | null; data: { hasLogin?: boolean; signInNumber?: string | null; employmentType?: string }; onChanged: (p: { hasLogin: boolean; signInNumber: string | null }) => void }) {
  const [busy, setBusy] = useState(false);
  const act = async (give: boolean) => {
    if (!empNo) return;
    if (!give && !(await askConfirm("Take away this person's login? Their record and history stay."))) return;
    setBusy(true);
    try {
      const r = await request<{ message?: string; signInNumber?: string; warning?: string | null }>(`/employee/${empNo}/login`, { method: give ? "POST" : "DELETE" });
      notify.success(r.message || (give ? "Login access given." : "Login access removed."));
      if (r.warning) notify.error(r.warning);
      onChanged({ hasLogin: give, signInNumber: give ? r.signInNumber ?? null : null });
    } catch (e) { notify.error(e instanceof Error ? e.message : "We couldn't change login access just now. Please try again."); }
    finally { setBusy(false); }
  };
  const contractor = data.employmentType === "CONTRACTOR_LABOR";
  return (
    <section>
      <h3 className="text-body font-semibold border-b border-border pb-2 mb-4">Sign-in</h3>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-caption text-muted-foreground max-w-prose">
          {data.hasLogin
            ? <>Can sign in with <span className="font-medium text-foreground">{data.signInNumber || "their personal mobile"}</span> and their own PIN. A new person's first PIN is the company's starting PIN; they choose their own straight away.</>
            : <>{contractor ? "Contract workers have no login by default." : "No login yet."} Give one if this person needs to sign in. They use the personal mobile number above, so save that first.</>}
        </p>
        <Button size="sm" variant={data.hasLogin ? "outline" : "secondary"} disabled={busy} onClick={() => act(!data.hasLogin)}>
          {data.hasLogin ? "Remove login access" : "Give login access"}
        </Button>
      </div>
    </section>
  );
}

/** A passport-style picture, shrunk in the browser to a small JPEG before it is saved with the record. */
async function shrinkPhoto(file: File, side = 360): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.85);
}

function PhotoField({ name, photo, onChange }: { name?: string | null; photo?: string | null; onChange: (url: string | null) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const pick = async (file: File) => {
    if (!file.type.startsWith("image/")) return notify.error("Choose a picture (JPG or PNG).");
    setBusy(true);
    try { onChange(await shrinkPhoto(file)); } catch { notify.error("Could not read that picture."); } finally { setBusy(false); if (ref.current) ref.current.value = ""; }
  };
  const initials = String(name ?? "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "?";
  return (
    <div className="flex items-center gap-4">
      {photo
        ? <Avatar name={name || "Photo"} photo={photo} size={80} className="border border-border" />
        : <div className="flex h-20 w-20 items-center justify-center rounded-full border border-dashed border-border bg-muted text-section font-semibold text-muted-foreground">{initials}</div>}
      <div className="space-y-1.5">
        <div className="flex gap-2">
          <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => ref.current?.click()}>{busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}{photo ? "Change photo" : "Upload photo"}</Button>
          {photo && <Button type="button" size="sm" variant="ghost" onClick={() => onChange(null)}>Remove</Button>}
        </div>
        <p className="text-caption text-muted-foreground">A clear face picture, JPG or PNG. It is shrunk before saving.</p>
      </div>
      <input ref={ref} type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && pick(e.target.files[0])} />
    </div>
  );
}

const DRAFT_KEY = (empNo: string) => `employee-draft:${empNo}`;
/** Salary and the identity or bank numbers are never put in the browser's draft; everything else is. */
const NEVER_DRAFT = ["aadhaar", "panNo", "bankAccountNumber", "ctcPA", "ctcBreakdown"];
function writeDraft(empNo: string, data: Record<string, unknown>) {
  try {
    const fields = Object.fromEntries(Object.entries(data).filter(([k]) => !NEVER_DRAFT.includes(k)));
    sessionStorage.setItem(DRAFT_KEY(empNo), JSON.stringify({ at: Date.now(), fields }));
  } catch { /* storage full or blocked: the form still works */ }
}
function readDraft(empNo: string): { at: number; fields: Record<string, unknown> } | null {
  try { const raw = sessionStorage.getItem(DRAFT_KEY(empNo)); return raw ? JSON.parse(raw) : null; } catch { return null; }
}
function clearDraft(empNo: string) { try { sessionStorage.removeItem(DRAFT_KEY(empNo)); } catch { /* ignore */ } }

/** The address in parts. A record saved before parts existed shows its whole address on the line. */
function withAddressParts<T extends Record<string, any>>(r: T): T {
  const o: Record<string, any> = { ...r };
  for (const k of ["present", "permanent"] as const) {
    const has = o[`${k}AddressLine`] || o[`${k}City`] || o[`${k}State`] || o[`${k}Pincode`];
    if (!has && o[`${k}Address`]) o[`${k}AddressLine`] = o[`${k}Address`];
  }
  return o as T;
}

function BreakRow({ label, value, tone }: { label: string; value?: number; tone?: "crit" }) {
  return (
    <div className="flex justify-between px-3 py-1.5">
      <span>{label}</span>
      <span className={`font-semibold ${tone === "crit" ? "text-crit" : ""}`}>{rupee(value || 0)}</span>
    </div>
  );
}

const RELATIONS = ["Father", "Mother", "Brother", "Sister", "Husband", "Wife", "Son", "Daughter", "Uncle", "Aunt", "Friend", "Relative", "Other"];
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
