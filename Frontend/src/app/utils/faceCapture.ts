/**
 * Camera, location and face-template helpers for phone punch.
 * The face is read on the phone. What is sent: a 128-number face template and, for a punch, the location and one small
 * picture as proof. The face models are served from this app's own /models folder, not from a third party.
 * Library: @vladmandic/face-api (MIT). Models: tiny face detector, 68-point tiny landmarks, face recognition net.
 */
type FaceApi = typeof import("@vladmandic/face-api");

let apiPromise: Promise<FaceApi> | null = null;
export function loadFaceApi(): Promise<FaceApi> {
  if (!apiPromise) {
    apiPromise = (async () => {
      const faceapi = await import("@vladmandic/face-api");
      const tf = (faceapi as unknown as { tf: { setBackend(b: string): Promise<boolean>; ready(): Promise<void> } }).tf;
      await tf.setBackend("webgl").catch(() => tf.setBackend("cpu"));
      await tf.ready();
      await Promise.all([
        faceapi.nets.tinyFaceDetector.loadFromUri("/models"),
        faceapi.nets.faceLandmark68TinyNet.loadFromUri("/models"),
        faceapi.nets.faceRecognitionNet.loadFromUri("/models"),
      ]);
      return faceapi;
    })().catch((e) => { apiPromise = null; throw e; });
  }
  return apiPromise;
}

export type Challenge = "blink" | "turn_left" | "turn_right" | "mouth";
export const CHALLENGE_TEXT: Record<Challenge, string> = {
  blink: "Close your eyes for a second, then open",
  mouth: "Open your mouth wide, then close it",
  turn_left: "Slowly turn your head to your left",
  turn_right: "Slowly turn your head to your right",
};

export async function startCamera(video: HTMLVideoElement): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("This browser cannot use the camera here. Open the app over a secure (https) address.");
  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 480 }, height: { ideal: 640 } }, audio: false });
  video.srcObject = stream;
  video.muted = true;
  video.setAttribute("playsinline", "true");
  await video.play();
  return stream;
}
export function stopCamera(stream: MediaStream | null) { stream?.getTracks().forEach((t) => t.stop()); }

export interface Place { lat: number; lng: number; accuracy: number }
const locationError = (e: GeolocationPositionError) => new Error(e.code === e.PERMISSION_DENIED ? "Location is switched off for this app. Allow it in the browser settings." : "Your location could not be read. Go near a window or outdoors and try again.");
export function getPlace(): Promise<Place> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error("This phone cannot give its location."));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }),
      (e) => reject(locationError(e)),
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 0 },
    );
  });
}
/** Follows the position while the page is open. Returns the function that stops it. */
export function watchPlace(onPlace: (p: Place) => void, onError: (message: string) => void): () => void {
  if (!navigator.geolocation) { onError("This phone cannot give its location."); return () => {}; }
  const id = navigator.geolocation.watchPosition(
    (p) => onPlace({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }),
    (e) => onError(locationError(e).message),
    { enableHighAccuracy: true, timeout: 30_000, maximumAge: 5_000 },
  );
  return () => navigator.geolocation.clearWatch(id);
}
export function metersBetween(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lon2 - lon1) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(a));
}

const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
type Pt = { x: number; y: number };
const ear = (e: Pt[]) => (dist(e[1], e[5]) + dist(e[2], e[4])) / (2 * dist(e[0], e[3]));
/** Where the nose sits between the two sides of the jaw: about 0.5 when facing the camera. */
const yaw = (pts: Pt[]) => (pts[30].x - pts[0].x) / (pts[16].x - pts[0].x);

/** What one look at the camera found. Sizes and positions are fractions of the part of the picture shown on screen. */
export interface Reading { faces: number; width: number; offX: number; offY: number; light: number; earValue: number; mouthValue: number; yawValue: number; descriptor: Float32Array | null }

let probe: HTMLCanvasElement | null = null;
function brightness(video: HTMLVideoElement, x: number, y: number, w: number, h: number): number {
  probe ??= Object.assign(document.createElement("canvas"), { width: 16, height: 16 });
  const ctx = probe.getContext("2d", { willReadFrequently: true });
  if (!ctx || w <= 0 || h <= 0) return 128;
  ctx.drawImage(video, Math.max(0, x), Math.max(0, y), w, h, 0, 0, 16, 16);
  const d = ctx.getImageData(0, 0, 16, 16).data;
  let sum = 0;
  for (let i = 0; i < d.length; i += 4) sum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  return sum / 256;
}

/** The 3:4 part of the camera picture that the screen shows. */
const shown = (video: HTMLVideoElement) => {
  const w = Math.min(video.videoWidth, (video.videoHeight * 3) / 4);
  const h = Math.min(video.videoHeight, (w * 4) / 3);
  return { x: (video.videoWidth - w) / 2, y: (video.videoHeight - h) / 2, w, h };
};

