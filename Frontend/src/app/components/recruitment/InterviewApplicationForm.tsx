import { COMPANY_INFO } from "../../lib/docTemplates/companyInfo";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { Plus, X, Paperclip, FileText } from "lucide-react";
import PublicFormShell from "./PublicFormShell";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Button } from "../ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import DownloadPdfButton from "../ui/download-pdf-button";
import { buildInterviewSubmissionDoc } from "../../utils/exitFormDocs";
import { publicRecruitmentFormApi } from "../../services/recruitmentApi";
import { uploadFile } from "../../utils/supabaseStorage";

const MARITAL = ["Single", "Married", "Other"];

type RowRec = Record<string, string>;
const asRowRecs = (v: unknown): RowRec[] =>
  Array.isArray(v) ? v.map((r) => (r && typeof r === "object" ? (r as RowRec) : {})) : [];

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <Label className="text-caption">{label}</Label>
      {children}
    </div>
  );
}

// A repeatable set of rows for the education / employment-history tables.
// Each row is a bordered block so it stays readable on a phone.
function RepeatRows({
  label, addLabel, cols, rows, onChange,
}: {
  label: string;
  addLabel: string;
  cols: { key: string; label: string; wide?: boolean }[];
  rows: RowRec[];
  onChange: (rows: RowRec[]) => void;
}) {
  const setCell = (i: number, key: string, v: string) =>
    onChange(rows.map((r, j) => (j === i ? { ...r, [key]: v } : r)));
  return (
    <div className="space-y-2">
      <Label className="text-caption">{label}</Label>
      {rows.map((row, i) => (
        <div key={i} className="rounded-field border border-border p-3 space-y-2 relative">
          <button
            type="button"
            onClick={() => onChange(rows.filter((_, j) => j !== i))}
            className="absolute right-2 top-2 text-muted-foreground/60 hover:text-crit"
            aria-label="Remove row"
          >
            <X className="w-3.5 h-3.5" />
          </button>
          <div className="grid gap-2 sm:grid-cols-2">
            {cols.map((c) => (
              <div key={c.key} className={c.wide ? "sm:col-span-2" : ""}>
                <Input
                  value={row[c.key] ?? ""}
                  onChange={(e) => setCell(i, c.key, e.target.value)}
                  placeholder={c.label}
                  className="text-caption"
                />
              </div>
            ))}
          </div>
        </div>
      ))}
      <Button type="button" variant="secondary" size="sm" onClick={() => onChange([...rows, {}])}>
        <Plus className="w-3.5 h-3.5" /> {addLabel}
      </Button>
    </div>
  );
}

