import { useEffect, useState } from "react";
import { Check, Loader2, Pencil, X } from "lucide-react";

import { ResizableDrawer } from "../ui/resizable-drawer";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Button } from "../ui/button";
import { DatePicker } from "../ui/date-picker";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../ui/tabs";
import { notify } from "../ui/notify";
import { hrmsApi, SalaryStructure } from "../../services/hrmsApi";
import { getEmployeeByEmpNo, updateEmployee, EmployeeData } from "../../services/adminApi";
import { EmployeeDocumentsPanel } from "./EmployeeDocumentsPanel";

const inr0 = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

/**
 * The full employee record in a right drawer, editable, with the salary
 * structure and an inline CTC edit. Same drawer mechanics as the Tasks
 * drawer (pushes the page left, drag-resizes from the left edge).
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

  const [structure, setStructure] = useState<SalaryStructure | null>(null);
  const [ctcEditing, setCtcEditing] = useState(false);
  const [ctcDraft, setCtcDraft] = useState("");
  const [ctcSaving, setCtcSaving] = useState(false);

  useEffect(() => {
    if (!open || !empNo) return;
    let cancelled = false;
    Promise.all([
      getEmployeeByEmpNo(empNo).then((r) => r).catch(() => null),
      hrmsApi.getSalaryStructure(empNo).then((r) => r).catch(() => null),
    ]).then(([emp, struct]) => {
      if (cancelled) return;
      if (emp) {
        setData((emp as { data?: EmployeeData }).data ?? (emp as EmployeeData));
        setError(null);
      } else {
        setError("Could not load this employee.");
      }
      const s = struct?.data;
      setStructure(s && !Array.isArray(s) ? s : null);
      setLoadedFor(empNo);
      setCtcEditing(false);
    });
    return () => {
      cancelled = true;
    };
  }, [open, empNo]);

  const loading = open && !!empNo && loadedFor !== empNo && !error;
  const set = (field: keyof EmployeeData, value: string) => setData((p) => ({ ...p, [field]: value }));

  const handleSave = async () => {
    if (!empNo) return;
    setSaving(true);
    setError(null);
    try {
      await updateEmployee(empNo, data);
      notify.success("Employee record updated.");
      onSaved?.(empNo, data);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save.");
    } finally {
      setSaving(false);
    }
  };

  const startCtcEdit = () => {
    setCtcDraft(String(structure?.ctcAnnual ?? data.ctcPA ?? ""));
    setCtcEditing(true);
  };

  const saveCtc = async () => {
    if (!empNo) return;
    const value = Number(ctcDraft);
    if (!Number.isFinite(value) || value <= 0) {
      notify.error("Enter a valid annual CTC.");
      return;
    }
    setCtcSaving(true);
    try {
      const res = await hrmsApi.reviseSalaryStructure(empNo, value, "Revised from Employee Master");
      setStructure(res.data);
      setData((p) => ({ ...p, ctcPA: String(value) }));
      setCtcEditing(false);
      notify.success("Salary structure revised.");
    } catch (err) {
      notify.error(err instanceof Error ? err.message : "Failed to revise CTC.");
    } finally {
      setCtcSaving(false);
    }
  };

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
        ) : (
          <>
            <div className="flex-1 space-y-6 p-5">
              {error && <div className="rounded-field bg-crit-soft px-3 py-2 text-caption text-crit">{error}</div>}

              <Tabs defaultValue="personal">
                <TabsList className="mb-4">
                  <TabsTrigger value="personal">Personal</TabsTrigger>
                  <TabsTrigger value="employment">Employment</TabsTrigger>
                  <TabsTrigger value="contact">Contact</TabsTrigger>
                  <TabsTrigger value="statutory">Statutory</TabsTrigger>
                  <TabsTrigger value="salary">Salary</TabsTrigger>
                  <TabsTrigger value="documents">Documents</TabsTrigger>
                </TabsList>

                <TabsContent value="personal" className="grid grid-cols-2 gap-4">
                  <Field label="Name" value={data.name} onChange={(v) => set("name", v)} />
                  <div>
                    <Label className="text-label">Date of Birth</Label>
                    <DatePicker value={data.dateOfBirth?.split("T")[0] || null} onChange={(v) => set("dateOfBirth", v ?? "")} className="w-full" />
                  </div>
                  <Field label="Marital Status" value={data.maritalStatus} onChange={(v) => set("maritalStatus", v)} />
                  <Field label="Nationality" value={data.nationality} onChange={(v) => set("nationality", v)} />
                  <Field label="Blood Group" value={data.bloodGroup} onChange={(v) => set("bloodGroup", v)} />
                </TabsContent>

                <TabsContent value="employment" className="grid grid-cols-2 gap-4">
                  <div>
                    <Label className="text-label">EMPNO</Label>
                    <Input value={data.EMPNO || empNo || ""} disabled />
                  </div>
                  <Field label="Designation" value={data.designation} onChange={(v) => set("designation", v)} />
                  <Field label="Department" value={data.department} onChange={(v) => set("department", v)} />
                  <Field label="Grade" value={data.grade} onChange={(v) => set("grade", v)} />
                  <Field label="Reporting Manager" value={data.reportingManager} onChange={(v) => set("reportingManager", v)} />
                </TabsContent>

                <TabsContent value="contact" className="grid grid-cols-2 gap-4">
                  <Field label="Present Address" value={data.presentAddress} onChange={(v) => set("presentAddress", v)} className="col-span-2" />
                  <Field label="Permanent Address" value={data.permanentAddress} onChange={(v) => set("permanentAddress", v)} className="col-span-2" />
                  <Field label="Mobile" value={data.presentMobile} onChange={(v) => set("presentMobile", v)} />
                  <Field label="Email" value={data.presentEmail} onChange={(v) => set("presentEmail", v)} />
                  <Field label="Emergency Contact" value={data.emergencyContactPerson} onChange={(v) => set("emergencyContactPerson", v)} />
                  <Field label="Emergency Mobile" value={data.emergencyMobile} onChange={(v) => set("emergencyMobile", v)} />
                </TabsContent>

                <TabsContent value="statutory" className="grid grid-cols-2 gap-4">
                  <Field label="PAN" value={data.panNo} onChange={(v) => set("panNo", v)} />
                  <Field label="Aadhaar" value={data.aadhaar} onChange={(v) => set("aadhaar", v)} />
                  <Field label="UAN" value={data.uanNo} onChange={(v) => set("uanNo", v)} />
                  <Field label="Bank Account" value={data.accountNumber} onChange={(v) => set("accountNumber", v)} />
                  <Field label="IFSC" value={data.ifscCode} onChange={(v) => set("ifscCode", v)} />
                  <Field label="Passport No" value={data.passportNo} onChange={(v) => set("passportNo", v)} />
                </TabsContent>

                <TabsContent value="salary" className="space-y-4">
                  <div className="flex items-center justify-between rounded-field border border-border px-4 py-3">
                    <div>
                      <div className="text-overline text-muted-foreground">Annual CTC</div>
                      {ctcEditing ? (
                        <div className="mt-1 flex items-center gap-1.5">
                          <Input
                            type="number"
                            value={ctcDraft}
                            onChange={(e) => setCtcDraft(e.target.value)}
                            className="h-8 w-40"
                            autoFocus
                          />
                          <button type="button" onClick={saveCtc} disabled={ctcSaving} className="rounded-field p-1 text-good hover:bg-good-soft disabled:opacity-40" aria-label="Save CTC">
                            {ctcSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                          </button>
                          <button type="button" onClick={() => setCtcEditing(false)} className="rounded-field p-1 text-muted-foreground hover:bg-muted" aria-label="Cancel">
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      ) : (
                        <div className="mt-0.5 flex items-center gap-2">
                          <span className="text-body font-medium text-foreground">
                            {structure ? inr0(structure.ctcAnnual) : data.ctcPA ? inr0(Number(data.ctcPA)) : "Not set"}
                          </span>
                          <button type="button" onClick={startCtcEdit} className="rounded-field p-1 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Edit CTC">
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                    {structure && (
                      <div className="text-caption text-muted-foreground">
                        Effective {new Date(structure.effectiveFrom).toLocaleDateString("en-GB")}
                      </div>
                    )}
                  </div>

                  {structure ? (
                    <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-caption">
                      <Row label="Basic" value={structure.basicAnnual} />
                      <Row label="HRA" value={structure.hraAnnual} />
                      <Row label="Conveyance" value={structure.conveyanceAnnual} />
                      <Row label="Medical" value={structure.medicalAnnual} />
                      <Row label="Flexi / Special" value={structure.flexiAnnual} />
                      <Row label="Gross" value={structure.grossAnnual} strong />
                      <Row label="Professional Tax" value={structure.ptAnnual} />
                      <Row label="Employee PF" value={structure.pfEmployeeAnnual} />
                      <Row label="Employer PF" value={structure.pfEmployerAnnual} />
                      <Row label="Gratuity" value={structure.gratuityAnnual} />
                      <Row label="Net Annual" value={structure.netAnnual} strong />
                    </div>
                  ) : (
                    <p className="text-caption text-muted-foreground">
                      No salary structure on file. Set the CTC above to create one.
                    </p>
                  )}
                </TabsContent>

                <TabsContent value="documents">
                  <EmployeeDocumentsPanel empNo={empNo} />
                </TabsContent>
              </Tabs>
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

function Row({ label, value, strong }: { label: string; value: number; strong?: boolean }) {
  return (
    <>
      <div className={strong ? "font-medium text-foreground" : "text-muted-foreground"}>{label}</div>
      <div className={`text-right ${strong ? "font-medium text-foreground" : "text-foreground"}`}>{inr0(value)}</div>
    </>
  );
}
