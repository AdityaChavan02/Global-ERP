import { useEffect, useState } from "react";

export const CORRECTION_REASONS = [
  "Wrong punch in",
  "Wrong punch out",
  "Forgot to punch",
  "Machine or fingerprint problem",
  "Other",
] as const;

/**
 * Reason for an attendance correction: pick a short reason, add detail if wanted.
 * `value` is the finished note ("Wrong punch in - details"), so callers keep one string.
 */
export function CorrectionReason({ value, onChange, className = "" }: { value: string; onChange: (note: string) => void; className?: string }) {
  const [reason, setReason] = useState("");
  const [detail, setDetail] = useState("");

  useEffect(() => {
    if (value === "") { setReason(""); setDetail(""); }
  }, [value]);

  const push = (r: string, d: string) => onChange(r ? (d.trim() ? `${r} - ${d.trim()}` : r === "Other" ? " " : r) : "");
  const field = "w-full rounded-field border border-border bg-input-background px-3 py-2 text-body outline-none focus:border-primary";

  return (
    <div className={`space-y-2 ${className}`}>
      <select
        value={reason}
        onChange={(e) => { setReason(e.target.value); push(e.target.value, detail); }}
        className={field}
        aria-label="Reason for the correction"
      >
        <option value="">Select a reason</option>
        {CORRECTION_REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
      </select>
      {reason && (
        <input
          value={detail}
          onChange={(e) => { setDetail(e.target.value); push(reason, e.target.value); }}
          placeholder={reason === "Other" ? "Write the reason" : "Add detail"}
          className={field}
        />
      )}
    </div>
  );
}
