import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { ExternalLink, FileText } from "lucide-react";
import PublicFormShell from "./PublicFormShell";
import { Button } from "../ui/button";
import { request } from "../../services/apiClient";

interface Brief {
  company: string; website: string; candidateName: string; title: string; department: string | null; hiringType: string | null;
  contractMonths: number | null; probationMonths: number | null; workMode: string | null; workLocation: string | null; workingHours: string | null;
  ctc: string; roleSummary: string | null; responsibilities: string | null; requirements: string | null; jdFileUrl: string | null;
}

const Row = ({ k, v }: { k: string; v?: string | null }) => v ? (
  <div className="grid grid-cols-[9rem_1fr] gap-3 py-2 border-b border-border/60 last:border-0">
    <span className="text-caption text-muted-foreground">{k}</span><span className="text-body text-foreground font-medium">{v}</span>
  </div>
) : null;
const Block = ({ h, v }: { h: string; v?: string | null }) => v ? (
  <div className="space-y-1"><h3 className="text-label text-primary">{h}</h3><p className="text-body text-foreground whitespace-pre-wrap">{v}</p></div>
) : null;

/** The page a candidate lands on from the role-details email: read the role and the tentative pay, then accept or decline. */
export default function RoleBriefPage() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const [brief, setBrief] = useState<Brief | null>(null);
  const [status, setStatus] = useState<string>("WAITING");
  const [state, setState] = useState<"loading" | "ready" | "submitted" | "error">("loading");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<"accept" | "decline" | null>(null);

  useEffect(() => {
    if (!token) { setState("error"); setMsg("This link is not valid."); return; }
    request<{ success: boolean; brief: Brief; status: string }>(`/public/role-brief/${token}`)
      .then((r) => { if (r.success) { setBrief(r.brief); setStatus(r.status); setState("ready"); } else { setState("error"); setMsg("This link is not valid."); } })
      .catch(() => { setState("error"); setMsg("This link is not valid or has ended."); });
  }, [token]);

  const send = async (decision: "accept" | "decline") => {
    setBusy(true);
    try {
      const r = await request<{ success: boolean; error?: string }>(`/public/role-brief/${token}`, { method: "POST", body: JSON.stringify({ decision }) });
      if (r.success) { setAnswer(decision); setState("submitted"); } else setMsg(r.error || "Could not save your answer.");
    } catch { setMsg("We couldn't save your answer. Please try again just now. Please try again."); }
    finally { setBusy(false); }
  };

  const kind = brief?.hiringType === "INTERN" ? `Internship${brief.contractMonths ? `, ${brief.contractMonths} months` : ""}` : brief?.hiringType === "APPRENTICE" ? `Apprenticeship${brief.contractMonths ? `, ${brief.contractMonths} months` : ""}` : brief?.hiringType === "JUNIOR" ? `Junior role${brief.probationMonths ? `, ${brief.probationMonths} months probation, then permanent` : ""}` : null;

  return (
    <PublicFormShell
      title={brief ? brief.title : "Role details"}
      subtitle={brief ? `${brief.company}${brief.department ? " · " + brief.department : ""}` : undefined}
      state={state}
      errorMessage={msg}
      submittedExtra={<p className="text-caption text-muted-foreground max-w-sm text-center">{answer === "accept" ? "Thank you. HR will send you the application form shortly." : "Thank you for letting us know. We wish you all the best."}</p>}
    >
      {brief && (
        <div className="space-y-5">
          <p className="text-body text-foreground">Dear {brief.candidateName}, here are the details of the role and the tentative pay. If they suit you, please accept and we will send you the application form.</p>
          <div className="rounded-card border border-border px-4">
            <Row k="Tentative CTC" v={brief.ctc} /><Row k="Kind of role" v={kind} /><Row k="Work mode" v={brief.workMode} /><Row k="Place of work" v={brief.workLocation} /><Row k="Working hours" v={brief.workingHours} />
          </div>
          <Block h="About the role" v={brief.roleSummary} />
          <Block h="Roles and responsibilities" v={brief.responsibilities} />
          <Block h="What we are looking for" v={brief.requirements} />
          <div className="flex flex-wrap gap-4 text-caption">
            {brief.jdFileUrl && <a href={brief.jdFileUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-primary hover:underline"><FileText className="w-3.5 h-3.5" /> Full job description</a>}
            <a href={brief.website} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-primary hover:underline"><ExternalLink className="w-3.5 h-3.5" /> About {brief.company.replace(" Private Limited", "")}</a>
          </div>
          {status !== "WAITING" && <p className="text-caption text-muted-foreground">You have already {status === "ACCEPTED" ? "accepted" : "declined"} this. You can change your answer below.</p>}
          {msg && <p className="text-caption text-crit">{msg}</p>}
          <div className="flex flex-wrap gap-2 pt-2">
            <Button onClick={() => send("accept")} disabled={busy}>I am interested - accept</Button>
            <Button variant="outline" onClick={() => send("decline")} disabled={busy}>Not interested</Button>
          </div>
        </div>
      )}
    </PublicFormShell>
  );
}
