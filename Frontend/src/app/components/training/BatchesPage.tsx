import { useCallback, useEffect, useState } from "react";
import PageContainer from "../shell/PageContainer";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { ResizableDrawer } from "../ui/resizable-drawer";
import { notify } from "../ui/notify";
import { trainingCentreApi as api, type Course, type BatchDetail, type StudentRow, type Enrolment } from "../../services/trainingCentreApi";
import { Field, Section, percent, today } from "./shared";

const fail = (e: unknown) => notify.error(e instanceof Error ? e.message : "That did not save.");
const MARKS: [string, string][] = [["PRESENT", "Present"], ["ABSENT", "Absent"], ["LEAVE", "Leave"]];

/** Marks, result, certificate and placement for one student in the batch. */
function Result({ e, reload }: { e: Enrolment; reload: () => Promise<void> }) {
  const [f, setF] = useState({ status: e.status, marks: e.marks?.toString() ?? "", maxMarks: e.maxMarks?.toString() ?? "", result: e.result ?? "", placedAt: e.placedAt ?? "", placementRole: e.placementRole ?? "", placedOn: e.placedOn ?? "" });
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  return (
    <div className="space-y-3 border-t border-border pt-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Course status" value={f.status} onChange={set("status")} options={["ENROLLED", "COMPLETED", "DROPPED"]} />
        <Field label="Marks" type="number" value={f.marks} onChange={set("marks")} />
        <Field label="Out of" type="number" value={f.maxMarks} onChange={set("maxMarks")} />
        <Field label="Result" value={f.result} onChange={set("result")} options={["Pass", "Fail"]} />
        <Field label="Placed at" value={f.placedAt} onChange={set("placedAt")} />
        <Field label="Job role" value={f.placementRole} onChange={set("placementRole")} />
        <Field label="Placed on" type="date" value={f.placedOn} onChange={set("placedOn")} />
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        {e.certificateNo ? <span className="self-center text-caption text-muted-foreground">Certificate {e.certificateNo}</span>
          : e.status === "COMPLETED" && <Button size="sm" variant="outline" onClick={() => api.certificate(e.id).then(reload).then(() => notify.success("Certificate issued")).catch(fail)}>Issue certificate</Button>}
        <Button size="sm" onClick={() => api.saveEnrolment(e.id, f).then(reload).then(() => notify.success("Saved")).catch(fail)}>Save</Button>
      </div>
    </div>
  );
}

