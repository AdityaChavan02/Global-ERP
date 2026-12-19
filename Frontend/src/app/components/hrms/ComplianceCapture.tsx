import { useEffect, useRef, useState } from "react";
import { Camera, X } from "lucide-react";

const MAX_SIDE = 900;

/** Draws a picture or a video frame at a small size, so only a small copy is ever sent or stored. */
function toJpeg(source: CanvasImageSource, width: number, height: number): string {
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  canvas.getContext("2d")!.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.7);
}

function shrink(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => { const out = toJpeg(img, img.width, img.height); URL.revokeObjectURL(url); resolve(out); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("We couldn't read that picture just now. Please try again.")); };
    img.src = url;
  });
}

/**
 * Takes one picture to go with a non-compliance entry. "Take picture" opens the camera inside the app. Where a browser
 * does not allow that (a plain http address, or camera permission refused), the phone's own camera app is offered instead.
 */
export default function ComplianceCapture({ photo, onChange }: { photo: string; onChange: (dataUrl: string) => void }) {
  const [live, setLive] = useState(false);
  const [error, setError] = useState("");
  const [usePhoneCamera, setUsePhoneCamera] = useState(() => !(window.isSecureContext && navigator.mediaDevices?.getUserMedia));
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);

  const stop = () => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setLive(false);
  };
  useEffect(() => () => { stream.current?.getTracks().forEach((t) => t.stop()); }, []);

  const open = async () => {
    setError("");
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
      setLive(true);
    } catch (e) {
      setUsePhoneCamera(true);
      setError((e as DOMException)?.name === "NotAllowedError" ? "Camera permission was refused. Allow it in the browser, or use the button above." : "The camera could not be opened here. Use the button above.");
    }
  };
  useEffect(() => {
    if (!live || !video.current || !stream.current) return;
    video.current.srcObject = stream.current;
    video.current.play().catch(() => undefined);
  }, [live]);

  const shoot = () => {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    onChange(toJpeg(v, v.videoWidth, v.videoHeight));
    stop();
  };

  const button = "m-line flex h-11 w-full cursor-pointer items-center justify-center gap-2 text-label font-semibold";
  return (
    <div className="space-y-2">
      {photo ? (
        <div className="relative w-full">
          <img src={photo} alt="Picture taken for this entry" className="w-full rounded-2xl" />
          <button type="button" aria-label="Remove picture" onClick={() => onChange("")} className="absolute right-2 top-2 flex h-9 w-9 items-center justify-center rounded-full bg-card/80"><X className="h-4 w-4" /></button>
        </div>
      ) : usePhoneCamera ? (
        <label className={button}>
          <Camera className="h-4 w-4" /> Take picture
          <input type="file" accept="image/*" capture="environment" className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) shrink(f).then((d) => { setError(""); onChange(d); }).catch((x) => setError(x.message));
            }} />
        </label>
      ) : (
        <button type="button" className={button} onClick={open}><Camera className="h-4 w-4" /> Take picture</button>
      )}
      {error && <p className="text-caption text-crit">{error}</p>}

      {live && (
        <div className="fixed inset-0 z-[260] flex flex-col bg-black" role="dialog" aria-label="Camera">
          <video ref={video} className="min-h-0 flex-1 object-contain" playsInline muted />
          <div className="flex items-center justify-between px-8 py-6" style={{ paddingBottom: "calc(24px + env(safe-area-inset-bottom))" }}>
            <button type="button" onClick={stop} className="h-11 px-3 text-body font-semibold text-white">Cancel</button>
            <button type="button" aria-label="Take the picture" onClick={shoot} className="h-16 w-16 rounded-full border-4 border-white/60 bg-white active:scale-95" />
            <span className="w-16" aria-hidden />
          </div>
        </div>
      )}
    </div>
  );
}