export default function InterviewApplicationForm() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const [state, setState] = useState<"loading" | "ready" | "submitted" | "error">(token ? "loading" : "error");
  const [errorMessage, setErrorMessage] = useState<string | null>(token ? null : "Missing form token.");
  const [candidate, setCandidate] = useState<{ name: string; positionTitle: string; department: string | null } | null>(null);
  const [busy, setBusy] = useState(false);

  const [f, setF] = useState<Record<string, string>>({
    fullName: "", dateOfBirth: "", mobile: "", email: "", currentLocation: "", nationality: "",
    maritalStatus: "", guardianName: "", gender: "", declaration: "", signature: "", languagesKnown: "", currentAddress: "", permanentAddress: "",
    totalExperience: "", relevantExperience: "", currentCompany: "", currentDesignation: "",
    noticePeriod: "", reasonForChange: "", currentCtc: "", expectedCtc: "", availableToJoin: "", willingToRelocate: "",
    keySkills: "", certifications: "", majorProjects: "",
    keyStrengths: "", areasForDevelopment: "", careerObjective: "", whyJoin: "",
  });
  const [educationRows, setEducationRows] = useState<RowRec[]>([]);
  const [employmentRows, setEmploymentRows] = useState<RowRec[]>([]);
  const [cv, setCv] = useState<{ url: string; name: string } | null>(null);
  const [cvBusy, setCvBusy] = useState(false);
  const [cvError, setCvError] = useState<string | null>(null);
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setF((p) => ({ ...p, [k]: e.target.value }));

  useEffect(() => {
    if (!token) return;
    let alive = true;
    publicRecruitmentFormApi.get(token)
      .then((res) => {
        if (!alive) return;
        if (!res.success) { setState("error"); setErrorMessage(res.error ?? null); return; }
        if (res.form.formType !== "interview_application") { setState("error"); setErrorMessage("Wrong form type for this link."); return; }
        setCandidate(res.form.candidate);
        setF((p) => ({
          ...p,
          fullName: (res.form.formData?.fullName as string) ?? res.form.candidate.name ?? "",
          email: (res.form.formData?.email as string) ?? res.form.candidate.email ?? "",
        }));
        setEducationRows(asRowRecs(res.form.formData?.educationRows));
        setEmploymentRows(asRowRecs(res.form.formData?.employmentRows));
        const savedCv = res.form.formData?.cvUrl;
        if (typeof savedCv === "string" && savedCv) {
          setCv({ url: savedCv, name: (res.form.formData?.cvFileName as string) || "CV" });
        }
        setState(res.form.submittedAt ? "submitted" : "ready");
      })
      .catch(() => { if (alive) { setState("error"); setErrorMessage("Could not load the form."); } });
    return () => { alive = false; };
  }, [token]);

  const uploadCv = async (file: File | null) => {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) { setCvError("The file needs to be under 10 MB."); return; }
    setCvBusy(true);
    setCvError(null);
    try {
      const { downloadURL } = await uploadFile(file, "recruitment-cv");
      setCv({ url: downloadURL, name: file.name });
    } catch {
      setCvError("The file could not be uploaded. Try again.");
    } finally {
      setCvBusy(false);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.fullName.trim() || !f.email.trim() || !/^\D*(\d\D*){10,}$/.test(f.mobile)) {
      setErrorMessage("Please add full name, email and mobile number.");
      return;
    }
    if (!f.guardianName.trim() || !f.gender) {
      setErrorMessage("Please add your father's or guardian's name and gender.");
      return;
    }
    if (f.declaration !== "Yes" || !f.signature.trim()) {
      setErrorMessage("Please accept the declaration and type your full name as signature.");
      return;
    }
    if (!cv) {
      setErrorMessage("Please attach your CV before submitting.");
      return;
    }
    setBusy(true);
    try {
      const res = await publicRecruitmentFormApi.submit(token, {
        ...f,
        cvUrl: cv.url,
        cvFileName: cv.name,
        educationRows: educationRows.filter((r) => Object.values(r).some((v) => v?.trim())),
        employmentRows: employmentRows.filter((r) => Object.values(r).some((v) => v?.trim())),
      });
      if (res.success) setState("submitted");
      else setErrorMessage(res.error ?? "Could not submit the form.");
    } catch {
      setErrorMessage("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <PublicFormShell
      title="Interview Application Form"
      subtitle={candidate ? `For the role of ${candidate.positionTitle}${candidate.department ? ` (${candidate.department})` : ""}` : undefined}
      state={state}
      errorMessage={errorMessage}
      submittedExtra={
        <DownloadPdfButton
          filename={`interview-application-${(candidate?.name || f.fullName || "candidate").replace(/\s+/g, "-")}`}
          label="Download a copy (PDF)"
          variant="outline"
          html={() => buildInterviewSubmissionDoc({
            formType: "interview_application",
            formData: {
              ...f,
              educationRows: educationRows.filter((r) => Object.values(r).some((v) => v?.trim())),
              employmentRows: employmentRows.filter((r) => Object.values(r).some((v) => v?.trim())),
            },
            candidate: candidate ?? undefined,
            submittedAt: new Date().toISOString(),
          })}
        />
      }
    >
      <form onSubmit={submit} className="space-y-5">
        {errorMessage && state === "ready" && (
          <div className="rounded-field border border-crit/20 bg-crit-soft px-3 py-2 text-caption text-crit">{errorMessage}</div>
        )}

        <section className="space-y-3">
          <h2 className="text-overline text-primary">Personal details</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Full name"><Input value={f.fullName} onChange={set("fullName")} placeholder="As per your ID" /></Field>
            <Field label="Date of birth"><Input type="date" value={f.dateOfBirth} onChange={set("dateOfBirth")} /></Field>
            <Field label="Mobile number"><Input value={f.mobile} onChange={set("mobile")} placeholder="10-digit mobile" /></Field>
            <Field label="Email"><Input type="email" value={f.email} onChange={set("email")} placeholder="you@example.com" /></Field>
            <Field label="Current location"><Input value={f.currentLocation} onChange={set("currentLocation")} placeholder="City" /></Field>
            <Field label="Nationality"><Input value={f.nationality} onChange={set("nationality")} placeholder="Nationality" /></Field>
            <Field label="Marital status">
              <Select value={f.maritalStatus} onValueChange={(v) => setF((p) => ({ ...p, maritalStatus: v }))}>
                <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                <SelectContent>{MARITAL.map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            <Field label="Father's / guardian's name"><Input value={f.guardianName} onChange={set("guardianName")} placeholder="Full name" /></Field>
            <Field label="Gender">
              <Select value={f.gender} onValueChange={(v) => setF((p) => ({ ...p, gender: v }))}>
                <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                <SelectContent>{["Female", "Male", "Other"].map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            <Field label="Languages known"><Input value={f.languagesKnown} onChange={set("languagesKnown")} placeholder="e.g. English, Hindi, Marathi" /></Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Current address"><textarea value={f.currentAddress} onChange={set("currentAddress")} rows={2} placeholder="Current residential address" className="w-full rounded-field border border-border bg-input px-3 py-2 text-caption" /></Field>
            <Field label="Permanent address"><textarea value={f.permanentAddress} onChange={set("permanentAddress")} rows={2} placeholder="Permanent address" className="w-full rounded-field border border-border bg-input px-3 py-2 text-caption" /></Field>
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="text-overline text-primary">Professional details</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Total experience"><Input value={f.totalExperience} onChange={set("totalExperience")} placeholder="e.g. 6 years" /></Field>
            <Field label="Relevant experience"><Input value={f.relevantExperience} onChange={set("relevantExperience")} placeholder="e.g. 4 years" /></Field>
            <Field label="Current company"><Input value={f.currentCompany} onChange={set("currentCompany")} placeholder="Employer name" /></Field>
            <Field label="Current designation"><Input value={f.currentDesignation} onChange={set("currentDesignation")} placeholder="Your title" /></Field>
            <Field label="Notice period / last working day"><Input value={f.noticePeriod} onChange={set("noticePeriod")} placeholder="e.g. 30 days" /></Field>
            <Field label="Available to join"><Input value={f.availableToJoin} onChange={set("availableToJoin")} placeholder="e.g. Immediately, 1 month" /></Field>
            <Field label="Reason for change"><Input value={f.reasonForChange} onChange={set("reasonForChange")} placeholder="Why you are looking to move" /></Field>
            <Field label="Current CTC"><Input value={f.currentCtc} onChange={set("currentCtc")} placeholder="Annual, in INR" /></Field>
            <Field label="Expected CTC"><Input value={f.expectedCtc} onChange={set("expectedCtc")} placeholder="Annual, in INR" /></Field>
            <Field label="Willing to relocate"><Input value={f.willingToRelocate} onChange={set("willingToRelocate")} placeholder="Yes / No / preferred location" /></Field>
          </div>
          <RepeatRows
            label="Education"
            addLabel="Add qualification"
            cols={[
              { key: "qualification", label: "Qualification" },
              { key: "specialization", label: "Specialization / stream" },
              { key: "institute", label: "Institute / university", wide: true },
              { key: "year", label: "Year of passing" },
              { key: "score", label: "Percentage / CGPA" },
              { key: "mode", label: "Full-time / part-time" },
            ]}
            rows={educationRows}
            onChange={setEducationRows}
          />
          <RepeatRows
            label="Employment history"
            addLabel="Add role"
            cols={[
              { key: "company", label: "Company" },
              { key: "designation", label: "Designation" },
              { key: "period", label: "From - to" },
              { key: "reasonForLeaving", label: "Reason for leaving" },
              { key: "responsibilities", label: "Key responsibilities", wide: true },
            ]}
            rows={employmentRows}
            onChange={setEmploymentRows}
          />
        </section>

        <section className="space-y-3">
          <h2 className="text-overline text-primary">Skills and projects</h2>
          <Field label="Key skills / software proficiency">
            <textarea value={f.keySkills} onChange={set("keySkills")} rows={2} placeholder="List your core skills and tools" className="w-full rounded-field border border-border bg-input px-3 py-2 text-caption" />
          </Field>
          <Field label="Certifications / licenses">
            <textarea value={f.certifications} onChange={set("certifications")} rows={2} placeholder="Any relevant certifications" className="w-full rounded-field border border-border bg-input px-3 py-2 text-caption" />
          </Field>
          <Field label="Major projects / achievements">
            <textarea value={f.majorProjects} onChange={set("majorProjects")} rows={3} placeholder="Notable projects and outcomes" className="w-full rounded-field border border-border bg-input px-3 py-2 text-caption" />
          </Field>
        </section>

        <section className="space-y-3">
          <h2 className="text-overline text-primary">Self assessment</h2>
          <Field label="Key strengths">
            <textarea value={f.keyStrengths} onChange={set("keyStrengths")} rows={2} placeholder="Your key strengths" className="w-full rounded-field border border-border bg-input px-3 py-2 text-caption" />
          </Field>
          <Field label="Areas for development">
            <textarea value={f.areasForDevelopment} onChange={set("areasForDevelopment")} rows={2} placeholder="Where you want to grow" className="w-full rounded-field border border-border bg-input px-3 py-2 text-caption" />
          </Field>
          <Field label="Career objective (next 3 to 5 years)">
            <textarea value={f.careerObjective} onChange={set("careerObjective")} rows={2} placeholder="What you are working towards" className="w-full rounded-field border border-border bg-input px-3 py-2 text-caption" />
          </Field>
          <Field label={`Why do you want to join ${COMPANY_INFO.name}?`}>
            <textarea value={f.whyJoin} onChange={set("whyJoin")} rows={2} placeholder="Your reasons" className="w-full rounded-field border border-border bg-input px-3 py-2 text-caption" />
          </Field>
        </section>

        <section className="space-y-3">
          <h2 className="text-overline text-primary">Resume / CV</h2>
          {cv ? (
            <div className="flex items-center justify-between gap-3 rounded-field border border-border bg-muted/40 px-3 py-2">
              <span className="inline-flex items-center gap-2 text-caption text-foreground truncate">
                <FileText className="w-4 h-4 shrink-0 text-primary" />
                <span className="truncate">{cv.name}</span>
              </span>
              <button type="button" onClick={() => setCv(null)} className="text-muted-foreground hover:text-crit" aria-label="Remove CV">
                <X className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-field border border-dashed border-border px-3 py-4 text-caption text-muted-foreground hover:border-primary hover:text-foreground">
              <Paperclip className="w-4 h-4" />
              {cvBusy ? "Uploading." : "Attach your CV (PDF or photo, up to 10 MB)"}
              <input
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/*"
                className="hidden"
                disabled={cvBusy}
                onChange={(e) => { uploadCv(e.target.files?.[0] ?? null); e.target.value = ""; }}
              />
            </label>
          )}
          {cvError && <p className="text-caption text-crit">{cvError}</p>}
        </section>

        <section className="space-y-3">
          <h2 className="text-overline text-primary">Declaration</h2>
          <label className="flex items-start gap-2 text-caption">
            <input type="checkbox" className="mt-0.5" checked={f.declaration === "Yes"} onChange={(e) => setF((p) => ({ ...p, declaration: e.target.checked ? "Yes" : "" }))} />
            <span>I declare that the information provided is true and correct to the best of my knowledge.</span>
          </label>
          <Field label="Signature (type your full name)"><Input value={f.signature} onChange={set("signature")} placeholder="Your full name" /></Field>
        </section>
        <Button type="submit" className="w-full" disabled={busy || cvBusy}>{busy ? "Submitting." : "Submit application"}</Button>
      </form>
    </PublicFormShell>
  );
}
