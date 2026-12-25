import { createPortal } from "react-dom";
import { reportAttempt, flushAttempts, describeFault } from "../../utils/punchFaults";
import { Combobox } from "../ui/combobox";
import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, MapPin, ShieldCheck, CheckCircle2, AlertTriangle, Loader2 } from "lucide-react";
import PageContainer from "../shell/PageContainer";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import SpotMap from "../ui/spot-map";
import FaceDemo, { type FaceAction } from "./FaceDemo";
import { notify } from "../ui/notify";
import { nativePlugins } from "../../utils/nativeShell";
import { request } from "../../services/apiClient";
import {
  loadFaceApi, startCamera, stopCamera, getPlace, watchPlace, metersBetween, readFace, guide, isFrontal, average, distance, snapshot,
  LivenessTracker, CHALLENGE_TEXT, DIM, frameLight, type Challenge, type Place, type Reading, type Tone,
} from "../../utils/faceCapture";

/**
 * Punch in or out from the phone, from anywhere. A live map shows where the phone says you are. The face is read on the
 * phone, with two movements to show it is a live person; the location and one small picture are sent as proof.
 */
interface Mine {
  success: boolean; consentChoice?: boolean; companyEnabled: boolean; enabled: boolean; consented: boolean; enrolled: boolean;
  consentText: string[]; sites: { id: string; name: string; latitude: number; longitude: number; radius: number }[]; maxAccuracy: number; mapsKey?: string | null;
  today?: { in: string | null; out: string | null };
}

/** The whole camera frame as it is on screen. The proof picture is cropped, so showing that instead looks like a zoom. */
const frozen = (v: HTMLVideoElement) => {
  const c = Object.assign(document.createElement("canvas"), { width: v.videoWidth, height: v.videoHeight });
  c.getContext("2d")?.drawImage(v, 0, 0);
  return c.toDataURL("image/jpeg", 0.8).split(",")[1] ?? "";
};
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

