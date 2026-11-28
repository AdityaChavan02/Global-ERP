import { WriteButton } from "../ui/view-only";
import { useEffect, useState } from "react";
import { Trash2, Plus } from "lucide-react";
import { Card, CardContent } from "../ui/card";
import { Input } from "../ui/input";
import { Button } from "../ui/button";
import { notify } from "../ui/notify";
import { hrmsApi } from "../../services/hrmsApi";

/**
 * The shared mailbox of each department. Payslips of people with no personal email (and of all contract workers) go
 * to their department's mailbox, together, in one email.
 */
export default function DepartmentEmailsCard() {
  const [rows, setRows] = useState<{ department: string; email: string }[]>([]);
  const [known, setKnown] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    hrmsApi.getDepartmentEmails()
      .then((r) => { setRows(r.data ?? []); setKnown(r.knownDepartments ?? []); })
      .catch(() => notify.error("Could not load the department emails."))
      .finally(() => setLoading(false));
  }, []);

  const missing = known.filter((k) => !rows.some((r) => r.department.toLowerCase() === k.toLowerCase()));
  const edit = (i: number, patch: Partial<{ department: string; email: string }>) => { setRows((p) => p.map((r, j) => (j === i ? { ...r, ...patch } : r))); setDirty(true); };

  async function save() {
    const clean = rows.map((r) => ({ department: r.department.trim(), email: r.email.trim() })).filter((r) => r.department || r.email);
    const bad = clean.find((r) => !r.department || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.email));
    if (bad) { notify.error(`Check the department and email for "${bad.department || "(blank)"}".`); return; }
    setSaving(true);
    try {
      await hrmsApi.saveDepartmentEmails(clean);
      notify.success("Department emails saved.");
      setDirty(false);
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "Could not save.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="border-border">
      <CardContent className="pt-6 space-y-4">
        <div>
          <div className="text-section font-bold text-foreground">Department Emails</div>
          <p className="text-caption text-muted-foreground mt-0.5 max-w-2xl">
            Payslips of people with no email of their own, and of all contract workers, are sent to their department mailbox in one email with every payslip attached. People with a personal email get their own.
          </p>
        </div>
        {loading ? <div className="text-body text-muted-foreground">Loading...</div> : (
          <div className="space-y-2">
            {rows.map((r, i) => (
              <div key={i} className="flex flex-wrap items-center gap-2">
                <Input className="w-56" value={r.department} onChange={(e) => edit(i, { department: e.target.value })} placeholder="Department" />
                <Input className="flex-1 min-w-64" value={r.email} onChange={(e) => edit(i, { email: e.target.value })} placeholder="department@company.com" inputMode="email" />
                <WriteButton className="p-1.5 rounded-field text-muted-foreground hover:text-destructive hover:bg-destructive/10" aria-label={`Remove ${r.department}`} onClick={() => { setRows((p) => p.filter((_, j) => j !== i)); setDirty(true); }}>
                  <Trash2 className="w-3.5 h-3.5" />
                </WriteButton>
              </div>
            ))}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Button write size="sm" variant="outline" onClick={() => { setRows((p) => [...p, { department: "", email: "" }]); setDirty(true); }}><Plus className="h-3.5 w-3.5 mr-1" />Add department</Button>
              <Button write size="sm" disabled={!dirty || saving} onClick={save}>{saving ? "Saving..." : "Save department emails"}</Button>
            </div>
            {missing.length > 0 && (
              <p className="text-caption text-amber-700 dark:text-amber-400">No email yet for: {missing.join(", ")}. Payslips of people there who have no personal email cannot be sent.</p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
