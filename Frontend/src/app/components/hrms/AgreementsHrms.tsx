import { useCallback, useEffect, useState } from "react";
import { RefreshCw, PenLine, Copy, Check, UserCheck } from "lucide-react";
import PageContainer from "../shell/PageContainer";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Badge } from "../ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "../ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { notify } from "../ui/notify";
import DownloadPdfButton from "../ui/download-pdf-button";
import { buildAgreementDoc } from "../../utils/exitFormDocs";
import { hiringApi, Agreement } from "../../services/hiringApi";
import { approveOnboardingForm } from "../../services/adminApi";
import { getCurrentUser, isCeo } from "../../utils/auth";

const STATUS_VARIANT: Record<string, "secondary" | "warning" | "success" | "default"> = {
  HrApproved: "warning", CeoSigned: "default", CandidateSigned: "success", Completed: "success", Cancelled: "secondary",
};
const STATUS_LABEL: Record<string, string> = {
  HrApproved: "Awaiting CEO", CeoSigned: "Awaiting candidate", CandidateSigned: "Signed by both",
  Completed: "Registered", Cancelled: "Cancelled",
};

export default function AgreementsHrms() {
  const ceo = isCeo(getCurrentUser());
  const [rows, setRows] = useState<Agreement[] | null>(null);
  const [search, setSearch] = useState("");
  const [signId, setSignId] = useState<string | null>(null);
  const [registerFor, setRegisterFor] = useState<Agreement | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const loading = rows === null;

  const load = useCallback(() => {
    hiringApi.listAgreements()
      .then((r) => { if (r.success) setRows(r.data); })
      .catch(() => setRows((prev) => prev ?? []));
  }, []);

  useEffect(() => { load(); }, [load]);

  const shown = (rows ?? []).filter((a) =>
    !search.trim() || `${a.candidateName} ${a.candidateEmail} ${a.designation}`.toLowerCase().includes(search.toLowerCase()),
  );

  const copyLink = async (a: Agreement) => {
    if (!a.candidateToken) { notify.error("No signing link yet."); return; }
    const url = `${window.location.origin}/agreement/${a.candidateToken}`;
    await navigator.clipboard.writeText(url).catch(() => {});
    setCopied(a.id);
    setTimeout(() => setCopied(null), 1500);
  };

  return (
    <PageContainer title="Agreements">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name, email or role" className="w-72" />
          <Button variant="ghost" size="sm" onClick={() => load()}><RefreshCw className="w-3.5 h-3.5" /></Button>
        </div>

        <div className="bg-card border border-border rounded-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-caption">
              <thead>
                <tr className="bg-muted/60 text-overline text-muted-foreground">
                  <th className="text-left font-medium px-3 py-2">Candidate</th>
                  <th className="text-left font-medium px-3 py-2">Role</th>
                  <th className="text-left font-medium px-3 py-2">Joining</th>
                  <th className="text-left font-medium px-3 py-2">Status</th>
                  <th className="text-left font-medium px-3 py-2">Signatures</th>
                  <th className="text-right font-medium px-3 py-2">Action</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={6} className="px-3 py-10 text-center text-muted-foreground">Loading.</td></tr>
                ) : shown.length === 0 ? (
                  <tr><td colSpan={6} className="px-3 py-10 text-center text-muted-foreground">No agreements yet. HR routes one from the Onboarding tab after approving a candidate.</td></tr>
                ) : shown.map((a) => (
                  <tr key={a.id} className="border-t border-border">
                    <td className="px-3 py-2">
                      <div className="text-label text-foreground">{a.candidateName}</div>
                      <div className="text-caption text-muted-foreground">{a.candidateEmail}</div>
                    </td>
                    <td className="px-3 py-2 text-muted-foreground">{a.designation || "-"}{a.department ? ` / ${a.department}` : ""}</td>
                    <td className="px-3 py-2 text-muted-foreground tabular">{a.joiningDate || "-"}</td>
                    <td className="px-3 py-2"><Badge variant={STATUS_VARIANT[a.status] ?? "secondary"}>{STATUS_LABEL[a.status] ?? a.status}</Badge></td>
                    <td className="px-3 py-2 text-caption text-muted-foreground">
                      {a.ceoSignedAt && <div>CEO: {a.ceoSignatureName}</div>}
                      {a.candidateSignedAt && <div>Candidate: {a.candidateSignatureName}</div>}
                      {!a.ceoSignedAt && "-"}
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex items-center justify-end gap-2">
                      <DownloadPdfButton
                        filename={`employment-agreement-${a.candidateName.replace(/\s+/g, "-")}`}
                        label="PDF"
                        variant="ghost"
                        html={() => buildAgreementDoc(a as unknown as Record<string, unknown>)}
                      />
                      {ceo && a.status === "HrApproved" && (
                        <Button size="sm" onClick={() => setSignId(a.id)}><PenLine className="w-3.5 h-3.5" /> Sign</Button>
                      )}
                      {a.status === "CeoSigned" && (
                        <Button size="sm" variant="ghost" onClick={() => copyLink(a)}>
                          {copied === a.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />} {copied === a.id ? "Copied" : "Copy signing link"}
                        </Button>
                      )}
                      {a.status === "CandidateSigned" && !ceo && (
                        <Button size="sm" variant="secondary" onClick={() => setRegisterFor(a)}>
                          <UserCheck className="w-3.5 h-3.5" /> Register in master
                        </Button>
                      )}
                      {a.status === "Completed" && <span className="text-caption text-good">Registered</span>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {signId && <CeoSignDialog agreementId={signId} onClose={() => setSignId(null)} onSigned={() => { setSignId(null); load(); }} />}
      {registerFor && <RegisterDialog agreement={registerFor} onClose={() => setRegisterFor(null)} onDone={() => { setRegisterFor(null); load(); }} />}
    </PageContainer>
  );
}

function CeoSignDialog({ agreementId, onClose, onSigned }: { agreementId: string; onClose: () => void; onSigned: () => void }) {
  const [name, setName] = useState(getCurrentUser()?.name ?? "");
  const [busy, setBusy] = useState(false);
  const sign = async () => {
    if (!name.trim()) { notify.error("Type your full name to sign."); return; }
    setBusy(true);
    try {
      const r = await hiringApi.ceoSign(agreementId, name.trim());
      if (r.success) { notify.success("Agreement signed. The candidate has been emailed the signing link."); onSigned(); }
      else notify.error(r.message || "Could not sign.");
    } catch { notify.error("Could not reach the server."); } finally { setBusy(false); }
  };
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md" centered>
        <DialogHeader><DialogTitle>Sign the employment agreement</DialogTitle></DialogHeader>
        <p className="text-caption text-muted-foreground">Your typed name is your signature and is recorded with a timestamp. The candidate is then emailed the agreement to countersign.</p>
        <div className="space-y-1 mt-3">
          <Label className="text-caption">Full name</Label>
          <Input value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button onClick={sign} disabled={busy}>{busy ? "Signing." : "Sign"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const ROLES = ["JUNIOR", "TEAM_LEADER", "SENIOR_MANAGER", "MANAGEMENT", "HR", "ADMIN"];

function RegisterDialog({ agreement, onClose, onDone }: { agreement: Agreement; onClose: () => void; onDone: () => void }) {
  const [empNo, setEmpNo] = useState("");
  const [role, setRole] = useState("JUNIOR");
  const [busy, setBusy] = useState(false);
  const register = async () => {
    if (!empNo.trim()) { notify.error("Enter an employee number."); return; }
    setBusy(true);
    try {
      const r = await approveOnboardingForm(agreement.onboardingId, empNo.trim(), {
        systemRole: role || undefined,
        loginEmail: agreement.candidateEmail,
      });
      notify.success(`Registered as ${empNo}.${r.login ? ` Login ${r.login.email} created.` : ""}`);
      onDone();
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "Could not register the employee.");
    } finally { setBusy(false); }
  };
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md" centered>
        <DialogHeader><DialogTitle>Register {agreement.candidateName}</DialogTitle></DialogHeader>
        <p className="text-caption text-muted-foreground">
          Both signatures are in. This creates the Master Employee record and the login (released on the joining date).
        </p>
        <div className="space-y-3 mt-3">
          <div className="space-y-1">
            <Label className="text-caption">Employee number</Label>
            <Input value={empNo} onChange={(e) => setEmpNo(e.target.value)} placeholder="e.g. EMP_ELEC_07" autoFocus />
          </div>
          <div className="space-y-1">
            <Label className="text-caption">System role</Label>
            <Select value={role} onValueChange={setRole}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{ROLES.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button onClick={register} disabled={busy}>{busy ? "Registering." : "Register and create login"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
