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
      else setError(r.error ?? "Could not record your acceptance.");
    } catch {
      setError("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  };

  const ctcRows = offer
    ? buildOfferSalaryRows(Number(String(offer.annualCtc).replace(/[^\d.]/g, "")) || 0)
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
            <Row label="Date of joining" value={offer.joiningDate} />
            {offer.offerLetterNumber && <Row label="Offer letter no." value={offer.offerLetterNumber} />}
          </div>

          <OfferSalaryTable rows={ctcRows} />

          <DownloadPdfButton
            filename={`offer-letter-${offer.candidateName.replace(/\s+/g, "-")}`}
            label="Download the offer letter"
            html={() => buildOfferLetterDoc(offer, { rows: ctcRows })}
          />
          <p className="text-caption text-muted-foreground">
            By accepting, you confirm your intent to join Your Company Name Design and Build on the terms above. This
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
