import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Download, Eye, FileText, Loader2 } from "lucide-react";

import { ResizableDrawer } from "../ui/resizable-drawer";
import { PdfView } from "../ui/pdf-view";
import { hrmsApi, DOCUMENT_TYPE_LABELS, type EmployeeDocument } from "../../services/hrmsApi";

const fmtSize = (b: number) => (b < 1024 ? `${b} B` : b < 1024 * 1024 ? `${(b / 1024).toFixed(0)} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`);
const isPdf = (d: EmployeeDocument) => /pdf/i.test(d.mimeType) || /\.pdf$/i.test(d.filename);
const isImage = (d: EmployeeDocument) => /^image\//i.test(d.mimeType) || /\.(png|jpe?g|webp|gif)$/i.test(d.filename);

/**
 * A preview of one document with Back and Next to move through the person's documents. PDFs are drawn page by page and
 * pictures are shown whole; anything else offers a download.
 */
export function DocumentPreview({ docs, index, onIndex, onClose }: { docs: EmployeeDocument[]; index: number | null; onIndex: (i: number) => void; onClose: () => void }) {
  const d = index == null ? null : docs[index];
  const open = !!d;
  // Arrow keys move between documents while the preview is open.
  useEffect(() => {
    if (!open || index == null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" && index < docs.length - 1) onIndex(index + 1);
      if (e.key === "ArrowLeft" && index > 0) onIndex(index - 1);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, index, docs.length, onIndex]);

  const nav = "inline-flex items-center gap-1 rounded-field px-3 py-1.5 text-body font-semibold text-blue-600 transition-colors hover:bg-blue-50 hover:text-blue-700 disabled:cursor-not-allowed disabled:text-muted-foreground/50 disabled:hover:bg-transparent";
  return (
    <ResizableDrawer
      open={open}
      onClose={onClose}
      title={d ? DOCUMENT_TYPE_LABELS[d.documentType] : "Document"}
      subtitle={d ? `${d.filename} · ${fmtSize(d.size)}` : undefined}
      headerAction={d ? <a href={d.downloadURL} target="_blank" rel="noreferrer" className="mr-8 inline-flex items-center gap-1 text-caption font-medium text-blue-600 hover:underline"><Download className="h-3.5 w-3.5" />Download</a> : undefined}
      bodyScroll={false}
    >
      {d && index != null && (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto bg-muted/40 p-3">
            {isPdf(d) ? <PdfView key={d.id} url={d.downloadURL} title={d.filename} />
              : isImage(d) ? <img key={d.id} src={d.downloadURL} alt={d.filename} className="mx-auto max-h-full max-w-full rounded border border-border bg-white object-contain" />
              : <p className="py-16 text-center text-caption text-muted-foreground">This kind of file can't yet be previewed. Use Download.</p>}
          </div>
          <div className="flex shrink-0 items-center justify-between border-t border-border bg-card px-3 py-2">
            <button type="button" className={nav} disabled={index === 0} onClick={() => onIndex(index - 1)}><ChevronLeft className="h-4 w-4" />Back</button>
            <span className="text-caption text-muted-foreground">{index + 1} of {docs.length}</span>
            <button type="button" className={nav} disabled={index >= docs.length - 1} onClick={() => onIndex(index + 1)}>Next<ChevronRight className="h-4 w-4" /></button>
          </div>
        </div>
      )}
    </ResizableDrawer>
  );
}

/** A person's documents as a list, each with an eye to preview it. Shows nothing when the viewer may not see documents. */
export function EmployeeDocumentsView({ empNo }: { empNo: string }) {
  const [docs, setDocs] = useState<EmployeeDocument[] | null>(null);
  const [at, setAt] = useState<number | null>(null);
  useEffect(() => {
    let alive = true;
    setDocs(null);
    hrmsApi.listDocumentsForEmployee(empNo).then((r) => alive && setDocs(r.data ?? [])).catch(() => alive && setDocs([]));
    return () => { alive = false; };
  }, [empNo]);

  if (docs === null) return <div className="flex items-center py-4 text-caption text-muted-foreground"><Loader2 className="mr-2 h-4 w-4 animate-spin" />Loading documents...</div>;
  if (!docs.length) return <p className="py-3 text-body text-muted-foreground">No documents uploaded yet.</p>;
  return (
    <>
      <ul className="divide-y divide-border rounded-field border border-border bg-card">
        {docs.map((d, i) => (
          <li key={d.id} className="flex items-center gap-2.5 px-3 py-2.5">
            <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-body text-foreground" title={d.filename}>{d.filename}</div>
              <div className="text-caption text-muted-foreground">{DOCUMENT_TYPE_LABELS[d.documentType]} · {fmtSize(d.size)}{d.verification === "VERIFIED" ? " · Verified" : d.verification === "REJECTED" ? " · Rejected" : ""}</div>
            </div>
            <button type="button" onClick={() => setAt(i)} aria-label={`Preview ${d.filename}`} title="Preview" className="shrink-0 rounded-field p-1.5 text-blue-600 transition-colors hover:bg-blue-50"><Eye className="h-4 w-4" /></button>
            <a href={d.downloadURL} target="_blank" rel="noreferrer" aria-label={`Download ${d.filename}`} className="shrink-0 rounded-field p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"><Download className="h-4 w-4" /></a>
          </li>
        ))}
      </ul>
      <DocumentPreview docs={docs} index={at} onIndex={setAt} onClose={() => setAt(null)} />
    </>
  );
}
