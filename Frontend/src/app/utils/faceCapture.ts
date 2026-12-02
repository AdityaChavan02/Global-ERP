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
        // The full landmark model (MIT, ships with the library) sees eyelids and lips far better; used for movements only.
        faceapi.nets.faceLandmark68Net.loadFromUri("/models"),
        faceapi.nets.faceRecognitionNet.loadFromUri("/models"),
      ]);
      return faceapi;
    })().catch((e) => { apiPromise = null; throw e; });
  }
  return apiPromise;
}

export type Challenge = "blink" | "turn_left" | "turn_right";
export const CHALLENGE_TEXT: Record<Challenge, string> = {
  blink: "Close your eyes for a second, then open",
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
export interface Reading { faces: number; width: number; offX: number; offY: number; light: number; earValue: number; yawValue: number; descriptor: Float32Array | null }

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

/** Below this (0 to 255) the room counts as dim: the picture is brightened and the screen is used as a lamp. */
export const DIM = 105;
let bright: HTMLCanvasElement | null = null;

/** How light the whole camera picture is. Needs no face, so the lamp can come on before one is found. */
export const frameLight = (video: HTMLVideoElement) => (video.videoWidth ? brightness(video, 0, 0, video.videoWidth, video.videoHeight) : 255);

/** The camera picture as it is, or brightened when the room is dim: the darker it is, the stronger the lift. */
function lifted(video: HTMLVideoElement): HTMLVideoElement | HTMLCanvasElement {
  const level = frameLight(video);
  if (level >= DIM) return video;
  const gamma = Math.min(0.65, Math.max(0.28, Math.log(120 / 255) / Math.log(Math.max(level, 6) / 255)));
  const LIFT = Uint8ClampedArray.from({ length: 256 }, (_, i) => 255 * (i / 255) ** gamma);
  bright ??= document.createElement("canvas");
  bright.width = video.videoWidth;
  bright.height = video.videoHeight;
  const ctx = bright.getContext("2d", { willReadFrequently: true });
  if (!ctx) return video;
  ctx.drawImage(video, 0, 0);
  const img = ctx.getImageData(0, 0, bright.width, bright.height);
  for (let i = 0; i < img.data.length; i += 4) { img.data[i] = LIFT[img.data[i]]; img.data[i + 1] = LIFT[img.data[i + 1]]; img.data[i + 2] = LIFT[img.data[i + 2]]; }
  ctx.putImageData(img, 0, 0);
  return bright;
}

/** `withTemplate` also works out the face template, which is slower; leave it off while watching for movements. */
export async function readFace(faceapi: FaceApi, video: HTMLVideoElement, withTemplate: boolean): Promise<Reading | null> {
  if (!video.videoWidth) return null;
  const input = lifted(video);
  // While watching for movements a smaller input is used: more looks per second, so a quick movement is not missed.
  const base = faceapi.detectAllFaces(input, new faceapi.TinyFaceDetectorOptions({ inputSize: withTemplate ? (input === video ? 320 : 416) : input === video ? 224 : 320, scoreThreshold: input === video ? 0.45 : 0.2 })).withFaceLandmarks(withTemplate);
  const all = (await (withTemplate ? base.withFaceDescriptors() : base)) as unknown as { detection: { box: { x: number; y: number; width: number; height: number } }; landmarks: { positions: Pt[] }; descriptor?: Float32Array }[];
  const empty = { faces: all.length, width: 0, offX: 0, offY: 0, light: 128, earValue: 0, yawValue: 0.5, descriptor: null };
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
  if (r.width < 0.24) return { tone: "bad", text: "Too far: come much closer" };
  if (r.width < 0.32) return { tone: "adjust", text: "Come a little closer" };
  if (r.width > 0.92) return { tone: "adjust", text: "Too close: move back a little" };
  if (Math.abs(r.offX) > 0.26 || Math.abs(r.offY) > 0.3) return { tone: "adjust", text: "Move your face to the middle" };
  if (r.light < 8) return { tone: "adjust", text: "Too dark: face a light" };
  return { tone: "good", text: "Perfect, hold still" };
}
export const isFrontal = (r: Reading) => Math.abs(r.yawValue - 0.5) < 0.13 && r.earValue > 0.14;

/** Tracks one movement across readings. */
export class LivenessTracker {
  private closed = false;
  private baseYaw: number | null = null;
  private open = 0;
  private first: number[] = [];
  done = false;
  private action: Challenge;
  constructor(action: Challenge) { this.action = action; }
  feed(r: Reading) {
    if (this.done || r.faces !== 1) return;
    if (this.action === "blink") {
      // Judged against this person's own open eyes, so small or spectacled eyes work too.
      // The middle of the first three looks: one odd reading cannot set the mark and pass as a blink.
      if (this.first.length < 3) { this.first.push(r.earValue); this.open = [...this.first].sort((a, b) => a - b)[Math.floor(this.first.length / 2)]; return; }
      if (r.earValue < this.open * 0.82) this.closed = true;
      else if (this.closed && r.earValue > this.open * 0.92) this.done = true;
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
  c.getContext("2d")!.drawImage(lifted(video), view.x, view.y, view.w, view.h, 0, 0, 320, 427);
  return c.toDataURL("image/jpeg", 0.65).split(",")[1] ?? "";
}
