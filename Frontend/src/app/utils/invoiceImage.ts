/**
 * Cleans a photographed or scanned invoice before it is read: turned upright, big enough to read, grey with the contrast
 * stretched, and straightened when the page is tilted. Done on the person's own device, so it costs the server nothing.
 * Anything that goes wrong returns the original file, which is still readable as before.
 */

const MIN_SIDE = 1800, MAX_SIDE = 3200;

/** Tilt in degrees (-6..6) that makes the lines of text most level, found from where the dark pixels fall row by row. */
export function tiltOf(gray: Uint8ClampedArray, w: number, h: number): number {
  const step = Math.max(1, Math.floor(Math.max(w, h) / 600));
  let sum = 0, n = 0;
  for (let i = 0; i < gray.length; i += step * 7) { sum += gray[i]; n++; }
  const dark = sum / Math.max(1, n) * 0.7;
  const pts: number[] = [];
  for (let y = 0; y < h; y += step) for (let x = 0; x < w; x += step) if (gray[y * w + x] < dark) pts.push(x, y);
  if (pts.length < 400) return 0;
  let best = 0, bestVar = -1;
  for (let a = -6; a <= 6; a += 0.5) {
    const s = Math.sin((a * Math.PI) / 180), c = Math.cos((a * Math.PI) / 180);
    const bins = new Float64Array(Math.ceil((w + h) / step) + 4);
    const off = (w * Math.abs(s)) / step + 2;
    for (let i = 0; i < pts.length; i += 2) bins[Math.max(0, Math.round((pts[i] * s + pts[i + 1] * c) / step + off))]++;
    let m = 0; for (const v of bins) m += v; m /= bins.length;
    let v2 = 0; for (const v of bins) v2 += (v - m) * (v - m);
    if (v2 > bestVar) { bestVar = v2; best = a; }
  }
  return best;
}

export async function prepareInvoiceImage(file: File): Promise<File> {
  if (!/^image\/(png|jpe?g|webp|bmp)$/i.test(file.type) || typeof createImageBitmap !== "function") return file;
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    const long = Math.max(bmp.width, bmp.height);
    const k = long < MIN_SIDE ? Math.min(2.5, MIN_SIDE / long) : long > MAX_SIDE ? MAX_SIDE / long : 1;
    const w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    if (!ctx) return file;
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, w, h);
    ctx.imageSmoothingQuality = "high"; ctx.drawImage(bmp, 0, 0, w, h); bmp.close();

    // Grey, then stretch so the paper is white and the ink is dark (2nd to 98th percentile).
    const img = ctx.getImageData(0, 0, w, h), d = img.data, gray = new Uint8ClampedArray(w * h), hist = new Uint32Array(256);
    for (let i = 0, p = 0; i < d.length; i += 4, p++) { const g = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]); gray[p] = g; hist[g]++; }
    let acc = 0, lo = 0, hi = 255; const total = w * h;
    for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= total * 0.02) { lo = v; break; } }
    acc = 0; for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc >= total * 0.02) { hi = v; break; } }
    const span = Math.max(40, hi - lo);
    for (let p = 0, i = 0; p < gray.length; p++, i += 4) { const v = Math.max(0, Math.min(255, ((gray[p] - lo) * 255) / span)); gray[p] = v; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; }
    ctx.putImageData(img, 0, 0);

    // Straighten a tilted page; small tilts only, and only when it clearly helps.
    const sk = tiltOf(gray, w, h);
    let out = c;
    if (Math.abs(sk) >= 0.5) {
      const r = document.createElement("canvas"); r.width = w; r.height = h;
      const rc = r.getContext("2d");
      if (rc) { rc.fillStyle = "#fff"; rc.fillRect(0, 0, w, h); rc.translate(w / 2, h / 2); rc.rotate((sk * Math.PI) / 180); rc.drawImage(c, -w / 2, -h / 2); out = r; }
    }
    const blob = await new Promise<Blob | null>((res) => out.toBlob(res, "image/jpeg", 0.92));
    return blob ? new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : file;
  } catch {
    return file;
  }
}
