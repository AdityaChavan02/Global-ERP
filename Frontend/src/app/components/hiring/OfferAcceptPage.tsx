import { COMPANY_INFO } from "../../lib/docTemplates/companyInfo";
import { formatDisplayDate } from "../../utils/dateFormat";
import { useEffect, useState } from "react";
import { useParams } from "react-router";
import PublicFormShell from "../recruitment/PublicFormShell";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Button } from "../ui/button";
import DownloadPdfButton from "../ui/download-pdf-button";
import { buildOfferLetterDoc } from "../../utils/exitFormDocs";
import { buildOfferSalaryRows } from "../../utils/ctcCalculator";
import OfferSalaryTable from "./OfferSalaryTable";
import { publicHiringApi } from "../../services/hiringApi";

type Offer = Awaited<ReturnType<typeof publicHiringApi.getOffer>>["offer"];

export default function OfferAcceptPage() {
  const { token = "" } = useParams();
  const [state, setState] = useState<"loading" | "ready" | "submitted" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const [offer, setOffer] = useState<Offer | null>(null);
  const [name, setName] = useState("");
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [declining, setDeclining] = useState(false);
  const [declined, setDeclined] = useState(false);
  const [reasons, setReasons] = useState<string[]>([]);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");

  const openDecline = () => {
    setDeclining(true); setError(null);
    if (!reasons.length) publicHiringApi.declineReasons().then((r) => r.success && setReasons(r.data)).catch(() => {});
  };
  const decline = async () => {
    if (!reason) { setError("Please choose a reason."); return; }
    setBusy(true);
    try {
      const r = await publicHiringApi.declineOffer(token, reason, note.trim());
      if (r.success) setDeclined(true); else setError(r.error ?? "We couldn't record your reply just now. Please try again.");
    } catch { setError("Could not reach the server."); }
    finally { setBusy(false); }
  };

  useEffect(() => {
    let alive = true;
    publicHiringApi.getOffer(token)
      .then((r) => {
        if (!alive) return;
        if (!r.success) { setState("error"); setError(r.error ?? null); return; }
        setOffer(r.offer);
        setName(r.offer.acceptanceName ?? r.offer.candidateName ?? "");
        setState(r.offer.acceptedAt ? "submitted" : "ready");
      })
      .catch(() => { if (alive) { setState("error"); setError("Could not load the offer."); } });
    return () => { alive = false; };
  }, [token]);

  const accept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !agree) { setError("Type your full name and confirm to accept."); return; }
    setBusy(true);
    try {
      const r = await publicHiringApi.acceptOffer(token, name.trim());
      if (r.success) setState("submitted");
      else setError(r.error ?? "We couldn't record your acceptance just now. Please try again.");
    } catch {
      setError("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  };

  const ctcRows = offer
    ? buildOfferSalaryRows(Number(String(offer.annualCtc).replace(/[^\d.]/g, "")) || 0, { policy: offer.policy })
    : [];

  return (
    <PublicFormShell
      title="Offer of Employment"
      subtitle={offer ? `${offer.designation}${offer.department ? ` - ${offer.department}` : ""}` : undefined}
      state={state}
      errorMessage={error}
    >
      {offer && (
        <form onSubmit={accept} className="space-y-5">
          <div className="rounded-field border border-border bg-muted/40 p-4 space-y-2 text-caption">
            <Row label="Candidate" value={offer.candidateName} />
            <Row label="Designation" value={offer.designation} />
            <Row label="Department" value={offer.department} />
            <Row label="Annual CTC" value={`INR ${offer.annualCtc}`} />
            <Row label="Date of joining" value={formatDisplayDate(offer.joiningDate)} />
            {offer.offerLetterNumber && <Row label="Offer letter no." value={offer.offerLetterNumber} />}
          </div>

          <OfferSalaryTable rows={ctcRows} />

          <DownloadPdfButton
            filename={`offer-letter-${offer.candidateName.replace(/\s+/g, "-")}`}
            label="Download the offer letter"
            html={() => buildOfferLetterDoc(offer, { rows: ctcRows })}
          />
          <p className="text-caption text-muted-foreground">
            By accepting, you confirm your intent to join {COMPANY_INFO.name} on the terms above. This
            acceptance and its timestamp are recorded.
          </p>
          <div className="space-y-1">
            <Label className="text-caption">Type your full name to sign</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your full name" />
          </div>
          <label className="flex items-start gap-2 text-caption text-foreground">
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5" />
            I accept this offer of employment.
          </label>
          {error && state === "ready" && (
            <div className="rounded-field border border-crit/20 bg-crit-soft px-3 py-2 text-caption text-crit">{error}</div>
          )}
          <Button type="submit" className="w-full" disabled={busy}>{busy ? "Submitting." : "Accept the offer"}</Button>
        </form>
      )}
      {offer && state === "ready" && (
        <div className="mt-6 border-t border-border pt-4 space-y-3">
          {declined ? (
            <p className="text-caption text-foreground">Thank you for letting us know. We have recorded your reply and HR has been told.</p>
          ) : !declining ? (
            <button type="button" onClick={openDecline} className="text-caption text-muted-foreground underline">I am not able to accept this offer</button>
          ) : (
            <div className="space-y-2">
              <Label className="text-caption">Why are you not accepting?</Label>
              <select value={reason} onChange={(e) => setReason(e.target.value)} className="w-full rounded-field border border-border bg-background px-3 py-2 text-caption">
                <option value="">Choose a reason</option>
                {reasons.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
              <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Anything you would like to add (optional)" />
              {error && <div className="rounded-field border border-crit/20 bg-crit-soft px-3 py-2 text-caption text-crit">{error}</div>}
              <div className="flex gap-2">
                <Button type="button" variant="outline" onClick={decline} disabled={busy}>{busy ? "Sending." : "Decline the offer"}</Button>
                <Button type="button" variant="ghost" onClick={() => setDeclining(false)} disabled={busy}>Back</Button>
              </div>
            </div>
          )}
        </div>
      )}
    </PublicFormShell>
  );
}

function Row({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-foreground font-medium text-right">{value || "-"}</span>
    </div>
  );
}
