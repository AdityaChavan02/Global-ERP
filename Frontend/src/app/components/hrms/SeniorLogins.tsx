import { useCallback, useEffect, useState } from "react";
import { request } from "../../services/apiClient";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { notify } from "../ui/notify";

type Login = { id: number; name: string; email: string; role: string };

/** Logins for directors and senior management: one per person, who then chooses their own password. */
export default function SeniorLogins() {
  const [logins, setLogins] = useState<Login[]>([]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("DIRECTOR");
  const [busy, setBusy] = useState(false);
  const [given, setGiven] = useState<{ email: string; code: string } | null>(null);
  const [closing, setClosing] = useState<number | null>(null);

  const load = useCallback(() => {
    request<{ logins: Login[] }>("/senior-logins").then((r) => setLogins(r.logins)).catch((e) => notify.error(e instanceof Error ? e.message : "Could not load."));
  }, []);
  useEffect(load, [load]);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    try { await work(); } catch (e) { notify.error(e instanceof Error ? e.message : "Could not do that."); } finally { setBusy(false); }
  };
  const create = () => run(async () => {
    const r = await request<{ code: string }>("/senior-logins", { method: "POST", body: JSON.stringify({ name, email, role }) });
    setGiven({ email: email.trim().toLowerCase(), code: r.code });
    setName(""); setEmail("");
    load();
  });
  const code = (l: Login) => run(async () => {
    const r = await request<{ code: string }>(`/senior-logins/${l.id}/code`, { method: "POST" });
    setGiven({ email: l.email, code: r.code });
  });
  const close = (l: Login) => run(async () => {
    await request(`/senior-logins/${l.id}/close`, { method: "POST" });
    setClosing(null);
    load();
  });
  const message = given
    ? `Your ClusterHR login: ${given.email}\nOpen ${window.location.origin}, choose "Forgot password?", and use code ${given.code} within 15 minutes to set your own password.`
    : "";

  return (
    <div className="space-y-4">
      <div className="grid gap-2 @3xl:grid-cols-[1fr_1fr_14rem_auto]">
        <Input placeholder="Full name" aria-label="Full name" value={name} onChange={(e) => setName(e.target.value)} />
        <Input type="email" placeholder="Email (their own)" aria-label="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <Select value={role} onValueChange={setRole}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="DIRECTOR">Director</SelectItem>
            <SelectItem value="MANAGEMENT">Senior management</SelectItem>
          </SelectContent>
        </Select>
        <Button write disabled={busy || !name.trim() || !email.trim()} onClick={create}>Add login</Button>
      </div>

      {given && (
        <div className="rounded-card border border-primary bg-primary/5 p-4">
          <div className="text-overline text-muted-foreground">One-time code for {given.email}</div>
          <div className="my-1 font-mono text-display font-bold tracking-widest text-foreground">{given.code}</div>
          <div className="flex gap-2">
            <Button size="sm" onClick={() => navigator.clipboard.writeText(message).then(() => notify.success("Copied."))}>Copy message</Button>
            <Button size="sm" variant="outline" asChild><a href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer">Share on WhatsApp</a></Button>
            <Button size="sm" variant="ghost" onClick={() => setGiven(null)}>Done</Button>
          </div>
        </div>
      )}

      <ul className="divide-y divide-border rounded-card border border-border">
        {logins.map((l) => (
          <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
            <span className="min-w-0">
              <span className="block text-label font-semibold text-foreground">{l.name}</span>
              <span className="block text-caption text-muted-foreground">{l.email} · {l.role === "DIRECTOR" ? "Director" : "Senior management"}</span>
            </span>
            <span className="flex gap-2">
              <Button write size="sm" variant="outline" disabled={busy} onClick={() => code(l)}>New code</Button>
              {closing === l.id
                ? <Button write size="sm" variant="destructive" disabled={busy} onClick={() => close(l)}>Confirm close</Button>
                : <Button write size="sm" variant="ghost" onClick={() => setClosing(l.id)}>Close login</Button>}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
