import { useEffect, useMemo, useState } from "react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./ui/table";
import { useLiveRefresh } from "../hooks/useLiveRefresh";
import { KeyRound, Mail, ShieldAlert } from "lucide-react";
import PageContainer from "./shell/PageContainer";
import { Card, CardContent } from "./ui/card";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Badge } from "./ui/badge";
import { notify } from "./ui/notify";
import { accountAccessApi, AccessEvent } from "../services/accountAccessApi";
import { Hint } from "./ui/hint";

const TYPE_LABEL: Record<string, string> = {
  LOGIN_DETAILS_SENT: "Login details sent",
  FORGOT_PASSWORD_REQUESTED: "Forgot-password request",
  ADMIN_FORCE_RESET: "Forced reset",
};
const TYPE_ICON: Record<string, typeof Mail> = {
  LOGIN_DETAILS_SENT: Mail,
  FORGOT_PASSWORD_REQUESTED: KeyRound,
  ADMIN_FORCE_RESET: KeyRound,
};
const fmt = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

/**
 * Account-credential operations, and only that: force a reset for any
 * login, and the access-event log. No password or reset code is ever
 * readable here - password_hash and codeHash are one-way; there is nothing
 * to show even if this dashboard wanted to.
 */
export default function SystemAdminDashboard() {
  const [rows, setRows] = useState<AccessEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState("");

  const [resetEmpno, setResetEmpno] = useState("");
  const [resetting, setResetting] = useState(false);

  const load = (silent = false) => {
    if (silent) setRefreshing(true); else setLoading((v) => v);
    return accountAccessApi.listLog()
      .then((r) => { if (r.success) setRows(r.data); })
      .catch(() => {})
      .finally(() => { setLoading(false); setRefreshing(false); });
  };
  useLiveRefresh(() => load(true));

  useEffect(() => {
    let alive = true;
    accountAccessApi.listLog()
      .then((r) => { if (alive && r.success) setRows(r.data); })
      .catch(() => {})
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => r.name.toLowerCase().includes(q) || r.empno.toLowerCase().includes(q) || r.sentToEmail.toLowerCase().includes(q));
  }, [rows, search]);

  const handleForceReset = async () => {
    const empno = resetEmpno.trim().toUpperCase();
    if (!empno) { notify.error("Enter an employee number."); return; }
    setResetting(true);
    try {
      const res = await accountAccessApi.forceReset(empno);
      if (res.success) {
        notify.success(`New login details sent for ${empno}.`);
        setResetEmpno("");
        load(true);
      } else {
        notify.error("Could not reset that login.");
      }
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "Could not reach the server.");
    } finally {
      setResetting(false);
    }
  };

  return (
    <PageContainer title="System Admin">
      <div className="space-y-6">
        <div className="flex items-start gap-2.5 rounded-card border border-warn/30 bg-warn-soft px-4 py-3 text-caption text-warn">
          <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
          <span>Credential operations only. Passwords are one-way hashed - there is no view here, or anywhere, that shows an existing password.</span>
        </div>

        <Card className="border-border max-w-xl">
          <CardContent className="pt-6 space-y-3">
            <div className="text-overline text-muted-foreground">Force a password reset</div>
            <div className="flex justify-end"><Hint>Generates a fresh temporary password and emails it to that person's registered address. They'll be asked to set their own on next sign-in.</Hint></div>
            <div className="flex items-end gap-2">
              <div className="flex-1 space-y-1">
                <Label className="text-caption">Employee number</Label>
                <Input value={resetEmpno} onChange={(e) => setResetEmpno(e.target.value)} placeholder="e.g. AS2124" />
              </div>
              <Button onClick={handleForceReset} disabled={resetting}>
                {resetting ? "Sending..." : "Reset login"}
              </Button>
            </div>
          </CardContent>
        </Card>

        <div className="flex items-center justify-between">
          <div className="text-overline text-muted-foreground">Access event log</div>
          <div className="flex items-center gap-2">
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, EMPNO, email..." className="w-64 h-8 text-caption" />
          </div>
        </div>

        <div className="bg-card rounded-card overflow-hidden">
          <div className="overflow-x-auto">
            <Table className="w-full text-caption">
              <TableHeader>
                <TableRow className="bg-muted/60 text-overline text-muted-foreground">
                  <TableHead className="px-3 py-2 text-left font-medium">Event</TableHead>
                  <TableHead className="px-3 py-2 text-left font-medium">Employee</TableHead>
                  <TableHead className="px-3 py-2 text-left font-medium">Sent to</TableHead>
                  <TableHead className="px-3 py-2 text-left font-medium">Initiated by</TableHead>
                  <TableHead className="px-3 py-2 text-left font-medium">When</TableHead>
                  <TableHead className="px-3 py-2 text-left font-medium">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow><TableCell colSpan={6} className="px-3 py-10 text-center text-muted-foreground">Loading...</TableCell></TableRow>
                ) : shown.length === 0 ? (
                  <TableRow><TableCell colSpan={6} className="px-3 py-10 text-center text-muted-foreground">No credential events match.</TableCell></TableRow>
                ) : (
                  shown.map((r) => {
                    const Icon = TYPE_ICON[r.type] ?? KeyRound;
                    return (
                      <TableRow key={r.id} className="border-t border-border">
                        <TableCell className="px-3 py-2">
                          <span className="inline-flex items-center gap-1.5 text-foreground">
                            <Icon className="h-3.5 w-3.5 text-muted-foreground" /> {TYPE_LABEL[r.type] ?? r.type}
                          </span>
                        </TableCell>
                        <TableCell className="px-3 py-2">
                          <div className="text-foreground">{r.name}</div>
                          <div className="text-muted-foreground">{r.empno}</div>
                        </TableCell>
                        <TableCell className="px-3 py-2 text-muted-foreground">{r.sentToEmail}</TableCell>
                        <TableCell className="px-3 py-2 text-muted-foreground">{r.initiatedByEmpno ?? "Self-service"}</TableCell>
                        <TableCell className="px-3 py-2 tabular text-muted-foreground">{fmt(r.createdAt)}</TableCell>
                        <TableCell className="px-3 py-2">
                          {r.type === "FORGOT_PASSWORD_REQUESTED" ? (
                            r.completedAt ? <Badge variant="success">Completed</Badge>
                              : r.expired ? <Badge variant="critical">Ended, not used</Badge>
                              : <Badge variant="warning">Awaiting code</Badge>
                          ) : (
                            <Badge variant="secondary">Sent</Badge>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      </div>
    </PageContainer>
  );
}
