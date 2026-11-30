import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, MapPin, ShieldCheck, CheckCircle2, AlertTriangle, Loader2 } from "lucide-react";
import PageContainer from "../shell/PageContainer";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import SpotMap from "../ui/spot-map";
import { notify } from "../ui/notify";
import { request } from "../../services/apiClient";
import {
  loadFaceApi, startCamera, stopCamera, getPlace, watchPlace, metersBetween, readFace, guide, isFrontal, average, distance, snapshot,
  LivenessTracker, CHALLENGE_TEXT, DIM, type Challenge, type Place, type Reading, type Tone,
} from "../../utils/faceCapture";

/**
 * Punch in or out from the phone, from anywhere. A live map shows where the phone says you are. The face is read on the
 * phone, with two movements to show it is a live person; the location and one small picture are sent as proof.
 */
interface Mine {
  success: boolean; companyEnabled: boolean; enabled: boolean; consented: boolean; enrolled: boolean;
  consentText: string[]; sites: { id: string; name: string; latitude: number; longitude: number; radius: number }[]; maxAccuracy: number;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const FRAME: Record<Tone, string> = { bad: "border-crit", adjust: "border-warn", good: "border-ok" };
const PILL: Record<Tone, string> = { bad: "bg-crit text-white", adjust: "bg-warn text-black", good: "bg-ok text-white" };

function Panel({ icon, title, children, tone }: { icon: React.ReactNode; title: string; children: React.ReactNode; tone?: "ok" | "warn" }) {
  return (
    <div className={`rounded-card border p-5 space-y-3 ${tone === "ok" ? "border-ok/40 bg-ok-soft" : tone === "warn" ? "border-warn/40 bg-warn-soft" : "border-border bg-card"}`}>
      <div className="flex items-center gap-2 text-section text-foreground">{icon}{title}</div>
      {children}
    </div>
  );
}

export default function PhonePunchHrms() {
  const [mine, setMine] = useState<Mine | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState(false);
  // Once the room is seen to be dim, the whole screen turns white as a lamp until the camera closes.
  const [lamp, setLamp] = useState(false);
  const [step, setStep] = useState("");
  const [progress, setProgress] = useState(0);
  const [hint, setHint] = useState<{ tone: Tone; text: string }>({ tone: "bad", text: "Opening the camera…" });
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [place, setPlace] = useState<Place | null>(null);
  const [placeError, setPlaceError] = useState("");
  const [note, setNote] = useState("");
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const placeRef = useRef<{ place: Place; at: number } | null>(null);
  const runId = useRef(0);

  const load = useCallback(async () => {
    try { setMine(await request<Mine>("/phone-punch/me")); setError(""); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not load."); }
  }, []);
  useEffect(() => { void load(); return () => { runId.current++; stopCamera(streamRef.current); }; }, [load]);

  // The live position is followed only while this page is open and the person can punch.
  const ready = !!mine && mine.companyEnabled && mine.enabled && mine.consented && mine.enrolled;
  useEffect(() => {
    if (!ready) return;
    return watchPlace((p) => { placeRef.current = { place: p, at: Date.now() }; setPlace(p); setPlaceError(""); }, setPlaceError);
  }, [ready]);

  const stop = () => { stopCamera(streamRef.current); streamRef.current = null; setBusy(false); setLive(false); setStep(""); setProgress(0); setLamp(false); };
  const cancel = () => { runId.current++; stop(); };

  const acknowledge = async () => {
    try { await request("/phone-punch/consent", { method: "POST", body: JSON.stringify({ accept: true }) }); await load(); }
    catch (e) { notify.error(e instanceof Error ? e.message : "Could not save."); }
  };

  const openCamera = async () => {
    setBusy(true); setResult(null); setHint({ tone: "bad", text: "Opening the camera…" });
    const faceapi = await loadFaceApi();
    streamRef.current = await startCamera(videoRef.current!);
    setLive(true);
    return faceapi;
  };

  /** Keeps looking until `take` says it has what it needs. Throws when the time runs out or the person cancels. */
  const watch = async (
    me: number, faceapi: Awaited<ReturnType<typeof loadFaceApi>>, withTemplate: boolean, seconds: number,
    take: (r: Reading) => boolean, say?: string,
  ) => {
    const until = Date.now() + seconds * 1000;
    while (Date.now() < until) {
      if (runId.current !== me) throw new Error("");
      const r = await readFace(faceapi, videoRef.current!, withTemplate);
      const g = guide(r);
      if (r && r.faces === 1 && r.light < DIM) setLamp(true);
      // While a movement is asked for, a turned head is expected, so only distance and "no face" are called out.
      setHint(say && r && r.faces === 1 && r.width >= 0.34 ? { tone: "good", text: say } : g);
      if (r && (say ? r.faces === 1 && r.width >= 0.34 : g.tone === "good") && take(r)) return;
      await sleep(withTemplate ? 80 : 10);
    }
    throw new Error("That took too long. Try again in good light, with the phone at eye level.");
  };

  const move = async (me: number, faceapi: Awaited<ReturnType<typeof loadFaceApi>>, action: Challenge) => {
    const ask = (a: Challenge, seconds: number) => {
      const tracker = new LivenessTracker(a);
      return watch(me, faceapi, false, seconds, (r) => { tracker.feed(r); return tracker.done; }, CHALLENGE_TEXT[a]);
    };
    if (action !== "blink") return ask(action, 20);
    // Some phones and spectacles hide the eyelids from the camera: after a while, ask for the mouth instead.
    try { await ask("blink", 9); }
    catch (e) {
      if (runId.current !== me) throw e;
      await ask("mouth", 20);
    }
  };

  /** Several separate frames of a steady face, a little apart in time. */
  const gather = async (me: number, faceapi: Awaited<ReturnType<typeof loadFaceApi>>, count: number, each?: (n: number) => void) => {
    const shots: Float32Array[] = [];
    let last = 0;
    await watch(me, faceapi, true, 30, (r) => {
      if (r.descriptor && isFrontal(r) && Date.now() - last > 350) { shots.push(r.descriptor); last = Date.now(); each?.(shots.length); }
      return shots.length >= count;
    });
    return shots;
  };

  const enrol = async () => {
    const me = ++runId.current;
    try {
      const faceapi = await openCamera();
      setStep("Step 1 of 5: look straight"); setProgress(5);
      const first = await gather(me, faceapi, 5, (n) => setProgress(5 + n * 7));
      setStep("Step 2 of 5: turn left"); await move(me, faceapi, "turn_left"); setProgress(55);
      setStep("Step 3 of 5: turn right"); await sleep(600); await move(me, faceapi, "turn_right"); setProgress(70);
      setStep("Step 4 of 5: eyes"); await sleep(600); await move(me, faceapi, "blink"); setProgress(80);
      setStep("Step 5 of 5: look straight again");
      const second = await gather(me, faceapi, 4, (n) => setProgress(80 + n * 5));
      const all = [...first, ...second];
      const mean = average(all);
      // Every frame must be the same face, and clear: otherwise nothing is saved.
      if (all.some((s) => distance(s, mean) > 0.45)) throw new Error("The pictures did not agree well enough. Try again in even light, without a mask or cap.");
      setStep("Saving…");
      await request("/phone-punch/enrol", { method: "POST", body: JSON.stringify({ descriptor: mean }) });
      setResult({ ok: true, text: "Your face is set up. It was checked from the front, both sides and a blink." }); await load();
    } catch (e) { const m = e instanceof Error ? e.message : "Could not set up."; if (m) setResult({ ok: false, text: m }); }
    finally { stop(); }
  };

  const punch = async () => {
    const me = ++runId.current;
    try {
      const faceapi = await openCamera();
      const ch = await request<{ actions: Challenge[]; token: string }>("/phone-punch/challenge");
      setStep("Look at the camera"); setProgress(10);
      await gather(me, faceapi, 1);
      for (let i = 0; i < ch.actions.length; i++) {
        setStep(`Check ${i + 1} of ${ch.actions.length}`); setProgress(30 + i * 20);
        await move(me, faceapi, ch.actions[i]);
        await sleep(500);
      }
      setStep("Now look straight"); setProgress(75);
      let selfie = "";
      let descriptor: number[] = [];
      await watch(me, faceapi, true, 20, (r) => {
        if (!r.descriptor || !isFrontal(r)) return false;
        selfie = snapshot(videoRef.current!); descriptor = Array.from(r.descriptor); return true;
      });
      stopCamera(streamRef.current); streamRef.current = null;
      setStep("Sending…"); setProgress(90);
      const recent = placeRef.current && Date.now() - placeRef.current.at < 15_000 ? placeRef.current.place : await getPlace();
      const res = await fetch("/api/phone-punch/punch", {
        method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ descriptor, selfie, note: note.trim(), lat: recent.lat, lng: recent.lng, accuracy: recent.accuracy, challenge: ch.token, liveness: true }),
      });
      const body = await res.json().catch(() => ({}));
      setResult({ ok: res.status === 200, text: `${body.message ?? "Done."}${body.site ? ` (${body.site})` : ""}` });
      if (res.status === 200 || res.status === 202) setNote("");
    } catch (e) { const m = e instanceof Error ? e.message : "Could not punch."; if (m) setResult({ ok: false, text: m }); }
    finally { stop(); }
  };

