import { useEffect, useState, useCallback } from "react";
import { request } from "../../services/apiClient";
import { Button } from "../ui/button";
import { Card, CardContent } from "../ui/card";
import { Badge } from "../ui/badge";

import { canEditArea, getCurrentUser } from "../../utils/auth";

interface Agent { id: string; name: string; created_at: string; last_seen_at: string | null; revoked_at: string | null; status: { tallyUp?: boolean; companies?: string[]; version?: string; error?: string | null } }

// An agent that has not reported for 2 minutes counts as offline (it reports every 30 seconds).
const online = (a: Agent) => !a.revoked_at && !!a.last_seen_at && Date.now() - new Date(a.last_seen_at).getTime() < 120_000;
const ago = (d: string | null) => (d ? new Date(d).toLocaleString() : "never");

export default function TallyConnection() {
  const user = getCurrentUser();
  const canEdit = canEditArea(user, "erp_modules");
  const [agents, setAgents] = useState<Agent[]>([]);
  const [code, setCode] = useState<{ code: string; expiresAt: string } | null>(null);
  const [err, setErr] = useState("");
  const load = useCallback(() => request<Agent[]>("/erp/tally/status").then(setAgents).catch((e) => setErr(String(e.message ?? e))), []);
  useEffect(() => { load(); const t = setInterval(load, 15_000); return () => clearInterval(t); }, [load]);

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-4">
      <div>
        <h1 className="text-xl font-semibold">Tally connection</h1>
        <p className="text-sm text-muted-foreground">A small program on the PC that runs Tally reports in here. It only calls out to us, so nothing on that PC is opened to the internet.</p>
      </div>
      {err && <p className="text-sm text-destructive">{err}</p>}
      {canEdit && (
        <Card><CardContent className="flex flex-wrap items-center gap-3 p-4">
          <Button onClick={() => request<{ code: string; expiresAt: string }>("/erp/tally/pairing", { method: "POST" }).then(setCode).catch((e) => setErr(String(e.message ?? e)))}>Connect a new PC</Button>
          {code
            ? <span className="text-sm">Type this code into the agent within 10 minutes: <b className="font-mono text-lg tracking-widest">{code.code}</b></span>
            : <span className="text-sm text-muted-foreground">Gives a one-time code for the agent.</span>}
        </CardContent></Card>
      )}
      {agents.length === 0 && <p className="text-sm text-muted-foreground">No PC is connected yet.</p>}
      {agents.map((a) => (
        <Card key={a.id}><CardContent className="space-y-1 p-4">
          <div className="flex items-center justify-between">
            <b>{a.name}</b>
            <div className="flex items-center gap-2">
              {a.revoked_at ? <Badge variant="outline">Revoked</Badge> : online(a) ? <Badge>Online</Badge> : <Badge variant="outline">Offline</Badge>}
              {canEdit && !a.revoked_at && <Button size="sm" variant="outline" onClick={() => request(`/erp/tally/agents/${a.id}`, { method: "DELETE" }).then(load)}>Disconnect</Button>}
            </div>
          </div>
          <p className="text-sm text-muted-foreground">Last report: {ago(a.last_seen_at)} · Tally {a.status.tallyUp ? "is running" : "not reachable"}{a.status.version ? ` · agent ${a.status.version}` : ""}</p>
          {!!a.status.companies?.length && <p className="text-sm">Open company: {a.status.companies.join(", ")}</p>}
          {a.status.error && <p className="text-sm text-destructive">{a.status.error}</p>}
        </CardContent></Card>
      ))}
    </div>
  );
}