export default function BatchesPage() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState<"course" | "batch" | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [openId, setOpenId] = useState<string | null>(null);
  const [date, setDate] = useState(today());
  const [batch, setBatch] = useState<BatchDetail | null>(null);
  const [marks, setMarks] = useState<Record<string, string>>({});
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [pick, setPick] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);

  const load = useCallback(() => api.courses().then((r) => setCourses(r.courses)).catch(fail).finally(() => setLoading(false)), []);
  useEffect(() => { void load(); }, [load]);

  const loadBatch = useCallback(async () => {
    if (!openId) return;
    try {
      const { batch } = await api.batch(openId, date);
      setBatch(batch);
      setMarks(Object.fromEntries(batch.enrolments.filter((e) => e.today).map((e) => [e.student!.id, e.today!])));
    } catch (e) { fail(e); }
  }, [openId, date]);
  useEffect(() => { void loadBatch(); }, [loadBatch]);
  useEffect(() => { if (openId) api.students().then((r) => setStudents(r.students)).catch(fail); }, [openId]);

  const set = (k: string) => (v: string) => setForm((f) => ({ ...f, [k]: v }));
  const create = async () => {
    try {
      await (adding === "course" ? api.addCourse(form) : api.addBatch(form));
      setAdding(null); setForm({}); await load();
    } catch (e) { fail(e); }
  };
  const inBatch = new Set(batch?.enrolments.map((e) => e.student!.id));

  return (
    <PageContainer title="Courses and batches" actions={<div className="flex gap-2"><Button variant="outline" onClick={() => { setForm({}); setAdding("course"); }}>Add course</Button><Button disabled={!courses.length} onClick={() => { setForm({}); setAdding("batch"); }}>Add batch</Button></div>}>
      {loading ? <p className="text-body text-muted-foreground">Loading...</p> : !courses.length ? <p className="text-body text-muted-foreground">No courses yet. Add a course, then a batch.</p> : courses.map((c) => (
        <section key={c.id} className="mb-6">
          <h2 className="mb-2 text-section font-semibold">{c.name}{c.durationHours ? <span className="text-caption text-muted-foreground"> · {c.durationHours} hours</span> : null}</h2>
          {!c.batches.length ? <p className="text-body text-muted-foreground">No batches.</p> : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {c.batches.map((b) => (
                <button key={b.id} type="button" onClick={() => { setOpenId(b.id); setBatch(null); setExpanded(null); }} className="rounded-xl border border-border bg-card p-4 text-left">
                  <div className="font-semibold">{b.name}</div>
                  <div className="text-caption text-muted-foreground">{b._count.enrolments} {b._count.enrolments === 1 ? "student" : "students"} · {b.status}{b.startDate ? ` · from ${b.startDate}` : ""}{b.trainer ? ` · ${b.trainer}` : ""}</div>
                </button>
              ))}
            </div>
          )}
        </section>
      ))}

      <ResizableDrawer open={!!adding} onClose={() => setAdding(null)} title={adding === "course" ? "New course" : "New batch"}>
        <div className="space-y-4 p-4">
          {adding === "course" ? (
            <Section title="Course"><Field label="Course name" required value={form.name ?? ""} onChange={set("name")} /><Field label="Hours" type="number" value={form.durationHours ?? ""} onChange={set("durationHours")} /><Field label="About" value={form.description ?? ""} onChange={set("description")} /></Section>
          ) : (
            <Section title="Batch">
              <Field label="Course" required value={form.courseId ?? ""} onChange={set("courseId")} options={courses.map((c) => [c.id, c.name] as [string, string])} />
              <Field label="Batch name" required value={form.name ?? ""} onChange={set("name")} />
              <Field label="Starts" type="date" value={form.startDate ?? ""} onChange={set("startDate")} />
              <Field label="Ends" type="date" value={form.endDate ?? ""} onChange={set("endDate")} />
              <Field label="Trainer" value={form.trainer ?? ""} onChange={set("trainer")} />
              <Field label="Venue" value={form.venue ?? ""} onChange={set("venue")} />
              <Field label="Timing" value={form.timing ?? ""} onChange={set("timing")} />
            </Section>
          )}
          <div className="flex justify-end"><Button onClick={create}>Save</Button></div>
        </div>
      </ResizableDrawer>

      <ResizableDrawer open={!!openId} onClose={() => setOpenId(null)} title={batch ? `${batch.course.name} · ${batch.name}` : "Batch"}>
        {batch && (
          <div className="space-y-4 p-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Batch status" value={batch.status} onChange={(v) => v && api.batchStatus(batch.id, v).then(loadBatch).then(load).catch(fail)} options={["PLANNED", "ONGOING", "COMPLETED", "CANCELLED"]} />
              <div className="flex items-end gap-2">
                <div className="flex-1"><Field label="Add a student" value={pick} onChange={setPick} options={students.filter((s) => !inBatch.has(s.id) && s.status === "ACTIVE").map((s) => [s.id, `${s.name} (${s.studentNo})`] as [string, string])} /></div>
                <Button disabled={!pick} onClick={() => api.enrol(batch.id, [pick]).then(() => { setPick(""); return loadBatch(); }).then(load).catch(fail)}>Add</Button>
              </div>
            </div>
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div><div className="mb-1 text-caption text-muted-foreground">Attendance for</div><Input aria-label="Attendance date" type="date" max={today()} value={date} onChange={(e) => { if (e.target.value) { setMarks({}); setDate(e.target.value); } }} /></div>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" disabled={!batch.enrolments.length} onClick={() => setMarks(Object.fromEntries(batch.enrolments.map((e) => [e.student!.id, "PRESENT"])))}>All present</Button>
                <Button size="sm" disabled={!Object.keys(marks).length} onClick={() => api.markAttendance(batch.id, date, Object.entries(marks).map(([studentId, status]) => ({ studentId, status }))).then(loadBatch).then(() => notify.success("Attendance saved")).catch(fail)}>Save attendance</Button>
              </div>
            </div>
            {!batch.enrolments.length && <p className="text-body text-muted-foreground">No students in this batch yet.</p>}
            {batch.enrolments.map((e) => (
              <div key={e.id} className="space-y-3 rounded-field border border-border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button type="button" className="text-left" onClick={() => setExpanded(expanded === e.id ? null : e.id)}>
                    <div className="font-semibold">{e.student!.name}</div>
                    <div className="text-caption text-muted-foreground">{e.student!.studentNo} · {percent(e.attendance)} · {expanded === e.id ? "Hide" : "Marks and placement"}</div>
                  </button>
                  <div className="flex gap-1">
                    {MARKS.map(([v, t]) => <Button key={v} size="sm" variant={marks[e.student!.id] === v ? "default" : "outline"} onClick={() => setMarks((m) => ({ ...m, [e.student!.id]: v }))}>{t}</Button>)}
                  </div>
                </div>
                {expanded === e.id && <Result e={e} reload={loadBatch} />}
              </div>
            ))}
          </div>
        )}
      </ResizableDrawer>
    </PageContainer>
  );
}
