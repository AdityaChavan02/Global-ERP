import { WriteButton } from "../ui/view-only";
import { useEffect, useRef, useState } from "react";
import { Download, Eye, FileText, Loader2, Trash2, Upload } from "lucide-react";
import { DocumentPreview } from "./EmployeeDocumentsView";

import { Label } from "../ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { notify } from "../ui/notify";
import {
  hrmsApi,
  EmployeeDocument,
  EmployeeDocumentType,
  DOCUMENT_TYPE_LABELS,
} from "../../services/hrmsApi";

const TYPE_OPTIONS: EmployeeDocumentType[] = [
  "OFFER_LETTER", "APPOINTMENT_LETTER", "ID_PROOF", "ADDRESS_PROOF",
  "EDUCATIONAL_CERTIFICATE", "EXPERIENCE_LETTER", "PAN_CARD", "AADHAAR_CARD",
  "PASSPORT", "BANK_DOCUMENT", "OTHER",
];

const fmtSize = (b: number) => (b < 1024 ? `${b} B` : b < 1024 * 1024 ? `${(b / 1024).toFixed(0)} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`);

/** HR-side documents for one employee: list, upload (with the letter types),
 *  delete. Loads its own data so the parent drawer stays simple. */
export function EmployeeDocumentsPanel({ empNo }: { empNo: string | null }) {
  const [docs, setDocs] = useState<EmployeeDocument[]>([]);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [docType, setDocType] = useState<EmployeeDocumentType>("OFFER_LETTER");
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [at, setAt] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!empNo) return;
    let cancelled = false;
    hrmsApi
      .listDocumentsForEmployee(empNo)
      .then((res) => { if (!cancelled) { setDocs(res.data ?? []); setLoadedFor(empNo); } })
      .catch(() => { if (!cancelled) { setDocs([]); setLoadedFor(empNo); } });
    return () => { cancelled = true; };
  }, [empNo]);

  const loading = !!empNo && loadedFor !== empNo;

  const refresh = async () => {
    if (!empNo) return;
    try {
      const res = await hrmsApi.listDocumentsForEmployee(empNo);
      setDocs(res.data ?? []);
    } catch {
      /* keep what we have */
    }
  };

  const handleUpload = async (file: File) => {
    if (!empNo) return;
    setUploading(true);
    try {
      await hrmsApi.uploadDocumentForEmployee(empNo, file, docType);
      await refresh();
      notify.success("Document uploaded.");
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "Upload didn't go through.");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await hrmsApi.deleteDocument(id);
      setDocs((prev) => prev.filter((d) => d.id !== id));
    } catch {
      notify.error("We couldn't remove that document just now. Please try again.");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-end gap-2 rounded-field border border-border p-3">
        <div className="flex-1">
          <Label className="mb-1.5">Document type</Label>
          <Select value={docType} onValueChange={(v) => setDocType(v as EmployeeDocumentType)}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {TYPE_OPTIONS.map((t) => <SelectItem key={t} value={t}>{DOCUMENT_TYPE_LABELS[t]}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <WriteButton
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={uploading || !empNo}
          className="inline-flex h-9 items-center gap-1.5 rounded-field border border-border px-3 text-caption font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
        >
          {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
          {uploading ? "Uploading..." : "Upload"}
        </WriteButton>
        <input ref={fileRef} type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" className="hidden" onChange={(e) => e.target.files?.[0] && handleUpload(e.target.files[0])} />
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-8 text-caption text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading documents...
        </div>
      ) : docs.length === 0 ? (
        <p className="py-8 text-center text-caption text-muted-foreground">No documents uploaded for this employee yet.</p>
      ) : (
        <ul className="divide-y divide-border rounded-field border border-border">
          {docs.map((d, i) => (
            <li key={d.id} className="flex items-center gap-2.5 px-3 py-2.5">
              <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-caption text-foreground" title={d.filename}>{d.filename}</div>
                <div className="text-caption text-muted-foreground">{DOCUMENT_TYPE_LABELS[d.documentType]} · {fmtSize(d.size)}</div>
              </div>
              <button type="button" onClick={() => setAt(i)} aria-label={`Preview ${d.filename}`} title="Preview" className="shrink-0 rounded-field p-1 text-blue-600 transition-colors hover:bg-blue-50"><Eye className="h-3.5 w-3.5" /></button>
              <a
                href={d.downloadURL}
                target="_blank"
                rel="noreferrer"
                className="shrink-0 rounded-field p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                aria-label={`Download ${d.filename}`}
              >
                <Download className="h-3.5 w-3.5" />
              </a>
              <WriteButton
                type="button"
                onClick={() => handleDelete(d.id)}
                disabled={deletingId === d.id}
                className="shrink-0 rounded-field p-1 text-crit transition-colors hover:bg-crit-soft disabled:opacity-40"
                aria-label={`Delete ${d.filename}`}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </WriteButton>
            </li>
          ))}
        </ul>
      )}
      <DocumentPreview docs={docs} index={at} onIndex={setAt} onClose={() => setAt(null)} />
    </div>
  );
}
