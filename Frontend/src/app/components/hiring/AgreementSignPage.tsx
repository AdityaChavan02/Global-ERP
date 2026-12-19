import { COMPANY_INFO } from "../../lib/docTemplates/companyInfo";
import { useEffect, useState } from "react";
import { useParams } from "react-router";
import PublicFormShell from "../recruitment/PublicFormShell";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Button } from "../ui/button";
import DownloadPdfButton from "../ui/download-pdf-button";
import { buildAgreementDoc } from "../../utils/exitFormDocs";
import { publicHiringApi } from "../../services/hiringApi";

type Ag = Awaited<ReturnType<typeof publicHiringApi.getAgreement>>["agreement"];

export default function AgreementSignPage() {
  const { token = "" } = useParams();
  const [state, setState] = useState<"loading" | "ready" | "submitted" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const [ag, setAg] = useState<Ag | null>(null);
  const [name, setName] = useState("");
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    publicHiringApi.getAgreement(token)
      .then((r) => {
        if (!alive) return;
        if (!r.success) { setState("error"); setError(r.error ?? null); return; }
        setAg(r.agreement);
        setName(r.agreement.candidateSignatureName ?? r.agreement.candidateName ?? "");
        setState(r.agreement.candidateSignedAt ? "submitted" : "ready");
      })
      .catch(() => { if (alive) { setState("error"); setError("Could not load the agreement."); } });
    return () => { alive = false; };
  }, [token]);

  const sign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !agree) { setError("Type your full name and confirm to sign."); return; }
    setBusy(true);
    try {
      const r = await publicHiringApi.signAgreement(token, name.trim());
      if (r.success) setState("submitted");
      else setError(r.error ?? "We couldn't record your signature just now. Please try again.");
    } catch {
      setError("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <PublicFormShell
      title="Employment Agreement"
      subtitle={ag ? `${ag.designation || "Role"}${ag.department ? ` - ${ag.department}` : ""}` : undefined}
      state={state}
      errorMessage={error}
    >
      {ag && (
        <form onSubmit={sign} className="space-y-5">
          <div className="rounded-field border border-border bg-muted/40 p-4 space-y-2 text-caption">
            <div className="flex justify-between"><span className="text-muted-foreground">Employee</span><span className="text-foreground font-medium">{ag.candidateName}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Designation</span><span className="text-foreground font-medium">{ag.designation || "-"}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Date of joining</span><span className="text-foreground font-medium">{ag.joiningDate || "-"}</span></div>
            <div className="flex justify-between border-t border-border pt-2">
              <span className="text-muted-foreground">Signed by the CEO</span>
              <span className="text-foreground font-medium">{ag.ceoSignatureName || "-"}{ag.ceoSignedAt ? ` (${new Date(ag.ceoSignedAt).toLocaleDateString("en-GB")})` : ""}</span>
            </div>
          </div>
          <DownloadPdfButton
            filename={`employment-agreement-${ag.candidateName.replace(/\s+/g, "-")}`}
            label="Download the agreement"
            html={() => buildAgreementDoc(ag as unknown as Record<string, unknown>)}
          />
          <p className="text-caption text-muted-foreground">
            This is your employment agreement with {COMPANY_INFO.name} and Build. Your typed name below is your
            signature; it is recorded with a timestamp.
          </p>
          <div className="space-y-1">
            <Label className="text-caption">Type your full name to sign</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your full name" />
          </div>
          <label className="flex items-start gap-2 text-caption text-foreground">
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5" />
            I have read and agree to the terms of this employment agreement.
          </label>
          {error && state === "ready" && (
            <div className="rounded-field border border-crit/20 bg-crit-soft px-3 py-2 text-caption text-crit">{error}</div>
          )}
          <Button type="submit" className="w-full" disabled={busy}>{busy ? "Submitting." : "Sign the agreement"}</Button>
        </form>
      )}
    </PublicFormShell>
  );
}
