import { Mail, Phone } from "lucide-react";
import { notify } from "../ui/notify";

/** An email icon that opens the mail app, and a call icon that copies the number and starts the call. */
export default function ContactLinks({ email, phone }: { email?: string | null; phone?: string | null }) {
  const call = () => {
    if (!phone) return;
    // The number is copied first, so it can be pasted into any other app; then the phone's dialler opens.
    try { void navigator.clipboard?.writeText(phone).then(() => notify.success("Number copied.")).catch(() => undefined); } catch { /* the call still goes ahead */ }
    window.location.href = `tel:${phone.replace(/[^\d+]/g, "")}`;
  };
  const icon = "flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary active:bg-primary/20";
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-caption" onClick={(e) => e.stopPropagation()}>
      {email && (
        <span className="flex min-w-0 items-center gap-2">
          <a href={`mailto:${email}`} aria-label={`Email ${email}`} className={icon}><Mail className="h-4 w-4" /></a>
          <span className="truncate text-foreground">{email}</span>
        </span>
      )}
      {phone && (
        <span className="flex items-center gap-2">
          <button type="button" onClick={call} aria-label={`Call ${phone}`} className={icon}><Phone className="h-4 w-4" /></button>
          <span className="tabular-nums text-foreground">{phone}</span>
        </span>
      )}
    </div>
  );
}
