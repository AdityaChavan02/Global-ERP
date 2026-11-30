import { useCallback, useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { notify } from "../ui/notify";
import { resetPin, saveSignInNumber, signInNumbers, type SignInNumber } from "../../services/pinApi";

/** Administrator: the mobile number each login signs in with, and PIN resets. Hidden from everyone else. */
export default function SignInNumbers() {
  const [rows, setRows] = useState<SignInNumber[] | null>(null);
  const [draft, setDraft] = useState<Record<number, string>>({});
  const [search, setSearch] = useState("");
  const [given, setGiven] = useState<{ name: string; pin: string } | null>(null);

  const load = useCallback(async () => {
    try { setRows((await signInNumbers()).logins); } catch { setRows(null); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  if (!rows) return null;

  const act = async (work: () => Promise<unknown>) => {
    try { await work(); await load(); } catch (e) { notify.error(e instanceof Error ? e.message : "Could not do that."); }
  };
  const save = (r: SignInNumber) => act(async () => { await saveSignInNumber(r.id, draft[r.id] ?? ""); setDraft((d) => { const n = { ...d }; delete n[r.id]; return n; }); notify.success("Number saved."); });
  const reset = (r: SignInNumber) => window.confirm(`Reset the PIN of ${r.name}?`) && act(async () => {
    const out = await resetPin(r.id);
    if (out.startingPin) setGiven({ name: r.name, pin: out.startingPin });
    else notify.success("PIN reset. They use the starting PIN again.");
  });
  const shown = rows.filter((r) => `${r.name} ${r.employeeNo} ${r.mobile}`.toLowerCase().includes(search.trim().toLowerCase()));

  return (
    <Card>
      <CardHeader><CardTitle>Sign-in numbers</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        {given && (
          <div className="rounded-field border border-warn/40 bg-warn-soft px-3 py-2 text-body">
            <span translate="no">{given.name}</span>: <strong className="tabular tracking-widest" translate="no">{given.pin}</strong>
            <button type="button" className="ml-3 text-caption underline" onClick={() => setGiven(null)}>Hide</button>
          </div>
        )}
        <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name or number" className="max-w-sm" />
        <ul className="max-h-96 divide-y divide-border overflow-y-auto">
          {shown.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-2 py-2">
              <div className="min-w-40 flex-1">
                <p className="text-body text-foreground" translate="no">{r.name}</p>
                <p className="text-caption text-muted-foreground">{r.employeeNo} · {r.pinSet ? "PIN set" : "PIN not set"}</p>
              </div>
              <Input aria-label={`Mobile number of ${r.name}`} inputMode="numeric" className="w-36" value={draft[r.id] ?? r.mobile}
                onChange={(e) => setDraft((d) => ({ ...d, [r.id]: e.target.value.replace(/[^0-9]/g, "").slice(0, 10) }))} />
              {draft[r.id] !== undefined && draft[r.id] !== r.mobile
                ? <Button size="sm" onClick={() => save(r)} disabled={draft[r.id].length !== 10}>Save</Button>
                : <Button size="sm" variant="outline" onClick={() => reset(r)}>Reset PIN</Button>}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
