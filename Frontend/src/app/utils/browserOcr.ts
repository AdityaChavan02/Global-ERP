/**
 * PaddleOCR (PP-OCRv4, run through ONNX) inside the person's own browser, as a second reader beside the server's Tesseract.
 * The models (about 15 MB) and the engine (about 15 MB) download only the first time someone reads an invoice, then stay cached.
 * Nothing is sent anywhere to do this. If it cannot run on a device, it returns nothing and the server reading stands alone.
 */
type Engine = { detect: (url: string) => Promise<{ texts: { text: string; mean: number; box?: number[][] }[] }> };
let engine: Promise<Engine | null> | null = null;

function load(): Promise<Engine | null> {
  engine ??= (async () => {
    try {
      const ort = await import("onnxruntime-web");
      // The engine files sit beside the models, served by ourselves. The loader script goes through a blob so the dev server does not try to transform it.
      const loader = URL.createObjectURL(new Blob([await (await fetch("/ocr/ort-wasm-simd-threaded.mjs")).text()], { type: "text/javascript" }));
      ort.env.wasm.wasmPaths = { mjs: loader, wasm: "/ocr/ort-wasm-simd-threaded.wasm" } as never;
      ort.env.wasm.numThreads = 1; // threads need special page headers; one thread is enough for a single invoice
      const { default: Ocr } = await import("@gutenye/ocr-browser");
      return (await Ocr.create({ models: { detectionPath: "/ocr/ch_PP-OCRv4_det_infer.onnx", recognitionPath: "/ocr/ch_PP-OCRv4_rec_infer.onnx", dictionaryPath: "/ocr/ppocr_keys_v1.txt" } })) as unknown as Engine;
    } catch (e) { console.warn("Browser OCR is not available on this device", e); return null; }
  })();
  return engine;
}

/** Puts the recognised pieces back into reading order: pieces whose heights overlap form one row, left to right. */
export function rowsOf(parts: { text: string; box?: number[][] }[]): string {
  const items = parts.filter((p) => p.box?.length).map((p) => { const ys = p.box!.map((b) => b[1]), xs = p.box!.map((b) => b[0]); return { text: p.text, top: Math.min(...ys), bottom: Math.max(...ys), left: Math.min(...xs) }; });
  items.sort((a, b) => a.top - b.top);
  const rows: { top: number; bottom: number; cells: typeof items }[] = [];
  for (const it of items) {
    const row = rows.find((r) => Math.min(r.bottom, it.bottom) - Math.max(r.top, it.top) > 0.5 * Math.min(r.bottom - r.top, it.bottom - it.top));
    if (row) { row.cells.push(it); row.top = Math.min(row.top, it.top); row.bottom = Math.max(row.bottom, it.bottom); } else rows.push({ top: it.top, bottom: it.bottom, cells: [it] });
  }
  return rows.sort((a, b) => a.top - b.top).map((r) => r.cells.sort((a, b) => a.left - b.left).map((c) => c.text).join("  ")).join("\n");
}

/** The text of an image, or "" when the engine is not available or takes too long. */
export async function readInBrowser(image: Blob, timeoutMs = 45_000): Promise<string> {
  if (!/^image\//.test(image.type)) return "";
  const url = URL.createObjectURL(image);
  try {
    const e = await Promise.race([load(), new Promise<null>((r) => setTimeout(() => r(null), timeoutMs))]);
    if (!e) return "";
    const out = await Promise.race([e.detect(url), new Promise<null>((r) => setTimeout(() => r(null), timeoutMs))]);
    return out ? rowsOf(out.texts.filter((t) => t.mean > 0.5)) : "";
  } catch (e) { console.warn("Browser OCR didn't go through.", e); return ""; } finally { URL.revokeObjectURL(url); }
}
