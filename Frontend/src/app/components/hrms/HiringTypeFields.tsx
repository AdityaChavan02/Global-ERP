import { Label } from "../ui/label";
import { Input } from "../ui/input";
import { Combobox } from "../ui/combobox";

export const HIRING_OPTIONS = [
  { value: "INTERN", label: "Intern", hint: "Fixed-duration contract" },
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
          onChange={(v) => onChange({ hiringType: v, months: v === "INTERN" || v === "JUNIOR" ? months || "6" : "" })}
          options={HIRING_OPTIONS}
          placeholder="Select the kind of hiring"
          searchPlaceholder="Search..."
        />
      </div>
      {(hiringType === "INTERN" || hiringType === "JUNIOR") && (
        <div className="space-y-1">
          <Label>{hiringType === "INTERN" ? "Contract length (months)" : "Probation (months)"}</Label>
          <Input type="number" min={1} max={60} value={months} onChange={(e) => onChange({ hiringType, months: e.target.value })} />
          <p className="text-caption text-muted-foreground">
            {hiringType === "INTERN"
              ? "Interns are on a fixed-duration contract that ends after these months."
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
    ...(hiringType === "INTERN" ? { contractMonths: m } : {}),
    ...(hiringType === "JUNIOR" ? { probationMonths: m } : {}),
  };
}
