import { useCallback, useEffect, useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import PageContainer from "../shell/PageContainer";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { GridTable } from "../ui/grid-table";
import { ResizableDrawer } from "../ui/resizable-drawer";
import { notify } from "../ui/notify";
import { trainingCentreApi as api, type StudentRow, type StudentRecord } from "../../services/trainingCentreApi";
import { Field, Section, percent } from "./shared";

const fail = (e: unknown) => notify.error(e instanceof Error ? e.message : "That did not save.");

const FIELDS: { title: string; fields: [string, string, string?, string[]?][] }[] = [
  { title: "Student", fields: [["name", "Full name"], ["dateOfBirth", "Date of birth", "date"], ["gender", "Gender", "", ["Male", "Female", "Other"]], ["bloodGroup", "Blood group"], ["nationality", "Nationality"], ["maritalStatus", "Marital status", "", ["Single", "Married", "Other"]], ["education", "Education"], ["admissionDate", "Admission date", "date"], ["status", "Status", "", ["ACTIVE", "COMPLETED", "DROPPED"]]] },
  { title: "Contact", fields: [["mobile", "Mobile", "tel"], ["email", "Email", "email"], ["presentAddress", "Present address"], ["permanentAddress", "Permanent address"], ["emergencyName", "Emergency contact name"], ["emergencyMobile", "Emergency contact mobile", "tel"]] },
  { title: "Family", fields: [["fatherName", "Father's name"], ["motherName", "Mother's name"], ["guardianName", "Guardian's name"], ["guardianRelation", "Relation to student"], ["guardianMobile", "Guardian's mobile", "tel"]] },
  { title: "Identity and bank (only if needed)", fields: [["aadhaar", "Aadhaar"], ["panNo", "PAN"], ["bankName", "Bank name"], ["bankAccountNumber", "Account number"], ["bankIfscCode", "IFSC"]] },
];
const REQUIRED = ["name", "dateOfBirth"];

export default function StudentsPage() {
  const [rows, setRows] = useState<StudentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<string | null>(null); // "new" or a student id
  const [record, setRecord] = useState<StudentRecord | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [consent, setConsent] = useState({ by: "", method: "" });
  const [pin, setPin] = useState<{ studentNo: string; startingPin: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => api.students().then((r) => setRows(r.students)).catch(fail).finally(() => setLoading(false)), []);
  useEffect(() => { void load(); }, [load]);

  const show = async (id: string) => {
    setOpen(id); setRecord(null); setPin(null); setConsent({ by: "", method: "" }); setForm({});
    if (id === "new") return;
    try {
      const { student } = await api.student(id);
      setRecord(student);
      setForm(Object.fromEntries(FIELDS.flatMap((s) => s.fields).map(([k]) => [k, (student[k] as string | null) ?? ""])));
    } catch (e) { fail(e); }
  };

  const act = async (work: () => Promise<unknown>, done?: string) => {
    setBusy(true);
    try { await work(); if (done) notify.success(done); await load(); } catch (e) { fail(e); } finally { setBusy(false); }
  };
  const save = () => act(async () => {
    if (open === "new") { const r = await api.addStudent(form); await show(r.id); }
    else { await api.saveStudent(open!, form); await show(open!); }
  }, "Saved");

  const columns = useMemo<ColumnDef<StudentRow, any>[]>(() => [
    { accessorKey: "studentNo", header: "Student no." },
    { accessorKey: "name", header: "Name" },
    { accessorKey: "age", header: "Age" },
    { accessorKey: "mobile", header: "Mobile", cell: (c) => c.getValue() ?? "-" },
    { id: "courses", header: "Courses", accessorFn: (r) => r.courses.join(", ") || "-" },
    { accessorKey: "status", header: "Status" },
    { id: "login", header: "Sign-in", accessorFn: (r) => (r.loginEnabled ? "On" : "Off") },
  ], []);
  const q = search.trim().toLowerCase();
  const shown = q ? rows.filter((r) => `${r.studentNo} ${r.name} ${r.mobile ?? ""} ${r.courses.join(" ")}`.toLowerCase().includes(q)) : rows;

  return (
    <PageContainer title="Students" actions={<Button onClick={() => void show("new")}>Add student</Button>}>
      <GridTable data={shown} columns={columns} loading={loading} getRowId={(r) => r.id} onRowClick={(r) => void show(r.id)} emptyText="No students yet." storageKey="students"
        toolbar={<Input aria-label="Search students" placeholder="Search name, number, mobile or course" value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-sm" />} />
      <ResizableDrawer open={!!open} onClose={() => setOpen(null)} title={open === "new" ? "New student" : record ? `${record.name} (${record.studentNo})` : "Student"}>
        {(open === "new" || record) && (
          <div className="space-y-6 p-4">
            {record && (
              <Section title="Student sign-in">
                <div className="space-y-2 sm:col-span-2">
                  <p className="text-body text-muted-foreground">{record.loginEnabled ? "Sign-in is on." : "Sign-in is off."} Students sign in at {window.location.origin}/student</p>
                  {pin && <p className="rounded-field border border-border bg-muted/40 p-3 text-body">Give this to the student now, it is not shown again: student number <b>{pin.studentNo}</b>, starting PIN <b>{pin.startingPin}</b>.</p>}
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" disabled={busy} onClick={() => act(async () => { setPin(await api.openLogin(record.id)); setRecord({ ...record, loginEnabled: true }); })}>{record.loginEnabled ? "New starting PIN" : "Turn on sign-in"}</Button>
                    {record.loginEnabled && <Button size="sm" variant="outline" disabled={busy} onClick={() => act(async () => { await api.closeLogin(record.id); setPin(null); setRecord({ ...record, loginEnabled: false }); }, "Sign-in turned off")}>Turn off</Button>}
                  </div>
                </div>
              </Section>
            )}
            {record && record.age < 18 && (
              <Section title="Guardian's consent (under 18)">
                {record.consentAt ? <p className="text-body sm:col-span-2">Given by {record.consentBy} ({record.consentMethod}) on {new Date(record.consentAt).toLocaleDateString("en-IN")}.</p> : (
                  <>
                    <Field label="Given by" value={consent.by} onChange={(by) => setConsent({ ...consent, by })} />
                    <Field label="How (e.g. signed form on file)" value={consent.method} onChange={(method) => setConsent({ ...consent, method })} />
                    <Button size="sm" variant="outline" disabled={busy} onClick={() => act(async () => { await api.consent(record.id, consent.by, consent.method); await show(record.id); }, "Consent recorded")}>Record consent</Button>
                  </>
                )}
              </Section>
            )}
            {record && record.enrolments.length > 0 && (
              <section className="space-y-2">
                <h3 className="text-section font-semibold">Courses</h3>
                {record.enrolments.map((e) => (
                  <div key={e.id} className="rounded-field border border-border p-3 text-body">
                    <b>{e.batch?.course.name}</b> · {e.batch?.name} · {e.status}
                    <div className="text-muted-foreground">Attendance: {percent(e.attendance)}{e.marks !== null ? ` · Marks ${e.marks}${e.maxMarks ? ` / ${e.maxMarks}` : ""}` : ""}{e.certificateNo ? ` · Certificate ${e.certificateNo}` : ""}{e.placedAt ? ` · Placed at ${e.placedAt}` : ""}</div>
                  </div>
                ))}
              </section>
            )}
            {FIELDS.map((s) => (
              <Section key={s.title} title={s.title}>
                {s.fields.map(([k, label, type, options]) => <Field key={k} label={label} type={type || "text"} options={options} required={REQUIRED.includes(k)} value={form[k] ?? ""} onChange={(v) => setForm((f) => ({ ...f, [k]: v }))} />)}
              </Section>
            ))}
            <div className="flex justify-end"><Button disabled={busy} onClick={save}>{busy ? "Saving..." : "Save"}</Button></div>
          </div>
        )}
      </ResizableDrawer>
    </PageContainer>
  );
}