const PUNCH_REASONS = ["Industry visit", "General work", "Bank work", "Client Visit", "Cheque Collection", "Sample Collection", "Customer visit"];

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
  const [savedReasons, setSavedReasons] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem("punch.reasons") ?? "[]"); } catch { return []; } });
  const reasonOptions = [...PUNCH_REASONS, ...savedReasons.filter((r) => !PUNCH_REASONS.some((d) => d.toLowerCase() === r.toLowerCase()))];
  const pickReason = (v: string) => {
    const value = v.trim().slice(0, 200);
    setNote(value);
    // A reason typed in that is not in the list is kept on this phone for next time.
    if (value && !reasonOptions.some((r) => r.toLowerCase() === value.toLowerCase())) {
      const next = [...savedReasons, value];
      setSavedReasons(next);
      try { localStorage.setItem("punch.reasons", JSON.stringify(next)); } catch { /* private mode */ }
    }
  };
  const [direction, setDirection] = useState<"IN" | "OUT" | "">("");
  // The movement being shown, and whether it is still only being demonstrated (nothing is read meanwhile).
  const [action, setAction] = useState<FaceAction>("straight");
  const [showing, setShowing] = useState(false);
  // The last picture taken, kept on the screen while it is saved.
  const [still, setStill] = useState("");
  // What the server said about the picture: nothing is ticked until it has answered.
  const [verdict, setVerdict] = useState<boolean | null>(null);
  const [mode, setMode] = useState<"punch" | "enrol">("punch");
  // While punching, the ring climbs one mark at a time towards a ceiling that rises with each look that was captured.
  const ceiling = useRef(0);
  const climbing = useRef<number | undefined>(undefined);
  const climb = (on: boolean) => {
    window.clearInterval(climbing.current);
    climbing.current = on ? window.setInterval(() => setProgress((p) => (p < ceiling.current ? p + 1 : p)), 35) : undefined;
  };
  const [intro, setIntro] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const placeRef = useRef<{ place: Place; at: number } | null>(null);
  const runId = useRef(0);

  const load = useCallback(async () => {
    try { setMine(await request<Mine>("/phone-punch/me")); setError(""); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not load."); }
  }, []);
  useEffect(() => { void flushAttempts(); }, []);
  useEffect(() => { void load(); return () => { runId.current++; stopCamera(streamRef.current); }; }, [load]);

  // The live position is followed only while this page is open and the person can punch.
  const ready = !!mine && mine.companyEnabled && mine.enabled && mine.consented && mine.enrolled;
  // The face models are fetched as soon as the person can punch, so the camera is not kept waiting for them later.
  const canUseFace = !!mine && mine.companyEnabled && mine.enabled && mine.consented;
  useEffect(() => { if (canUseFace) void loadFaceApi().catch(() => undefined); }, [canUseFace]);
  useEffect(() => {
    if (!ready) return;
    return watchPlace((p) => { placeRef.current = { place: p, at: Date.now() }; setPlace(p); setPlaceError(""); }, setPlaceError);
  }, [ready]);

  const stop = () => { climb(false); setStill(""); setVerdict(null); stopCamera(streamRef.current); streamRef.current = null; setBusy(false); setLive(false); setStep(""); setProgress(0); setLamp(false); setShowing(false); };
  const cancel = () => { runId.current++; stop(); };

  const acknowledge = async () => {
    try { await request("/phone-punch/consent", { method: "POST", body: JSON.stringify({ accept: true }) }); await load(); }
    catch (e) { notify.error(e instanceof Error ? e.message : "Could not save."); }
  };

  const decline = async () => {
    if (mine?.enrolled && !window.confirm("Remove your saved face data? You will punch on the office device until you agree again.")) return;
    try { await request("/phone-punch/consent", { method: "POST", body: JSON.stringify({ accept: false }) }); await load(); }
    catch (e) { notify.error(e instanceof Error ? e.message : "Could not save."); }
  };

  const openCamera = async () => {
    setBusy(true); setResult(null); setHint({ tone: "bad", text: "Opening the camera…" });
    // The camera opens at once; the models load beside it (usually they are already loaded).
    const [faceapi, stream] = await Promise.all([loadFaceApi(), startCamera(videoRef.current!).then((s) => { streamRef.current = s; setLive(true); return s; })]);
    void stream;
    return faceapi;
  };

  /** Keeps looking until `take` says it has what it needs. Throws when the time runs out or the person cancels. */
  const watch = async (
    me: number, faceapi: Awaited<ReturnType<typeof loadFaceApi>>, withTemplate: boolean, seconds: number,
    take: (r: Reading) => boolean, say?: string, miss?: () => boolean,
  ) => {
    const until = Date.now() + seconds * 1000;
    while (Date.now() < until) {
      if (runId.current !== me) throw new Error("");
      const r = await readFace(faceapi, videoRef.current!, withTemplate);
      const g = guide(r);
      if (!r || r.faces !== 1) { if (miss?.()) return; }
      // The lamp comes on from the picture as a whole: waiting for a face first would never light a dark room.
      if (frameLight(videoRef.current!) < DIM) setLamp(true);
      // While a movement is asked for, a turned head is expected, so only distance and "no face" are called out.
      setHint(say && r && r.faces === 1 && r.width >= 0.16 ? { tone: "good", text: say } : g);
      if (r && (say ? r.faces === 1 && r.width >= 0.16 : g.tone === "good") && take(r)) return;
      await sleep(withTemplate ? 80 : 10);
    }
    throw new Error("That took too long. Try again in good light, with the phone at eye level.");
  };

  /** Shows the movement first, so the person knows what to do before the camera starts judging. */
  const demo = async (me: number, next: FaceAction) => {
    setAction(next); setShowing(true);
    await sleep(2200);
    if (runId.current !== me) throw new Error("");
    setShowing(false);
  };

  /** One head movement. A slow or missed try is offered again (up to three times) instead of starting everything over. */
  const move = async (me: number, faceapi: Awaited<ReturnType<typeof loadFaceApi>>, action: Challenge, from: number, to: number) => {
    for (let attempt = 1; attempt <= 3; attempt++) {
      if (attempt === 1) await demo(me, action); else { setHint({ tone: "adjust", text: "Once more, slowly" }); await sleep(900); }
      const tracker = new LivenessTracker(action);
      try {
        await watch(me, faceapi, false, 14, (r) => { tracker.feed(r); setProgress(from + (to - from) * tracker.progress); return tracker.done; }, CHALLENGE_TEXT[action], () => { tracker.lost(); return tracker.done; });
        setProgress(to);
        return;
      } catch (e) {
        if (runId.current !== me || (e instanceof Error && !e.message.startsWith("That took too long"))) throw e;
        if (attempt === 3) throw new Error("We could not see the turn. Hold the phone at eye level in good light, and turn your head slowly until the circle fills.");
      }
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
    setMode("enrol");
    try {
      const faceapi = await openCamera();
      setStep("Step 1 of 4: look straight"); setProgress(5);
      await demo(me, "straight");
      const first = await gather(me, faceapi, 5, (n) => setProgress(5 + n * 7));
      setStep("Step 2 of 4: turn left"); await move(me, faceapi, "turn_left", 20, 50);
      setStep("Step 3 of 4: turn right"); await sleep(600); await move(me, faceapi, "turn_right", 50, 70);
      setStep("Step 4 of 4: look straight again");
      await demo(me, "straight");
      const second = await gather(me, faceapi, 4, (n) => setProgress(80 + n * 5));
      const all = [...first, ...second];
      const mean = average(all);
      // Every frame must be the same face, and clear: otherwise nothing is saved.
      if (all.some((s) => distance(s, mean) > 0.45)) throw new Error("The pictures did not agree well enough. Try again in even light, without a mask or cap.");
      // The last look stays on the screen while it is saved, so the step ends smoothly instead of jumping.
      setStill(frozen(videoRef.current!)); setVerdict(true); setProgress(100); setStep("Saving…");
      await Promise.all([request("/phone-punch/enrol", { method: "POST", body: JSON.stringify({ descriptor: mean }) }), sleep(1100)]);
      setResult({ ok: true, text: "Your face is set up. It was checked from the front and both sides." }); await load();
    } catch (e) { const m = e instanceof Error ? e.message : "We couldn't set up just now. Please try again."; if (m) setResult({ ok: false, text: m }); }
    finally { stop(); }
  };

  /** The face is already set up, so punching asks for nothing: it takes the picture as soon as it sees the person. */
  const punch = async () => {
    const me = ++runId.current;
    let where = "camera";
    setMode("punch"); setResult(null);
    void reportAttempt("START");
    try {
      // The Android app can tell when a fake-location app is feeding the position.
      const fake = await nativePlugins()?.ClusterDevice?.mockLocation().catch(() => null);
      if (fake?.mock) { setResult({ ok: false, text: "A fake location app is switched on. Turn it off and try again." }); return; }
      // Refusals that do not depend on the face are said first, so the camera never opens for them.
      const here = placeRef.current?.place;
      if (here) {
        const pre = await request<{ message: string | null }>("/phone-punch/precheck", { method: "POST", body: JSON.stringify({ direction, lat: here.lat, lng: here.lng }) }).catch(() => null);
        if (pre?.message) { setResult({ ok: false, text: pre.message }); return; }
      }
      const faceapi = await openCamera();
      const ch = await request<{ token: string }>("/phone-punch/challenge");
      where = "face";
      setAction("straight");
      setStep("Look at the camera"); setProgress(0); ceiling.current = 15; climb(true);
      // The picture is taken as soon as a face is seen: no movements, no light or posture conditions. If the face cannot
      // be read within a few seconds, the picture is sent anyway and HR confirms the punch. Nobody is turned away.
      const shots: Float32Array[] = [];
      let selfie = "";
      // Four separate looks over at least a second and a half: one hurried frame can neither pass nor fail a person.
      const began = Date.now();
      let last = 0;
      try {
        await watch(me, faceapi, true, 10, (r) => {
          if (r.descriptor && isFrontal(r) && Date.now() - last >= 600) {
            last = Date.now();
            shots.push(r.descriptor); selfie = snapshot(videoRef.current!); ceiling.current = 15 + Math.min(shots.length, 4) * 17;
          }
          return shots.length >= 4 && Date.now() - began >= 2500;
        }, "Hold still");
      } catch (e) {
        if (runId.current !== me) throw e;
      }
      const descriptor = shots.length ? average(shots) : undefined;
      selfie ||= snapshot(videoRef.current!);
      // The picture just taken stays on the screen while it is sent: a second of calm instead of a sudden jump.
      setStill(frozen(videoRef.current!)); setStep("Checking your face…"); setHint({ tone: "adjust", text: "Please wait" }); ceiling.current = 92;
      stopCamera(streamRef.current); streamRef.current = null;
      where = "location";
      const recent = placeRef.current && Date.now() - placeRef.current.at < 15_000 ? placeRef.current.place : await getPlace();
      where = "send";
      const res = await fetch("/api/phone-punch/punch", {
        signal: AbortSignal.timeout(60_000),
        method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ descriptor, selfie, note: note.trim(), lat: recent.lat, lng: recent.lng, accuracy: recent.accuracy, challenge: ch.token, direction }),
      });
      const body = await res.json().catch(() => ({}));
      setVerdict(res.status === 200);
      setStep(res.status === 200 ? "Face matched. Punch saved." : res.status === 202 ? "Not confirmed: sent to HR" : "Not accepted");
      setHint({ tone: res.status === 200 ? "good" : "bad", text: res.status === 200 ? "Done" : "Not done" });
      if (res.status === 200) ceiling.current = 100; else climb(false);
      await sleep(1400);
      setResult({ ok: res.status === 200, text: `${body.message ?? "Done."}${body.site ? ` (${body.site})` : ""}` });
      if (res.status === 200 || res.status === 202) {
        // In away from the office: the location stays on until they move about 50 m from here, or punch Out.
        if (direction === "IN" && !body.site && res.status === 200) setAnchor({ lat: recent.lat, lng: recent.lng });
        if (direction === "OUT") setAnchor(null);
        setNote(""); setDirection(""); void load();
      }
    } catch (e) {
      const m = e instanceof DOMException && e.name === "TimeoutError" ? "The network is too slow to tell whether your punch went through. Check today's punches before trying again." : e instanceof Error ? e.message : "We couldn't punch that just now. Please try again.";
      // Cancelled by the person: nothing went wrong. Anything else is written down for HR, with the step it failed at.
      if (m) { setResult({ ok: false, text: m }); void reportAttempt("FAIL", where, describeFault(e)); }
    }
    finally { stop(); }
  };

  // Away-from-office In: follow the position (page open) until they are about 50 m away, then tell the server once.
  // Kept on the phone, so closing and reopening the page resumes counting instead of forgetting where they stopped.
  const ANCHOR_KEY = "phonePunchAnchor";
  const [anchor, setAnchorState] = useState<{ lat: number; lng: number } | null>(() => {
    try { const a = JSON.parse(localStorage.getItem(ANCHOR_KEY) ?? "null"); return a && Date.now() - a.at < 12 * 3_600_000 ? { lat: a.lat, lng: a.lng } : null; } catch { return null; }
  });
  const setAnchor = (a: { lat: number; lng: number } | null) => {
    setAnchorState(a);
    try { if (a) localStorage.setItem(ANCHOR_KEY, JSON.stringify({ ...a, at: Date.now() })); else localStorage.removeItem(ANCHOR_KEY); } catch { /* storage off: counting still works while the page stays open */ }
  };
  useEffect(() => {
    if (!anchor) return;
    let done = false;
    const finish = (kind: "LEFT" | "LOST", distance?: number, accuracy?: number) => {
      if (done) return; done = true; setAnchor(null);
      void request("/phone-punch/presence", { method: "POST", body: JSON.stringify({ kind, distance, accuracy }) }).catch(() => undefined);
    };
    let lock: { release: () => Promise<void> } | null = null;
    (navigator as unknown as { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request("screen").then((l) => { lock = l; }).catch(() => undefined);
    const stopWatching = watchPlace((p) => { const d = metersBetween(anchor.lat, anchor.lng, p.lat, p.lng); if (d > 50 && p.accuracy <= 100) finish("LEFT", d, p.accuracy); }, () => finish("LOST"));
    // Returning to the page: one fresh reading settles it at once if they have already walked away.
    const back = () => { if (document.visibilityState === "visible") void getPlace().then((p) => { const d = metersBetween(anchor.lat, anchor.lng, p.lat, p.lng); if (d > 50 && p.accuracy <= 100) finish("LEFT", d, p.accuracy); }).catch(() => undefined); };
    document.addEventListener("visibilitychange", back);
    back();
    return () => { done = true; document.removeEventListener("visibilitychange", back); stopWatching(); void lock?.release().catch(() => undefined); };
  }, [anchor]);

  // In already and not out yet: Out is the likely next step, so it is picked ready.
  const inAt = mine?.today?.in, outAt = mine?.today?.out;
  useEffect(() => { if (inAt && !outAt) setDirection("OUT"); }, [inAt, outAt]);
  const clock = (d?: string | null) => (d ? new Date(d).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "—");

  const here = place && mine ? mine.sites.find((s) => metersBetween(place.lat, place.lng, s.latitude, s.longitude) <= s.radius) : undefined;
  const needsNote = !!place && !here;

  return (
    <PageContainer title="Phone Punch">
      <div className="max-w-xl mx-auto space-y-4">
        {anchor && <div role="status" className="rounded-field border border-primary/30 bg-primary/5 px-3 py-2 text-caption text-foreground">Keep location on and this page open. Your time here is counted until you move about 50 m away or punch Out.</div>}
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
              <Button onClick={acknowledge}>{mine.consentChoice ? "I agree" : "I have read this"}</Button>
              {mine.consentChoice && <Button variant="outline" onClick={decline}>I do not agree</Button>}
            </div>
            {mine.consentChoice && <p className="text-caption text-muted-foreground">If you do not agree, you punch on the office device as usual.</p>}
            <div>
              <a href="/privacy" className="text-caption text-primary underline">Privacy policy</a>
            </div>
          </Panel>
        )}

        {mine?.consentChoice && mine.consented && !busy && (
          <button type="button" className="text-caption text-muted-foreground underline" onClick={decline}>Withdraw my agreement and remove my face data</button>
        )}

        {mine && mine.companyEnabled && mine.enabled && mine.consented && !mine.enrolled && !busy && (
          <Panel icon={<Camera className="w-5 h-5 text-primary" />} title="Set up your face (once)">
            <ul className="space-y-1 text-section text-foreground">
              <li className="font-semibold">Take off your spectacles.</li>
              <li>Remove mask and cap.</li>
              <li>Stand in good light, phone at eye level.</li>
              <li>You will turn your head left, then right, like Face ID. It takes about 20 seconds.</li>
            </ul>
            <Button className="w-full h-12" onClick={() => setIntro(true)}>Start</Button>
          </Panel>
        )}

        {ready && !busy && (
          <Panel icon={<MapPin className="w-5 h-5 text-primary" />} title="Punch in or out">
            {place ? <SpotMap lat={Number(place.lat.toFixed(4))} lng={Number(place.lng.toFixed(4))} mapKey={mine?.mapsKey} className="h-52" />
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
                <Combobox id="punch-note" value={note} options={reasonOptions} allowCreate className="h-11" placeholder="Choose where you are and why" searchPlaceholder="Search, or type a new reason" onChange={pickReason} />
              </div>
            )}
            {(inAt || outAt) && (
              <div className="grid grid-cols-2 gap-2 text-center">
                <div className="rounded-field bg-muted p-2"><div className="text-caption text-muted-foreground">Today in</div><div className="text-section font-semibold tabular text-foreground">{clock(inAt)}</div></div>
                <div className="rounded-field bg-muted p-2"><div className="text-caption text-muted-foreground">Today out</div><div className="text-section font-semibold tabular text-foreground">{clock(outAt)}</div></div>
              </div>
            )}
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="In or out">
              {(["IN", "OUT"] as const).map((d) => (
                <button key={d} type="button" role="radio" aria-checked={direction === d} onClick={() => setDirection(d)}
                  className={`h-14 rounded-field border-2 text-section font-semibold ${direction === d ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-foreground"}`}>
                  {d === "IN" ? "In" : "Out"}
                </button>
              ))}
            </div>
            <Button size="lg" className="w-full h-14 text-section" onClick={punch} disabled={!place || !direction || (needsNote && note.trim().length < 3)}>
              {direction === "IN" ? "Punch In" : direction === "OUT" ? "Punch Out" : "Choose In or Out"}
            </Button>
          </Panel>
        )}

        {createPortal(<>
        {intro && !busy && (
          <div className="fixed inset-0 z-[300] flex flex-col items-center justify-between bg-black p-6 text-white">
            <div className="w-full pt-8 text-center">
              <h2 className="text-3xl font-bold">Face set-up</h2>
              <p className="mt-2 text-section text-white/70">How to set up</p>
            </div>
            <div className="w-full max-w-sm space-y-5">
              <div className="mx-auto flex h-40 w-40 items-center justify-center rounded-full border-4 border-dashed border-white/40"><FaceDemo action="turn_left" className="h-28 w-28" /></div>
              <ul className="space-y-2 text-center text-section text-white/90">
                <li>1. Hold the phone at eye level, in good light.</li>
                <li>2. Take off spectacles, mask and cap.</li>
                <li>3. Move your head slowly to complete the circle.</li>
              </ul>
            </div>
            <div className="w-full max-w-sm space-y-2 pb-6">
              <Button size="lg" className="h-14 w-full text-section" onClick={() => { setIntro(false); enrol(); }}>Get Started</Button>
              <Button variant="ghost" className="w-full text-white/70 hover:text-white" onClick={() => setIntro(false)}>Not now</Button>
            </div>
          </div>
        )}

        <div className={!busy ? "hidden" : `fixed inset-0 z-[300] flex flex-col items-center justify-center gap-4 p-4 ${lamp ? "bg-white text-black" : "bg-black text-white"}`}>
          <p className={`text-center text-section font-medium ${lamp ? "text-black" : "text-white"}`}>{step}</p>
          <div className="relative aspect-square w-[82vw] max-w-sm">
            <div className={`absolute inset-[9%] overflow-hidden rounded-full border-4 bg-black ${FRAME[hint.tone]}`}>
              <video ref={videoRef} className="h-full w-full object-cover -scale-x-100" playsInline muted />
              {still && <img src={`data:image/jpeg;base64,${still}`} alt="" className="absolute inset-0 h-full w-full -scale-x-100 object-cover animate-in fade-in duration-300" />}
              {still && <div className="absolute inset-0 flex items-center justify-center">{verdict === null ? <Loader2 className="h-12 w-12 animate-spin text-white drop-shadow" /> : verdict ? <CheckCircle2 className="h-20 w-20 text-green-400 drop-shadow animate-in zoom-in duration-300" /> : <AlertTriangle className="h-20 w-20 text-red-500 drop-shadow animate-in zoom-in duration-300" />}</div>}
              {!live && <div className="absolute inset-0 flex items-center justify-center bg-black/50"><Loader2 className="h-8 w-8 animate-spin text-white" /></div>}
              {showing && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-white">
                  <FaceDemo action={action} className="h-40 w-40" />
                </div>
              )}
            </div>
            {/* The ring of marks fills as the head moves, like Face ID. */}
            <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100" aria-hidden>
              {Array.from({ length: 60 }, (_, i) => (
                <line key={i} x1="50" y1="1.5" x2="50" y2="7" strokeWidth="1.6" strokeLinecap="round" transform={`rotate(${i * 6} 50 50)`}
                  className={`transition-colors duration-200 ${i < Math.round((progress / 100) * 60) ? "stroke-green-400" : lamp ? "stroke-black/25" : "stroke-white/30"}`} />
              ))}
            </svg>
          </div>
          <p className={`rounded-full px-4 py-2 text-center text-section font-semibold ${showing ? "bg-primary text-primary-foreground" : PILL[hint.tone]}`} aria-live="polite">
            {showing ? (action === "straight" ? "Look straight" : CHALLENGE_TEXT[action]) : hint.text}
          </p>
          <p className={`text-center text-body ${lamp ? "text-black/60" : "text-white/60"}`}>{mode === "enrol" ? "Move your head slowly to complete the circle." : ""}</p>
          <Button variant="ghost" size="sm" onClick={cancel} className={lamp ? "" : "text-white/70 hover:text-white"}>Cancel</Button>
        </div>
        </>, document.body)}

        {result && (
          <Panel tone={result.ok ? "ok" : "warn"} icon={result.ok ? <CheckCircle2 className="w-5 h-5 text-ok" /> : <AlertTriangle className="w-5 h-5 text-warn" />} title={result.ok ? "Done" : "Not recorded"}>
            <p className="text-body text-foreground">{result.text}</p>
          </Panel>
        )}

      </div>
    </PageContainer>
  );
}
