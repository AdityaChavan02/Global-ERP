import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { percent } from "./shared";

/** A student's own page, outside the staff app. It talks only to /api/student. */
async function call(path: string, body?: object) {
  const res = await fetch(`/api/student${path}`, { method: body ? "POST" : "GET", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.message || "Something went wrong. Please try again."), { status: res.status });
  return data;
}

interface Me {
  profile: Record<string, string | null>;
  courses: { id: string; course: string; batch: string; startDate: string | null; endDate: string | null; timing: string | null; venue: string | null; status: string; marks: number | null; maxMarks: number | null; result: string | null; certificateNo: string | null; placedAt: string | null; placementRole: string | null; attendance: { present: number; total: number } }[];
}
const LABELS: [string, string][] = [["studentNo", "Student no."], ["dateOfBirth", "Date of birth"], ["gender", "Gender"], ["bloodGroup", "Blood group"], ["mobile", "Mobile"], ["email", "Email"], ["presentAddress", "Present address"], ["permanentAddress", "Permanent address"], ["fatherName", "Father"], ["motherName", "Mother"], ["guardianName", "Guardian"], ["guardianMobile", "Guardian's mobile"], ["education", "Education"], ["aadhaar", "Aadhaar"], ["panNo", "PAN"], ["bankAccountNumber", "Bank account"]];

export default function StudentPortal() {
  const [me, setMe] = useState<Me | null>(null);
  const [ready, setReady] = useState(false);
  const [login, setLogin] = useState("");
  const [pin, setPin] = useState("");
  const [ticket, setTicket] = useState<string | null>(null);
  const [again, setAgain] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => call("/me").then(setMe).catch((e) => { setMe(null); if (e.status !== 401) setError(e.message); }).finally(() => setReady(true)), []);
  useEffect(() => { void load(); }, [load]);

  const submit = async (ev: FormEvent) => {
    ev.preventDefault(); setError("");
    if (ticket && pin !== again) return setError("The two PINs do not match.");
    setBusy(true);
    try {
      const r = ticket ? await call("/new-pin", { ticket, pin }) : await call("/sign-in", { login, pin });
      setPin(""); setAgain("");
      if (r.newPin) setTicket(r.ticket); else { setTicket(null); await load(); }
    } catch (e: any) { if (e?.status === 410) { setTicket(null); setPin(""); setAgain(""); } setError(e instanceof Error ? e.message : "Something went wrong."); } finally { setBusy(false); }
  };

  if (!ready) return <p className="p-8 text-center text-body text-muted-foreground">Loading...</p>;
  if (!me) return (
    <main className="flex min-h-dvh items-center justify-center bg-background p-4">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-xl border border-border bg-card p-6">
        <h1 className="text-page-title text-foreground">Student sign-in</h1>
        {!ticket && <div className="space-y-1"><Label htmlFor="login">Student number or mobile</Label><Input id="login" autoComplete="username" value={login} onChange={(e) => setLogin(e.target.value)} /></div>}
        <div className="space-y-1"><Label htmlFor="pin">{ticket ? "Choose your own 6-digit PIN" : "6-digit PIN"}</Label><Input id="pin" type="password" inputMode="numeric" maxLength={6} autoComplete={ticket ? "new-password" : "current-password"} value={pin} onChange={(e) => setPin(e.target.value)} /></div>
        {ticket && <div className="space-y-1"><Label htmlFor="again">Type it again</Label><Input id="again" type="password" inputMode="numeric" maxLength={6} autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} /></div>}
        {error && <p role="alert" className="text-body text-destructive">{error}</p>}
        <Button type="submit" className="w-full" disabled={busy}>{busy ? "Please wait..." : ticket ? "Save my PIN" : "Sign in"}</Button>
        <p className="text-caption text-muted-foreground">Forgot your PIN? Ask the training office for a new one.</p>
      </form>
    </main>
  );
  return (
    <main className="mx-auto min-h-dvh max-w-3xl space-y-6 p-4">
      <header className="flex items-center justify-between gap-2">
        <h1 className="text-page-title text-foreground">{me.profile.name}</h1>
        <Button variant="outline" size="sm" onClick={() => call("/sign-out", {}).then(() => setMe(null))}>Sign out</Button>
      </header>
      <section className="space-y-3">
        <h2 className="text-section font-semibold">My courses</h2>
        {!me.courses.length && <p className="text-body text-muted-foreground">You are not in a batch yet.</p>}
        {me.courses.map((c) => (
          <article key={c.id} className="rounded-xl border border-border bg-card p-4 text-body">
            <h3 className="font-semibold">{c.course} · {c.batch}</h3>
            <p className="text-muted-foreground">{[c.startDate && `${c.startDate} to ${c.endDate ?? "-"}`, c.timing, c.venue].filter(Boolean).join(" · ")}</p>
            <p>Attendance: {percent(c.attendance)}</p>
            {c.marks !== null && <p>Marks: {c.marks}{c.maxMarks ? ` / ${c.maxMarks}` : ""}{c.result ? ` · ${c.result}` : ""}</p>}
            {c.placedAt && <p>Placed at {c.placedAt}{c.placementRole ? ` as ${c.placementRole}` : ""}</p>}
            {c.certificateNo && <a className="text-primary underline" href={`/api/student/certificate/${c.id}`}>Download certificate</a>}
          </article>
        ))}
      </section>
      <section>
        <h2 className="mb-2 text-section font-semibold">My details</h2>
        <dl className="grid gap-x-6 gap-y-2 rounded-xl border border-border bg-card p-4 text-body sm:grid-cols-2">
          {LABELS.filter(([k]) => me.profile[k]).map(([k, label]) => <div key={k}><dt className="text-caption text-muted-foreground">{label}</dt><dd>{me.profile[k]}</dd></div>)}
        </dl>
        <p className="mt-2 text-caption text-muted-foreground">Something wrong? Tell the training office and they will correct it.</p>
      </section>
    </main>
  );
}
