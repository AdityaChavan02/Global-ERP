import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../ui/dialog";
import { Button } from "../ui/button";
import { hrmsApi, type FeatureNotice } from "../../services/hrmsApi";
import { getCurrentUser } from "../../utils/auth";

/** One-time "what's new" notice. The server sends it only to people the feature applies to, once the admin has switched it on. */
export function WhatsNewDialog() {
  const [notice, setNotice] = useState<FeatureNotice | null>(null);
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  useEffect(() => {
    if (!getCurrentUser()?.employee_id) return;
    hrmsApi.getMyFeatures().then((r) => setNotice(r.data?.whatsNew?.[0] ?? null)).catch(() => undefined);
  }, []);
  if (!notice) return null;
  const done = (open?: boolean) => {
    hrmsApi.markFeatureSeen(notice.id).catch(() => undefined);
    setNotice(null);
    if (open && notice.id === "dsi") { navigate("/hrms/my-dsi"); return; }
    if (open && notice.id === "mgmt_tasks") { navigate("/hrms/my-mgmt-tasks"); return; }
    if (open) { const sp = new URLSearchParams(params); sp.set("empProfile", getCurrentUser()!.employee_id!); sp.set("tab", "advance"); setParams(sp); }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && done()}>
      <DialogContent className="max-w-md max-md:top-3 max-md:translate-y-0">
        <DialogHeader><DialogTitle>{notice.title}</DialogTitle></DialogHeader>
        <p className="text-body text-muted-foreground">{notice.body}</p>
        <ol className="list-decimal space-y-1.5 pl-5 text-body text-foreground">{notice.steps.map((s) => <li key={s}>{s}</li>)}</ol>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" onClick={() => done()}>Got it</Button>
          <Button onClick={() => done(true)}>Show me</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
