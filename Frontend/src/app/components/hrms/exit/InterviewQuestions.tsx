import { COMPANY_INFO } from "../../../lib/docTemplates/companyInfo";
import { Input } from "../../ui/input";
import { AREA, asList, asObj, Card, Choices, type Obj } from "./ExitUi";

const REASONS = [
  "Better career opportunity", "Higher education", "Higher compensation", "Relocation",
  "Personal reasons", "Work environment", "Career growth", "Health reasons", "Other",
];
const AREAS = [
  "Job role and responsibilities", "Reporting manager", "Work environment", "Team cooperation",
  "Learning and development", "Career growth opportunities", "Compensation and benefits", "HR support",
];
const RATINGS = ["Excellent", "Good", "Average", "Poor"];
const TEXTS: [string, string][] = [
  ["enjoyedMost", `What did you enjoy most about working at ${COMPANY_INFO.name}?`],
  ["factorsInfluencing", "What factors influenced your decision to leave?"],
  ["improvements", "What improvements would you recommend?"],
  ["additionalComments", "Anything else?"],
];

/** The exit interview itself. The departing employee and HR fill in the same questions. */
export default function InterviewQuestions({ value, onChange }: { value: unknown; onChange: (v: Obj) => void }) {
  const data = asObj(value);
  const reasons = asList<string>(data.reasons);
  const ratings = asObj(data.ratings) as Record<string, string>;
  const set = (k: string, v: unknown) => onChange({ ...data, [k]: v });
  const rated = AREAS.filter((a) => ratings[a]).length;

  return (
    <>
      <Card title="Why are you leaving?">
        <Choices label="Reasons for leaving" options={REASONS} picked={reasons} onPick={(r) => set("reasons", reasons.includes(r) ? reasons.filter((x) => x !== r) : [...reasons, r])} />
        {reasons.includes("Other") && <Input aria-label="Other reason" value={String(data.reasonOther ?? "")} onChange={(e) => set("reasonOther", e.target.value)} placeholder="Please say what" />}
      </Card>

      <Card title="How was it?" aside={<span className="text-caption text-muted-foreground">{rated} of {AREAS.length}</span>}>
        {AREAS.map((a) => (
          <div key={a} className="space-y-1.5">
            <div className="text-body text-foreground">{a}</div>
            <Choices columns={4} label={a} options={RATINGS} picked={ratings[a] ? [ratings[a]] : []} onPick={(r) => set("ratings", { ...ratings, [a]: r })} />
          </div>
        ))}
      </Card>

      <Card title="In your words">
        {TEXTS.map(([k, label]) => (
          <label key={k} className="block space-y-1">
            <span className="text-caption text-muted-foreground">{label}</span>
            <textarea rows={2} value={String(data[k] ?? "")} onChange={(e) => set(k, e.target.value)} className={AREA} />
          </label>
        ))}
        <div className="space-y-1.5">
          <div className="text-body text-foreground">Would you rejoin {COMPANY_INFO.name}?</div>
          <Choices columns={3} label="Would rejoin" options={["Yes", "No", "Maybe"]} picked={data.wouldRejoin ? [String(data.wouldRejoin)] : []} onPick={(v) => set("wouldRejoin", v)} />
        </div>
        <div className="space-y-1.5">
          <div className="text-body text-foreground">Would you recommend it as a workplace?</div>
          <Choices columns={3} label="Would recommend" options={["Yes", "No"]} picked={data.wouldRecommend ? [String(data.wouldRecommend)] : []} onPick={(v) => set("wouldRecommend", v)} />
        </div>
      </Card>
    </>
  );
}
