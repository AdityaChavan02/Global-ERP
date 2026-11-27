import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, MapPin, ShieldCheck, CheckCircle2, AlertTriangle, Loader2, Trash2 } from "lucide-react";
import PageContainer from "../shell/PageContainer";
import { Button } from "../ui/button";
import { notify } from "../ui/notify";
import { request } from "../../services/apiClient";
import {
  loadFaceApi, startCamera, stopCamera, getPlace, readFace, LivenessTracker, isFrontal, average,
  CHALLENGE_TEXT, type Challenge, type Place,
} from "../../utils/faceCapture";

/**
 * Punch in or out from the phone. Location is read at the moment of punching; the face is checked on the phone and only a
 * set of numbers is sent (never a picture). Saying no to the face check is always allowed and has no penalty.
 */
interface Mine {
  success: boolean; companyEnabled: boolean; enabled: boolean; method: "FACE" | "LOCATION_ONLY"; consented: boolean; refused: boolean; enrolled: boolean;
  consentText: string[]; sites: { id: string; name: string; radius: number }[]; maxAccuracy: number;
}
type Phase = "idle" | "locating" | "camera" | "check" | "sending";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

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
  const [phase, setPhase] = useState<Phase>("idle");
  const [prompt, setPrompt] = useState("");
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const runId = useRef(0);

  const load = useCallback(async () => {
    try { setMine(await request<Mine>("/phone-punch/me")); setError(""); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not load."); }
  }, []);
  useEffect(() => { load(); return () => { runId.current++; stopCamera(streamRef.current); }; }, [load]);

  const cancel = () => { runId.current++; stopCamera(streamRef.current); streamRef.current = null; setPhase("idle"); setPrompt(""); };

  const consent = async (accept: boolean) => {
    try { await request("/phone-punch/consent", { method: "POST", body: JSON.stringify({ accept }) }); await load(); if (!accept) notify.success("Noted. Nothing is stored and there is no consequence."); }
    catch (e) { notify.error(e instanceof Error ? e.message : "Could not save."); }
  };
  const withdraw = async () => {
    if (!window.confirm("Withdraw your consent and delete your face data?")) return;
    try { await request("/phone-punch/me", { method: "DELETE" }); await load(); notify.success("Your face data was deleted."); }
    catch (e) { notify.error(e instanceof Error ? e.message : "Could not delete."); }
  };

  /** Opens the camera and waits for steady, front-facing readings. */
  const watch = async (me: number, onReading: (r: NonNullable<Awaited<ReturnType<typeof readFace>>>) => boolean, seconds: number) => {
    const faceapi = await loadFaceApi();
    const video = videoRef.current!;
    streamRef.current = await startCamera(video);
    const until = Date.now() + seconds * 1000;
    while (Date.now() < until) {
      if (runId.current !== me) return false;
      const r = await readFace(faceapi, video);
      if (r && onReading(r)) return true;
      await sleep(120);
    }
    return false;
  };

  const enrol = async () => {
    const me = ++runId.current;
    setResult(null); setPhase("camera"); setPrompt("Look straight at the camera");
    try {
      const shots: Float32Array[] = [];
      const done = await watch(me, (r) => { if (isFrontal(r)) { shots.push(r.descriptor); setPrompt(`Hold still… ${shots.length} of 3`); } return shots.length >= 3; }, 25);
      if (!done) throw new Error("We could not see your face clearly. Try again in better light, holding the phone at eye level.");
      setPhase("sending");
      await request("/phone-punch/enrol", { method: "POST", body: JSON.stringify({ descriptor: average(shots) }) });
      notify.success("Your face is set up."); await load();
    } catch (e) { setResult({ ok: false, text: e instanceof Error ? e.message : "Could not set up." }); }
    finally { stopCamera(streamRef.current); streamRef.current = null; setPhase("idle"); setPrompt(""); }
  };

  const punch = async () => {
    if (!mine) return;
    const me = ++runId.current;
    setResult(null); setPhase("locating"); setPrompt("Finding your location…");
    try {
      const placeP: Promise<Place> = getPlace();
      const ch = await request<{ action: Challenge; token: string }>("/phone-punch/challenge");
      let descriptor: number[] | undefined; let liveness: boolean | undefined;
      if (mine.method === "FACE") {
        setPhase("camera"); setPrompt("Look at the camera");
        const tracker = new LivenessTracker(ch.action);
        let live = false; let best: Float32Array | null = null;
        const ok = await watch(me, (r) => {
          if (!live) { setPrompt(CHALLENGE_TEXT[ch.action]); tracker.feed(r); if (tracker.done) { live = true; setPrompt("Now look straight at the camera"); } return false; }
          if (isFrontal(r)) { best = r.descriptor; return true; }
          return false;
        }, 30);
        liveness = live;
        if (!ok && !best) throw new Error(live ? "We could not see your face clearly. Try again." : "The check was not completed. Try again and follow the instruction on the screen.");
        descriptor = Array.from(best as unknown as Float32Array);
        stopCamera(streamRef.current); streamRef.current = null;
      }
      setPhase("sending"); setPrompt("Sending…");
      const place = await placeP;
      const res = await fetch("/api/phone-punch/punch", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ descriptor, lat: place.lat, lng: place.lng, accuracy: place.accuracy, challenge: ch.token, liveness }) });
      const body = await res.json().catch(() => ({}));
      setResult({ ok: res.status === 200, text: `${body.message ?? "Done."}${body.site ? ` (${body.site})` : ""}` });
    } catch (e) { setResult({ ok: false, text: e instanceof Error ? e.message : "Could not punch." }); }
    finally { stopCamera(streamRef.current); streamRef.current = null; setPhase("idle"); setPrompt(""); }
  };

  const busy = phase !== "idle";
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
            {mine.refused && <p className="text-caption text-muted-foreground">You said no earlier. You can change your mind here.</p>}
            <div className="flex flex-wrap gap-2 pt-1">
              <Button onClick={() => consent(true)}>I agree</Button>
              <Button variant="outline" onClick={() => consent(false)}>No thanks</Button>
            </div>
          </Panel>
        )}

        {mine && mine.companyEnabled && mine.enabled && mine.consented && mine.method === "FACE" && !mine.enrolled && (
          <Panel icon={<Camera className="w-5 h-5 text-primary" />} title="Set up your face (once)">
            <p className="text-body text-muted-foreground">Hold the phone at eye level in good light and look straight at it. Your phone turns what it sees into numbers. No picture is kept or sent.</p>
            <Button onClick={enrol} disabled={busy}>{busy ? "Working…" : "Start"}</Button>
          </Panel>
        )}

        {mine && mine.companyEnabled && mine.enabled && mine.consented && (mine.method === "LOCATION_ONLY" || mine.enrolled) && (
          <Panel icon={<MapPin className="w-5 h-5 text-primary" />} title="Punch in or out">
            <p className="text-body text-muted-foreground">
              {mine.method === "FACE" ? "Your location and a quick blink-or-turn check are used." : "Your location is used. No camera."} You must be at your work site: {mine.sites.map((s) => `${s.name} (within ${s.radius} m)`).join(", ") || "none set"}.
            </p>
            <Button size="lg" className="w-full h-14 text-lg" onClick={punch} disabled={busy}>{busy ? "Working…" : "Punch now"}</Button>
          </Panel>
        )}

        <div className={busy ? "rounded-card border border-border bg-card p-3 space-y-3" : "hidden"}>
            <div className="relative mx-auto w-full max-w-xs aspect-[3/4] overflow-hidden rounded-card bg-black">
              <video ref={videoRef} className="h-full w-full object-cover -scale-x-100" playsInline muted />
              {phase !== "camera" && <div className="absolute inset-0 flex items-center justify-center bg-black/50"><Loader2 className="w-8 h-8 text-white animate-spin" /></div>}
            </div>
            <p className="text-center text-section text-foreground" aria-live="polite">{prompt}</p>
            <div className="text-center"><Button variant="ghost" size="sm" onClick={cancel}>Cancel</Button></div>
        </div>

        {result && (
          <Panel tone={result.ok ? "ok" : "warn"} icon={result.ok ? <CheckCircle2 className="w-5 h-5 text-ok" /> : <AlertTriangle className="w-5 h-5 text-warn" />} title={result.ok ? "Done" : "Not recorded"}>
            <p className="text-body text-foreground">{result.text}</p>
          </Panel>
        )}

        {mine && mine.consented && (
          <div className="text-center pt-2">
            <button type="button" onClick={withdraw} className="inline-flex items-center gap-1.5 text-caption text-muted-foreground hover:text-crit"><Trash2 className="w-3.5 h-3.5" /> Withdraw my consent and delete my face data</button>
          </div>
        )}
      </div>
    </PageContainer>
  );
}
