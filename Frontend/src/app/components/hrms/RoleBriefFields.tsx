import { Label } from "../ui/label";
import { Input } from "../ui/input";
import { Combobox } from "../ui/combobox";

export interface BriefForm {
  workMode: string; workLocation: string; workingHours: string; ctcMin: string; ctcMax: string;
  roleSummary: string; responsibilities: string; requirements: string;
}
export const emptyBrief: BriefForm = { workMode: "", workLocation: "Pune", workingHours: "", ctcMin: "", ctcMax: "", roleSummary: "", responsibilities: "", requirements: "" };

const MODES = [
  { value: "ONSITE", label: "On site", hint: "Works at our premises" },
  { value: "HYBRID", label: "Hybrid", hint: "Part office, part remote" },
  { value: "OFFSITE", label: "Off site", hint: "Works at client or field locations" },
];
const HOURS = ["9:30 AM to 6:00 PM, Monday to Saturday", "8:00 AM to 8:00 PM, in shifts", "9:00 AM to 6:00 PM, Monday to Friday", "Shift based (day and night)"];
const PLACES = ["Pune", "Bhosari, Pune", "Pimpri-Chinchwad", "Client site", "Remote"];

export const briefPayload = (f: BriefForm) => ({
  workMode: f.workMode || undefined, workLocation: f.workLocation.trim() || undefined, workingHours: f.workingHours.trim() || undefined,
  ctcMin: f.ctcMin ? Number(f.ctcMin) : undefined, ctcMax: f.ctcMax ? Number(f.ctcMax) : undefined,
  roleSummary: f.roleSummary.trim() || undefined, responsibilities: f.responsibilities.trim() || undefined, requirements: f.requirements.trim() || undefined,
});

export const briefFromRole = (r: Partial<{ workMode: string | null; workLocation: string | null; workingHours: string | null; ctcMin: number | null; ctcMax: number | null; roleSummary: string | null; responsibilities: string | null; requirements: string | null }>): BriefForm => ({
  workMode: r.workMode ?? "", workLocation: r.workLocation ?? "Pune", workingHours: r.workingHours ?? "", ctcMin: r.ctcMin ? String(r.ctcMin) : "", ctcMax: r.ctcMax ? String(r.ctcMax) : "",
  roleSummary: r.roleSummary ?? "", responsibilities: r.responsibilities ?? "", requirements: r.requirements ?? "",
});

const area = "w-full rounded-field border border-border bg-background px-3 py-2 text-caption resize-none";

/** What the candidate is told before the application form: pay range, work mode, hours, duties. */
export default function RoleBriefFields({ value, onChange }: { value: BriefForm; onChange: (v: BriefForm) => void }) {
  const set = (k: keyof BriefForm, v: string) => onChange({ ...value, [k]: v });
  return (
    <div className="space-y-3 rounded-field border border-border p-3">
      <div className="text-label text-foreground">Details sent to the candidate</div>
      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1"><Label>Tentative CTC from (INR per year)</Label><Input inputMode="numeric" value={value.ctcMin} onChange={(e) => set("ctcMin", e.target.value.replace(/[^\d]/g, ""))} placeholder="e.g. 300000" /></div>
        <div className="space-y-1"><Label>to (INR per year)</Label><Input inputMode="numeric" value={value.ctcMax} onChange={(e) => set("ctcMax", e.target.value.replace(/[^\d]/g, ""))} placeholder="e.g. 400000" /></div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1"><Label>Work mode</Label><Combobox value={value.workMode} onChange={(v) => set("workMode", v)} options={MODES} placeholder="On site, hybrid or off site" searchPlaceholder="Search..." /></div>
        <div className="space-y-1"><Label>Place of work</Label><Combobox value={value.workLocation} onChange={(v) => set("workLocation", v)} options={PLACES} allowCreate placeholder="Select or type" searchPlaceholder="Search or type..." /></div>
      </div>
      <div className="space-y-1"><Label>Working hours</Label><Combobox value={value.workingHours} onChange={(v) => set("workingHours", v)} options={HOURS} allowCreate placeholder="Select or type" searchPlaceholder="Search or type..." /></div>
      <div className="space-y-1"><Label>About the role</Label><textarea className={area} rows={2} value={value.roleSummary} onChange={(e) => set("roleSummary", e.target.value)} placeholder="Two or three lines about the role" /></div>
      <div className="space-y-1"><Label>Roles and responsibilities</Label><textarea className={area} rows={3} value={value.responsibilities} onChange={(e) => set("responsibilities", e.target.value)} placeholder="One duty per line" /></div>
      <div className="space-y-1"><Label>What we are looking for</Label><textarea className={area} rows={3} value={value.requirements} onChange={(e) => set("requirements", e.target.value)} placeholder="Qualification, experience, skills" /></div>
    </div>
  );
}
