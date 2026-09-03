import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import PublicFormShell from "./PublicFormShell";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Button } from "../ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { publicRecruitmentFormApi } from "../../services/recruitmentApi";

const MARITAL = ["Single", "Married", "Other"];

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <Label className="text-caption">{label}</Label>
      {children}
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
    maritalStatus: "", languagesKnown: "", currentAddress: "", permanentAddress: "",
    totalExperience: "", relevantExperience: "", currentCompany: "", currentDesignation: "",
    noticePeriod: "", currentCtc: "", expectedCtc: "", availableToJoin: "", willingToRelocate: "",
    keySkills: "", certifications: "", majorProjects: "", education: "", employmentHistory: "",
    keyStrengths: "", areasForDevelopment: "", careerObjective: "", whyJoin: "",
  });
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
        setState(res.form.submittedAt ? "submitted" : "ready");
      })
      .catch(() => { if (alive) { setState("error"); setErrorMessage("Could not load the form."); } });
    return () => { alive = false; };
  }, [token]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.fullName.trim() || !f.email.trim() || !f.mobile.trim()) {
      setErrorMessage("Full name, email and mobile number are required.");
      return;
    }
    setBusy(true);
    try {
      const res = await publicRecruitmentFormApi.submit(token, f);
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
            <Field label="Current CTC"><Input value={f.currentCtc} onChange={set("currentCtc")} placeholder="Annual, in INR" /></Field>
            <Field label="Expected CTC"><Input value={f.expectedCtc} onChange={set("expectedCtc")} placeholder="Annual, in INR" /></Field>
            <Field label="Willing to relocate"><Input value={f.willingToRelocate} onChange={set("willingToRelocate")} placeholder="Yes / No / preferred location" /></Field>
          </div>
          <Field label="Education (qualification, institute, year, score)">
            <textarea value={f.education} onChange={set("education")} rows={3} placeholder="One qualification per line" className="w-full rounded-field border border-border bg-input px-3 py-2 text-caption" />
          </Field>
          <Field label="Employment history (company, designation, dates, responsibilities)">
            <textarea value={f.employmentHistory} onChange={set("employmentHistory")} rows={3} placeholder="One role per line" className="w-full rounded-field border border-border bg-input px-3 py-2 text-caption" />
          </Field>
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
          <Field label="Why do you want to join [Company Name]?">
            <textarea value={f.whyJoin} onChange={set("whyJoin")} rows={2} placeholder="Your reasons" className="w-full rounded-field border border-border bg-input px-3 py-2 text-caption" />
          </Field>
        </section>

        <p className="text-caption text-muted-foreground">
          By submitting, you confirm the information provided is true and correct to the best of your knowledge.
        </p>
        <Button type="submit" className="w-full" disabled={busy}>{busy ? "Submitting." : "Submit application"}</Button>
      </form>
    </PublicFormShell>
  );
}
