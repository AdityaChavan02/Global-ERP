import { PdfView } from "./pdf-view";
import { useEffect, useState } from "react";
import { hrmsApi } from "../../services/hrmsApi";

export interface StoredFile { id: string; name: string; url: string }

const IMAGE = /\.(png|jpe?g|gif|webp|bmp)$/i;
const PDF = /\.pdf$/i;

/** Attached photos and PDFs, shown on the page itself. */
export function FilePreviews({ files }: { files: StoredFile[] }) {
  const [urls, setUrls] = useState<Record<string, string | null>>({});
  const key = files.map((f) => f.id).join(",");

  useEffect(() => {
    let cancelled = false;
    files.forEach((f) => {
      hrmsApi.getReimbursementReceiptUrl(f.url)
        .then((res) => { if (!cancelled) setUrls((prev) => ({ ...prev, [f.id]: res.signedUrl || null })); })
        .catch(() => { if (!cancelled) setUrls((prev) => ({ ...prev, [f.id]: null })); });
    });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return (
    <ul className="space-y-3">
      {files.map((f) => {
        const url = urls[f.id];
        const isImage = IMAGE.test(f.name);
        const isPdf = PDF.test(f.name);
        return (
          <li key={f.id} className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="min-w-0 truncate text-caption text-muted-foreground">{f.name}</span>
              {url && <a href={url} target="_blank" rel="noreferrer" className="shrink-0 text-caption font-medium text-primary hover:underline">Open</a>}
            </div>
            {url === undefined && <div className="text-caption text-muted-foreground">Loading...</div>}
            {url === null && <div className="text-caption text-destructive">We couldn't open this file just now. Please try again.</div>}
            {url && isImage && <img src={url} alt={f.name} loading="lazy" decoding="async" className="max-h-96 w-full rounded-field border border-border object-contain" />}
            {url && isPdf && <PdfView url={url} title={f.name} className="max-h-96 rounded-field border border-border" />}
          </li>
        );
      })}
    </ul>
  );
}
