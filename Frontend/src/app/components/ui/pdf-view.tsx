import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";

/**
 * A PDF drawn inside the app, page by page. The browser's own PDF viewer is not used: phones do not have one inside a
 * page, and the live site's security rules stop it on computers too.
 */
const MAX_PAGES = 10;
const MAX_PIXELS = 3_000_000;

export function PdfView({ url, title, className = "" }: { url: string; title: string; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [width, setWidth] = useState(0);
  const [more, setMore] = useState(0);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setWidth((w) => (Math.abs(el.clientWidth - w) > 24 ? el.clientWidth : w));
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  useEffect(() => {
    if (!width) return;
    let live = true;
    let task: { destroy: () => Promise<void> } | null = null;
    setState("loading");
    setMore(0);
    (async () => {
      const [pdfjs, worker] = await Promise.all([
        import("pdfjs-dist/legacy/build/pdf.mjs"),
        import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url"),
      ]);
      pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
      const data = await (await fetch(url, { credentials: "same-origin", signal: AbortSignal.timeout(30_000) })).arrayBuffer();
      if (!live) return;
      const loading = pdfjs.getDocument({ data, isEvalSupported: false });
      task = loading;
      const doc = await loading.promise;
      const holder = box.current?.querySelector("[data-pages]");
      holder?.replaceChildren();
      // Pages are drawn one at a time and shown as each is ready, with a breath between them, so a long or heavy file
      // never freezes the screen. Only the first pages are drawn; the rest open in the file's own tab.
      const shown = Math.min(doc.numPages, MAX_PAGES);
      for (let n = 1; n <= shown; n++) {
        const page = await doc.getPage(n);
        if (!live) return;
        const base = page.getViewport({ scale: 1 });
        let scale = ((width - 16) / base.width) * Math.min(window.devicePixelRatio || 1, 1.5);
        if (base.width * base.height * scale * scale > MAX_PIXELS) scale = Math.sqrt(MAX_PIXELS / (base.width * base.height));
        const view = page.getViewport({ scale });
        const canvas = document.createElement("canvas");
        canvas.width = Math.floor(view.width);
        canvas.height = Math.floor(view.height);
        canvas.className = "mx-auto block w-full max-w-[900px] rounded border border-border bg-white shadow-sm";
        canvas.setAttribute("role", "img");
        canvas.setAttribute("aria-label", `${title}, page ${n} of ${doc.numPages}`);
        await page.render({ canvasContext: canvas.getContext("2d")!, viewport: view }).promise;
        page.cleanup();
        if (!live) return;
        holder?.appendChild(canvas);
        if (n === 1) setState("ready");
        await new Promise((r) => setTimeout(r, 0));
      }
      if (doc.numPages > shown) setMore(doc.numPages - shown);
      setState("ready");
    })().catch(() => { if (live) setState("failed"); });
    return () => { live = false; void task?.destroy(); };
  }, [url, width, title]);

  return (
    <div ref={box} className={`min-h-40 overflow-y-auto overscroll-contain p-2 ${className}`}>
      {state === "loading" && <div className="flex items-center justify-center py-10 text-caption text-muted-foreground"><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Preparing preview...</div>}
      {state === "failed" && (
        <div className="py-10 text-center text-caption text-muted-foreground">
          Could not show this here. <a href={url} target="_blank" rel="noreferrer" className="text-primary underline">Open it</a>
        </div>
      )}
      <div data-pages className="space-y-3" />
      {more > 0 && <div className="py-3 text-center text-caption text-muted-foreground">{more} more page{more === 1 ? "" : "s"}. <a href={url} target="_blank" rel="noreferrer" className="text-primary underline">Open the whole file</a></div>}
    </div>
  );
}