  const here = place && mine ? mine.sites.find((s) => metersBetween(place.lat, place.lng, s.latitude, s.longitude) <= s.radius) : undefined;
  const needsNote = !!place && !here;

  return (
    <PageContainer title="Phone Punch">
      <div className="max-w-xl mx-auto space-y-4">
        {error && <div className="rounded-field border border-crit/30 bg-crit-soft px-3 py-2 text-caption text-crit">{error}</div>}
        {!mine && !error && <div className="py-12 text-center text-muted-foreground"><Loader2 className="w-5 h-5 animate-spin inline" /></div>}

        {mine && (!mine.companyEnabled || !mine.enabled) && (
          <Panel icon={<ShieldCheck className="w-5 h-5 text-primary" />} title="Not switched on for you">
            <p className="text-body text-muted-foreground">{!mine.companyEnabled ? "Punching from the phone is not switched on for the company yet." : "HR has not enabled phone punch for you. Ask HR if you work away from the office."} Until then, use the office device as usual.</p>
          </Panel>
        )}

        {mine && mine.companyEnabled && mine.enabled && !mine.consented && (
          <Panel icon={<ShieldCheck className="w-5 h-5 text-primary" />} title="Before you start">
            {mine.consentText.map((t) => <p key={t} className="text-body text-foreground">{t}</p>)}
            <div className="flex flex-wrap gap-2 pt-1">
              <Button onClick={acknowledge}>I have read this</Button>
            </div>
          </Panel>
        )}

        {mine && mine.companyEnabled && mine.enabled && mine.consented && !mine.enrolled && !busy && (
          <Panel icon={<Camera className="w-5 h-5 text-primary" />} title="Set up your face (once)">
            <p className="text-body text-muted-foreground">Takes about half a minute: look straight, turn left, turn right, close your eyes once, and look straight again. Good light, phone at eye level, no mask or cap.</p>
            <Button className="w-full h-12" onClick={enrol}>Start</Button>
          </Panel>
        )}

        {ready && !busy && (
          <Panel icon={<MapPin className="w-5 h-5 text-primary" />} title="Punch in or out">
            {place ? <SpotMap lat={place.lat} lng={place.lng} accuracy={place.accuracy} className="h-52" />
              : <div className="flex h-52 items-center justify-center rounded-field border border-border text-caption text-muted-foreground">{placeError || "Finding your location…"}</div>}
            {place && (
              <p className="text-caption text-muted-foreground">
                {here ? `You are at ${here.name}.` : "You are away from the office."} Accurate to about {Math.round(place.accuracy)} m.
                {mine && place.accuracy > mine.maxAccuracy ? " Move near a window or outdoors for a better position." : ""}
              </p>
            )}
            {needsNote && (
              <div className="space-y-1.5">
                <Label htmlFor="punch-note">Where are you, and why?</Label>
                <Input id="punch-note" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder="Client or bank name, and the work" />
              </div>
            )}
            <Button size="lg" className="w-full h-14 text-lg" onClick={punch} disabled={!place || (needsNote && note.trim().length < 3)}>Punch now</Button>
          </Panel>
        )}

        <div className={!busy ? "hidden" : lamp ? "fixed inset-0 z-[300] flex flex-col justify-center gap-3 bg-white p-4 text-black" : "rounded-card border border-border bg-card p-3 space-y-3"}>
          <p className={`text-center text-section ${lamp ? "text-black" : "text-foreground"}`}>{step}</p>
          <div className={`relative mx-auto w-full max-w-xs aspect-[3/4] overflow-hidden rounded-card border-[6px] bg-black ${FRAME[hint.tone]}`}>
            <video ref={videoRef} className="h-full w-full object-cover -scale-x-100" playsInline muted />
            <div className="pointer-events-none absolute left-1/2 top-1/2 h-[68%] w-[68%] -translate-x-1/2 -translate-y-1/2 rounded-[50%] border-2 border-dashed border-white/70" />
            {!live && <div className="absolute inset-0 flex items-center justify-center bg-black/50"><Loader2 className="w-8 h-8 text-white animate-spin" /></div>}
            <p className={`absolute inset-x-2 bottom-2 rounded-field px-2 py-1.5 text-center text-body font-semibold ${PILL[hint.tone]}`} aria-live="polite">{hint.text}</p>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary transition-all" style={{ width: `${progress}%` }} /></div>
          <div className="text-center"><Button variant="ghost" size="sm" onClick={cancel}>Cancel</Button></div>
        </div>

        {result && (
          <Panel tone={result.ok ? "ok" : "warn"} icon={result.ok ? <CheckCircle2 className="w-5 h-5 text-ok" /> : <AlertTriangle className="w-5 h-5 text-warn" />} title={result.ok ? "Done" : "Not recorded"}>
            <p className="text-body text-foreground">{result.text}</p>
          </Panel>
        )}

      </div>
    </PageContainer>
  );
}
