import { Label } from "../ui/label";
import { Input } from "../ui/input";
import { Combobox } from "../ui/combobox";

export const HIRING_OPTIONS = [
  { value: "INTERN", label: "Intern", hint: "Fixed-duration contract" },
  { value: "APPRENTICE", label: "Apprentice", hint: "Fixed-duration training" },
  { value: "JUNIOR", label: "Junior", hint: "Probation, then permanent" },
  { value: "MANAGER", label: "Manager", hint: "Permanent" },
  { value: "PERMANENT", label: "Other permanent role", hint: "Permanent" },
];

export const hiringLabel = (t: string | null | undefined) => HIRING_OPTIONS.find((o) => o.value === t)?.label ?? "";

/** The kind of hiring. Interns get a contract length, juniors a probation length. Interns and juniors have the same product access. */
export default function HiringTypeFields({
  hiringType, months, onChange,
}: { hiringType: string; months: string; onChange: (v: { hiringType: string; months: string }) => void }) {
  return (
    <div className="space-y-2">
      <div className="space-y-1">
        <Label>Kind of hiring</Label>
        <Combobox
          value={hiringType}
          onChange={(v) => onChange({ hiringType: v, months: v === "INTERN" || v === "APPRENTICE" || v === "JUNIOR" ? months || "6" : "" })}
          options={HIRING_OPTIONS}
          placeholder="Select the kind of hiring"
          searchPlaceholder="Search..."
        />
      </div>
      {(hiringType === "INTERN" || hiringType === "APPRENTICE" || hiringType === "JUNIOR") && (
        <div className="space-y-1">
          <Label>{hiringType === "JUNIOR" ? "Probation (months)" : hiringType === "APPRENTICE" ? "Apprenticeship length (months)" : "Contract length (months)"}</Label>
          <Input type="number" min={1} max={60} value={months} onChange={(e) => onChange({ hiringType, months: e.target.value })} />
          <p className="text-caption text-muted-foreground">
            {hiringType === "INTERN"
              ? "Interns are on a fixed-duration contract that ends after these months."
              : hiringType === "APPRENTICE"
                ? "Apprentices are engaged for a fixed period of training, with a stipend."
                : "After probation the junior is converted to a permanent employee."}
          </p>
        </div>
      )}
    </div>
  );
}

/** Splits the single "months" box into the right API field for the kind of hiring. */
export function hiringPayload(hiringType: string, months: string) {
  const m = Math.max(1, Math.min(60, parseInt(months) || 6));
  return {
    hiringType: hiringType || undefined,
    ...(hiringType === "INTERN" || hiringType === "APPRENTICE" ? { contractMonths: m } : {}),
    ...(hiringType === "JUNIOR" ? { probationMonths: m } : {}),
  };
}