/** `withTemplate` also works out the face template, which is slower; leave it off while watching for movements. */
export async function readFace(faceapi: FaceApi, video: HTMLVideoElement, withTemplate: boolean): Promise<Reading | null> {
  if (!video.videoWidth) return null;
  // While watching for movements a smaller input is used: more looks per second, so a quick movement is not missed.
  const base = faceapi.detectAllFaces(video, new faceapi.TinyFaceDetectorOptions({ inputSize: withTemplate ? 320 : 224, scoreThreshold: 0.5 })).withFaceLandmarks(true);
  const all = (await (withTemplate ? base.withFaceDescriptors() : base)) as unknown as { detection: { box: { x: number; y: number; width: number; height: number } }; landmarks: { positions: Pt[] }; descriptor?: Float32Array }[];
  const empty = { faces: all.length, width: 0, offX: 0, offY: 0, light: 128, earValue: 0, mouthValue: 0, yawValue: 0.5, descriptor: null };
  if (all.length !== 1) return empty;
  const { detection: { box }, landmarks, descriptor } = all[0];
  const view = shown(video);
  const pts = landmarks.positions;
  return {
    faces: 1,
    width: box.width / view.w,
    offX: (box.x + box.width / 2 - (view.x + view.w / 2)) / view.w,
    offY: (box.y + box.height / 2 - (view.y + view.h / 2)) / view.h,
    light: brightness(video, box.x, box.y, box.width, box.height),
    earValue: (ear(pts.slice(36, 42)) + ear(pts.slice(42, 48))) / 2,
    // Gap between the inner lips compared with the width of the mouth.
    mouthValue: dist(pts[62], pts[66]) / Math.max(dist(pts[60], pts[64]), 1),
    yawValue: yaw(pts),
    descriptor: descriptor ?? null,
  };
}

export type Tone = "bad" | "adjust" | "good";
export interface Guide { tone: Tone; text: string }
/** Tells the person how to stand: colour of the frame and one short instruction. */
export function guide(r: Reading | null): Guide {
  if (!r || r.faces === 0) return { tone: "bad", text: "Put your face inside the frame" };
  if (r.faces > 1) return { tone: "bad", text: "Only you in the picture" };
  if (r.width < 0.34) return { tone: "bad", text: "Too far: come much closer" };
  if (r.width < 0.46) return { tone: "adjust", text: "Come a little closer" };
  if (r.width > 0.82) return { tone: "adjust", text: "Too close: move back a little" };
  if (Math.abs(r.offX) > 0.16 || Math.abs(r.offY) > 0.2) return { tone: "adjust", text: "Move your face to the middle" };
  if (r.light < 55) return { tone: "adjust", text: "Too dark: face a light" };
  return { tone: "good", text: "Perfect, hold still" };
}
export const isFrontal = (r: Reading) => Math.abs(r.yawValue - 0.5) < 0.1 && r.earValue > 0.2;

/** Tracks one movement across readings. */
export class LivenessTracker {
  private closed = false;
  private baseYaw: number | null = null;
  private open = 0;
  done = false;
  private action: Challenge;
  constructor(action: Challenge) { this.action = action; }
  feed(r: Reading) {
    if (this.done || r.faces !== 1) return;
    if (this.action === "blink") {
      // Judged against this person's own open eyes, so small or spectacled eyes work too.
      this.open = Math.max(this.open, r.earValue);
      if (r.earValue < this.open * 0.83) this.closed = true;
      else if (this.closed && r.earValue > this.open * 0.9) this.done = true;
    } else if (this.action === "mouth") {
      if (r.mouthValue > 0.35) this.closed = true;
      else if (this.closed && r.mouthValue < 0.2) this.done = true;
    } else {
      if (this.baseYaw === null) { if (Math.abs(r.yawValue - 0.5) < 0.12) this.baseYaw = r.yawValue; return; }
      const shift = r.yawValue - this.baseYaw;
      // The camera image is not mirrored here: turning to your left moves the nose toward the right side of the image.
      if (this.action === "turn_left" && shift > 0.13) this.done = true;
      if (this.action === "turn_right" && shift < -0.13) this.done = true;
    }
  }
}

export const distance = (a: ArrayLike<number>, b: ArrayLike<number>) => { let s = 0; for (let i = 0; i < 128; i++) s += (a[i] - b[i]) ** 2; return Math.sqrt(s); };
export function average(vs: Float32Array[]): number[] {
  const out = new Array<number>(128).fill(0);
  for (const v of vs) for (let i = 0; i < 128; i++) out[i] += v[i] / vs.length;
  return out;
}

/** The small proof picture: what the screen shows, 320 x 427, as JPEG base64 without a prefix. */
export function snapshot(video: HTMLVideoElement): string {
  const view = shown(video);
  const c = Object.assign(document.createElement("canvas"), { width: 320, height: 427 });
  c.getContext("2d")!.drawImage(video, view.x, view.y, view.w, view.h, 0, 0, 320, 427);
  return c.toDataURL("image/jpeg", 0.65).split(",")[1] ?? "";
}
