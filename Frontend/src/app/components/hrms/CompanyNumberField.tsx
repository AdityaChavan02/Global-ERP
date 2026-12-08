import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Checkbox } from "../ui/checkbox";

/** Optional company mobile. Ticked = the person signs in with it; otherwise (or when it is empty) with the personal number. */
export function CompanyNumberField({ number, use, onChange }: { number?: string | null; use?: boolean | null; onChange: (next: { companyMobile: string; useCompanyMobile: boolean }) => void }) {
  const digits = (number ?? "").replace(/[^0-9]/g, "").slice(0, 10);
  const on = !!use && digits.length > 0;
  return (
    <div>
      <Label className="text-label">Company number (optional)</Label>
      <Input inputMode="numeric" value={digits} onChange={(e) => {
        const d = e.target.value.replace(/[^0-9]/g, "").slice(0, 10);
        onChange({ companyMobile: d, useCompanyMobile: d ? !!use : false });
      }} />
      <label className={`mt-2 flex items-center gap-2 text-caption ${digits ? "text-foreground" : "text-muted-foreground"}`}>
        <Checkbox checked={on} disabled={!digits} onCheckedChange={(v) => onChange({ companyMobile: digits, useCompanyMobile: v === true })} />
        Sign in with this number
      </label>
    </div>
  );
}
