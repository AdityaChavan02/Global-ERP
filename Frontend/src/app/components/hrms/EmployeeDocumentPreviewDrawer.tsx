import { useEffect, useRef, useState } from "react";
import { DownloadMenu } from "../ui/download-menu";
import { ChevronLeft, ChevronRight, FileWarning, Loader2 } from "lucide-react";

import { ResizableDrawer } from "../ui/resizable-drawer";
import { PdfView } from "../ui/pdf-view";
import { fetchAndDecompressZstd, getMimeTypeFromOriginalName } from "../../utils/zstdHelper";

export interface PreviewDoc {
  label: string;
  url: string;
  /** The name to save it under, when the address does not carry one. */
  fileName?: string;
}

const isZstd = (url: string) => {
  const bare = url.split("?")[0];
  return bare.endsWith(".zst") || url.includes(".zst?alt=media");
};

const guessName = (url: string) => {
  try {
    return decodeURIComponent(url.split("?")[0]).split("/").pop() || "";
  } catch {
    return "";
  }
};

/**
 * Full-height document viewer in a right drawer, with left/right arrows to
 * page through one employee's documents. Handles the zstd-compressed R2 URLs
 * the onboarding flow stores by decompressing to a blob URL on demand and
 * caching it for the life of the drawer.
 */
export function EmployeeDocumentPreviewDrawer({
  open,
  onClose,
  title,
  docs,
  loading = false,
  startAt = 0,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  docs: PreviewDoc[];
  loading?: boolean;
  /** Which document to show first. */
  startAt?: number;
}) {
  const [index, setIndex] = useState(0);
  const touch = useRef<number | null>(null);
  const [preview, setPreview] = useState<{ key: string; url: string | null; error: boolean } | null>(null);
  const blobCache = useRef<Map<string, string>>(new Map());

  // Reset to the first document each time the drawer opens (setState-in-render
  // pattern - runs before paint, no effect).
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setIndex(startAt);
  }

  const safeIndex = docs.length === 0 ? 0 : Math.min(index, docs.length - 1);
  const current = docs[safeIndex];
  const resolvedUrl = current && preview?.key === current.url ? preview.url : null;
  const error = !!current && preview?.key === current.url && preview.error;
  const resolving = !!current && preview?.key !== current.url;

  useEffect(() => {
    if (!open || !current) return;
    const doc = current;
    let cancelled = false;
    const run = async (): Promise<{ url: string | null; error: boolean }> => {
      if (!isZstd(doc.url)) return { url: doc.url, error: false };
      const cached = blobCache.current.get(doc.url);
      if (cached) return { url: cached, error: false };
      try {
        const objectUrl = await fetchAndDecompressZstd(doc.url, getMimeTypeFromOriginalName(guessName(doc.url)));
        blobCache.current.set(doc.url, objectUrl);
        return { url: objectUrl, error: false };
      } catch {
        return { url: null, error: true };
      }
    };
    run().then((r) => {
      if (!cancelled) setPreview({ key: doc.url, ...r });
    });
    return () => {
      cancelled = true;
    };
  }, [open, current]);

  // Revoke every blob URL we made once the drawer is fully closed.
  useEffect(() => {
    if (open) return;
    const cache = blobCache.current;
    return () => {
      cache.forEach((u) => URL.revokeObjectURL(u));
      cache.clear();
    };
  }, [open]);

  const name = current ? guessName(current.url) : "";
  const looksLikeImage = /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(name);

  const go = (delta: number) => setIndex(() => Math.min(docs.length - 1, Math.max(0, safeIndex + delta)));

  return (
    <ResizableDrawer
      open={open}
      onClose={onClose}
      title={title}
      subtitle={docs.length > 0 && current ? `${current.label} · ${safeIndex + 1} of ${docs.length}` : undefined}
      size="wide"
      bodyScroll={false}
      headerAction={
        current ? (
          <DownloadMenu label="Download" options={[{ format: current.fileName?.split(".").pop()?.toUpperCase() ?? (String((name || current.url) ?? "").split("?")[0].split(".").pop()?.toUpperCase() || "File"), run: () => {
            if (!current.fileName) { window.open(resolvedUrl ?? current.url, "_blank", "noopener"); return; }
            const a = document.createElement("a"); a.href = resolvedUrl ?? current.url; a.download = current.fileName; a.click();
          } }]} className="mr-6" />
        ) : undefined
      }
    >
      <div className="flex min-h-0 flex-1 flex-col">
        {loading ? (
          <div className="flex flex-1 items-center justify-center text-caption text-muted-foreground">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading documents...
          </div>
        ) : docs.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 text-caption text-muted-foreground">
            <FileWarning className="h-6 w-6" />
            No documents on file for this employee.
          </div>
        ) : (
          <>
            <div
              className="relative min-h-0 flex-1 bg-muted/40"
              onTouchStart={(e) => { touch.current = e.touches[0].clientX; }}
              onTouchEnd={(e) => {
                if (touch.current === null) return;
                const dx = e.changedTouches[0].clientX - touch.current;
                touch.current = null;
                if (Math.abs(dx) > 70) go(dx < 0 ? 1 : -1);
              }}
            >
              {resolving && !error && (
                <div className="absolute inset-0 z-10 flex items-center justify-center text-caption text-muted-foreground">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Preparing preview...
                </div>
              )}
              {error && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-caption text-muted-foreground">
                  <FileWarning className="h-6 w-6" />
                  Could not open this document.
                  <a href={current!.url} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                    Open in a new tab
                  </a>
                </div>
              )}
              {!error && resolvedUrl && looksLikeImage && (
                <div className="flex h-full w-full items-center justify-center overflow-auto p-4">
                  <img src={resolvedUrl} alt={current!.label} className="max-h-full max-w-full object-contain" />
                </div>
              )}
              {!error && resolvedUrl && !looksLikeImage && <PdfView url={resolvedUrl} title={current!.label} className="h-full" />}
            </div>

            <div className="flex shrink-0 items-center justify-between border-t border-border px-4 py-2.5 max-md:[&>button]:min-h-11 max-md:[&>button]:text-[15px]">
              <button
                type="button"
                onClick={() => go(-1)}
                disabled={safeIndex === 0}
                className="inline-flex items-center gap-1 rounded-field px-2 py-1 text-caption text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" /> Previous
              </button>
              <span className="text-caption text-muted-foreground">{safeIndex + 1} / {docs.length}</span>
              <button
                type="button"
                onClick={() => go(1)}
                disabled={safeIndex >= docs.length - 1}
                className="inline-flex items-center gap-1 rounded-field px-2 py-1 text-caption text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-40"
              >
                Next <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </>
        )}
      </div>
    </ResizableDrawer>
  );
}
