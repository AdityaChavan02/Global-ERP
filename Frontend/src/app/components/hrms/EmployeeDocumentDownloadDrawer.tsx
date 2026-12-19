import { useState } from "react";
import { Download, DownloadCloud, FileText, FileWarning, Loader2 } from "lucide-react";

import { ResizableDrawer } from "../ui/resizable-drawer";
import { notify } from "../ui/notify";
import { fetchAndDecompressZstd, getMimeTypeFromOriginalName } from "../../utils/zstdHelper";
import type { PreviewDoc } from "./EmployeeDocumentPreviewDrawer";

const isZstd = (url: string) => {
  const bare = url.split("?")[0];
  return bare.endsWith(".zst") || url.includes(".zst?alt=media");
};

const baseName = (url: string) => {
  try {
    return decodeURIComponent(url.split("?")[0]).split("/").pop() || "";
  } catch {
    return "";
  }
};

/** A downloadable filename for a doc: the URL's own name, or the label. */
function fileNameFor(doc: PreviewDoc, taken: Set<string>): string {
  let name = baseName(doc.url).replace(/\.zst$/i, "");
  if (!name || !/\.[a-z0-9]{2,5}$/i.test(name)) {
    name = `${doc.label.replace(/[^a-z0-9 _-]/gi, "").trim().replace(/\s+/g, "_") || "document"}.pdf`;
  }
  let unique = name;
  let n = 2;
  while (taken.has(unique.toLowerCase())) {
    const dot = name.lastIndexOf(".");
    unique = dot > 0 ? `${name.slice(0, dot)}_${n}${name.slice(dot)}` : `${name}_${n}`;
    n += 1;
  }
  taken.add(unique.toLowerCase());
  return unique;
}

async function fetchDocBytes(url: string): Promise<ArrayBuffer> {
  if (isZstd(url)) {
    const objectUrl = await fetchAndDecompressZstd(url, getMimeTypeFromOriginalName(baseName(url)));
    try {
      return await (await fetch(objectUrl)).arrayBuffer();
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }
  return (await fetch(url)).arrayBuffer();
}

/**
 * Right drawer that lists one employee's documents with checkboxes, a
 * per-row download, and a "download selected as a zip" action. Same drawer
 * mechanics as the Tasks drawer (pushes the page left, drag-resizes).
 */
export function EmployeeDocumentDownloadDrawer({
  open,
  onClose,
  employeeName,
  docs,
  loading = false,
}: {
  open: boolean;
  onClose: () => void;
  employeeName: string;
  docs: PreviewDoc[];
  loading?: boolean;
}) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [rowBusy, setRowBusy] = useState<string | null>(null);

  // Clear the selection whenever the drawer opens (setState-in-render).
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setSelected(new Set());
  }

  const toggle = (url: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(url)) next.delete(url);
      else next.add(url);
      return next;
    });

  const allSelected = docs.length > 0 && selected.size === docs.length;
  const toggleAll = () => setSelected(allSelected ? new Set() : new Set(docs.map((d) => d.url)));

  const downloadOne = async (doc: PreviewDoc) => {
    setRowBusy(doc.url);
    try {
      const bytes = await fetchDocBytes(doc.url);
      const url = URL.createObjectURL(new Blob([bytes]));
      const a = document.createElement("a");
      a.href = url;
      a.download = fileNameFor(doc, new Set());
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch {
      notify.error("We couldn't download that document just now. Please try again.");
    } finally {
      setRowBusy(null);
    }
  };

  const downloadSelectedZip = async () => {
    const picked = docs.filter((d) => selected.has(d.url));
    if (picked.length === 0) return;
    setBusy(true);
    try {
      const JSZip = (await import("jszip")).default;
      const zip = new JSZip();
      const taken = new Set<string>();
      await Promise.all(
        picked.map(async (doc) => {
          try {
            zip.file(fileNameFor(doc, taken), await fetchDocBytes(doc.url));
          } catch {
            /* skip the ones that fail, still zip the rest */
          }
        }),
      );
      const blob = await zip.generateAsync({ type: "blob", compression: "DEFLATE", compressionOptions: { level: 6 } });
      const who = (employeeName || "employee").replace(/[^a-z0-9_-]/gi, "_");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${who}_documents.zip`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
      notify.success(`Downloaded ${picked.length} document${picked.length === 1 ? "" : "s"} as a zip.`);
    } catch {
      notify.error("We couldn't build the zip. Please try again just now. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <ResizableDrawer
      open={open}
      onClose={onClose}
      title={`${employeeName} - Documents`}
      subtitle={docs.length > 0 ? `${selected.size} of ${docs.length} selected` : undefined}
      size="regular"
      headerAction={
        <button
          type="button"
          onClick={downloadSelectedZip}
          disabled={busy || selected.size === 0}
          title="Download selected as a zip"
          aria-label="Download selected as a zip"
          className="mr-6 mt-0.5 inline-flex items-center gap-1 rounded-field px-2 py-1 text-caption text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-40"
        >
          <DownloadCloud className={`h-4 w-4 ${busy ? "animate-pulse" : ""}`} />
        </button>
      }
    >
      <div className="p-4">
        {loading ? (
          <div className="flex items-center justify-center py-16 text-caption text-muted-foreground">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading documents...
          </div>
        ) : docs.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-16 text-caption text-muted-foreground">
            <FileWarning className="h-6 w-6" />
            No documents on file for this employee.
          </div>
        ) : (
          <div className="overflow-hidden rounded-field border border-border">
            <label className="flex items-center gap-2.5 border-b border-border bg-muted px-3 py-2 text-caption font-medium text-muted-foreground">
              <input type="checkbox" checked={allSelected} onChange={toggleAll} className="size-3.5" />
              Select all
            </label>
            <ul className="divide-y divide-border">
              {docs.map((doc) => (
                <li key={doc.url} className="flex items-center gap-2.5 px-3 py-2.5 hover:bg-muted/50">
                  <input
                    type="checkbox"
                    checked={selected.has(doc.url)}
                    onChange={() => toggle(doc.url)}
                    className="size-3.5 shrink-0"
                  />
                  <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1 truncate text-caption text-foreground" title={doc.label}>
                    {doc.label}
                  </span>
                  <button
                    type="button"
                    onClick={() => downloadOne(doc)}
                    disabled={rowBusy === doc.url}
                    title="Download"
                    aria-label={`Download ${doc.label}`}
                    className="shrink-0 rounded-field p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40"
                  >
                    <Download className={`h-3.5 w-3.5 ${rowBusy === doc.url ? "animate-pulse" : ""}`} />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </ResizableDrawer>
  );
}
