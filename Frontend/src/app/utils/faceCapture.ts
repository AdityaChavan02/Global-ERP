/**
 * Camera, location and face-template helpers for phone punch.
 * Everything runs on the phone: the picture never leaves it. Only a 128-number face template (and, for a punch, the
 * location) is sent. The face models are served from this app's own /models folder, not from a third party.
 * Libraries: @vladmandic/face-api (MIT). Models: tiny face detector, 68-point tiny landmarks, face recognition net.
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

export type Challenge = "blink" | "turn_left" | "turn_right";
export const CHALLENGE_TEXT: Record<Challenge, string> = {
  blink: "Blink your eyes once",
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
export function getPlace(): Promise<Place> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error("This phone cannot give its location."));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }),
      (e) => reject(new Error(e.code === e.PERMISSION_DENIED ? "Location is switched off for this app. Allow it in the browser settings." : "Your location could not be read. Go near a window or outdoors and try again.")),
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 0 },
    );
  });
}

const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
type Pt = { x: number; y: number };
const ear = (e: Pt[]) => (dist(e[1], e[5]) + dist(e[2], e[4])) / (2 * dist(e[0], e[3]));
/** Where the nose sits between the two sides of the jaw: about 0.5 when facing the camera. */
const yaw = (pts: Pt[]) => (pts[30].x - pts[0].x) / (pts[16].x - pts[0].x);

export interface Reading { descriptor: Float32Array; earValue: number; yawValue: number; box: { w: number; h: number } }

/** One look at the camera: finds one face, its eye openness, head turn and face template. Null if no single face. */
export async function readFace(faceapi: FaceApi, video: HTMLVideoElement): Promise<Reading | null> {
  const all = await faceapi.detectAllFaces(video, new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 })).withFaceLandmarks(true).withFaceDescriptors();
  if (all.length !== 1) return null; // none, or more than one person in view
  const r = all[0];
  const pts = r.landmarks.positions as Pt[];
  const e = (ear(pts.slice(36, 42)) + ear(pts.slice(42, 48))) / 2;
  return { descriptor: r.descriptor, earValue: e, yawValue: yaw(pts), box: { w: r.detection.box.width / video.videoWidth, h: r.detection.box.height / video.videoHeight } };
}

/** Tracks one challenge across readings. */
export class LivenessTracker {
  private closed = false;
  private baseYaw: number | null = null;
  done = false;
  private action: Challenge;
  constructor(action: Challenge) { this.action = action; }
  feed(r: Reading) {
    if (this.done) return;
    if (this.action === "blink") {
      if (r.earValue < 0.2) this.closed = true;
      else if (this.closed && r.earValue > 0.24) this.done = true;
    } else {
      if (this.baseYaw === null) { this.baseYaw = r.yawValue; return; }
      const shift = r.yawValue - this.baseYaw;
      // The camera image is not mirrored here: turning to your left moves the nose toward the right side of the image.
      if (this.action === "turn_left" && shift > 0.14) this.done = true;
      if (this.action === "turn_right" && shift < -0.14) this.done = true;
    }
  }
}

/** Facing the camera, close enough, and big enough in the frame to give a reliable template. */
export const isFrontal = (r: Reading) => Math.abs(r.yawValue - 0.5) < 0.12 && r.box.w > 0.25 && r.earValue > 0.22;

export function average(vs: Float32Array[]): number[] {
  const out = new Array<number>(128).fill(0);
  for (const v of vs) for (let i = 0; i < 128; i++) out[i] += v[i] / vs.length;
  return out;
}
