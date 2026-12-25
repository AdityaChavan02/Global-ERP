import type { ReactNode } from "react";
import { Label } from "../ui/label";
import { Input } from "../ui/input";

export function Field({ label, value, onChange, type = "text", required, options }: { label: string; value: string; onChange: (v: string) => void; type?: string; required?: boolean; options?: (string | [string, string])[] }) {
  const cls = "h-9 w-full rounded-field border border-border bg-background px-3 text-body text-foreground";
  return (
    <div className="space-y-1">
      <Label>{label}{required ? " *" : ""}</Label>
      {options ? (
        <select aria-label={label} className={cls} value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">Choose</option>
          {options.map((o) => { const [v, t] = Array.isArray(o) ? o : [o, o]; return <option key={v} value={v}>{t}</option>; })}
        </select>
      ) : <Input aria-label={label} type={type} value={value} onChange={(e) => onChange(e.target.value)} />}
    </div>
  );
}

export const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="space-y-3">
    <h3 className="text-section font-semibold text-foreground">{title}</h3>
    <div className="grid gap-3 sm:grid-cols-2">{children}</div>
  </section>
);

export const today = () => new Date().toLocaleDateString("en-CA");
export const percent = (a: { present: number; total: number }) => (a.total ? `${Math.round((a.present / a.total) * 100)}% (${a.present} of ${a.total})` : "Not marked yet");
