import { useCallback, useMemo, useRef, useState } from "react";
import { X, UploadCloud, Loader2, FileText, AlertTriangle } from "lucide-react";
import {
  uploadInvoiceFile,
  confirmInvoiceRecord,
  InvoiceUploadResult,
  PmgBillingCollectionEntry,
} from "../../services/financeApi";

type RecordType = "BILLING" | "COLLECTION";

interface Props {
  recordType: RecordType;
  /** Existing entries, used to offer a project picker. */
  entries: PmgBillingCollectionEntry[];
  onClose: () => void;
  onSaved: () => void;
}

const label = (t: RecordType) => (t === "BILLING" ? "Billing" : "Collection");

export default function AddBillingRecordModal({ recordType, entries, onClose, onSaved }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragActive, setDragActive] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ocrNote, setOcrNote] = useState<string | null>(null);

  // Verification form state
  const [uploaded, setUploaded] = useState<InvoiceUploadResult | null>(null);
  const [fileName, setFileName] = useState("");
  const [projectId, setProjectId] = useState("");
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [date, setDate] = useState("");
  const [particulars, setParticulars] = useState("");
  const [amount, setAmount] = useState("");

  const projectOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const e of entries) {
      if (e.projectId && !seen.has(e.projectId)) seen.set(e.projectId, e.projectName);
    }
    return [...seen.entries()].map(([id, name]) => ({ id, name }));
  }, [entries]);

  const handleFile = useCallback(async (file: File) => {
    setError(null);
    setOcrNote(null);
    setScanning(true);
    setFileName(file.name);
    try {
      const res = await uploadInvoiceFile(file);
      setUploaded(res);
      setInvoiceNumber(res.extracted.invoiceNumber ?? "");
      setDate(res.extracted.date ?? "");
      setParticulars(res.extracted.particulars ?? "");
      setAmount(res.extracted.amount != null ? String(res.extracted.amount) : "");
      if (res.ocrError) {
        setOcrNote("The document was saved but could not be read automatically. Enter the fields below.");
      }
    } catch (e: any) {
      setError(e?.message || "Upload failed");
      setFileName("");
    } finally {
      setScanning(false);
    }
  }, []);

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFile(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!projectId) return setError("Select a project.");
    if (!date) return setError("Enter the date.");
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0) return setError("Enter a valid amount.");

    setSaving(true);
    try {
      await confirmInvoiceRecord({
        projectId,
        recordType,
        invoiceNumber: invoiceNumber.trim() || null,
        date,
        particulars: particulars.trim() || null,
        amount: amt,
        documentUrl: uploaded?.documentUrl ?? null,
        extractedMetadata: uploaded?.extractedMetadata,
      });
      onSaved();
      onClose();
    } catch (e: any) {
      setError(e?.message || "Could not save the record.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg border border-slate-200 overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="bg-white border-b border-slate-200 p-4 flex items-center justify-between">
          <h3 className="font-bold text-slate-900">Add {label(recordType)} Record</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700"><X className="w-5 h-5" /></button>
        </div>

        <div className="p-4 space-y-4 text-xs">
          {/* Drop zone */}
          <div
            onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
            onDragLeave={() => setDragActive(false)}
            onDrop={onDrop}
            onClick={() => inputRef.current?.click()}
            className={`border-2 border-dashed rounded-lg p-6 text-center cursor-pointer transition-colors ${
              dragActive ? "border-[#010073] bg-blue-50" : "border-slate-300 hover:border-slate-400"
            }`}
          >
            <input
              ref={inputRef}
              type="file"
              accept="application/pdf,image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); }}
            />
            {scanning ? (
              <div className="flex flex-col items-center gap-2 text-[#010073]">
                <Loader2 className="w-6 h-6 animate-spin" />
                <span className="font-semibold">Scanning Document...</span>
              </div>
            ) : fileName ? (
              <div className="flex flex-col items-center gap-1 text-slate-700">
                <FileText className="w-6 h-6 text-[#010073]" />
                <span className="font-semibold">{fileName}</span>
                <span className="text-slate-400">Click to choose a different file</span>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-1 text-slate-500">
                <UploadCloud className="w-7 h-7" />
                <span className="font-semibold text-slate-700">Drag an invoice here, or click to browse</span>
                <span className="text-slate-400">PDF or image</span>
              </div>
            )}
          </div>

          {ocrNote && (
            <div className="flex items-start gap-2 text-amber-700 bg-amber-50 border border-amber-200 rounded p-2">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{ocrNote}</span>
            </div>
          )}
          {error && (
            <div className="flex items-start gap-2 text-red-700 bg-red-50 border border-red-200 rounded p-2">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Verification form */}
          <form onSubmit={handleSave} className="space-y-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Project</label>
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="w-full px-3 py-2 border rounded bg-white"
              >
                <option value="">Select a project…</option>
                {projectOptions.map((p) => (
                  <option key={p.id} value={p.id}>{p.id} — {p.name}</option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Invoice Number</label>
                <input value={invoiceNumber} onChange={(e) => setInvoiceNumber(e.target.value)} className="w-full px-3 py-2 border rounded" />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Date</label>
                <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full px-3 py-2 border rounded" />
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Particulars</label>
              <input value={particulars} onChange={(e) => setParticulars(e.target.value)} className="w-full px-3 py-2 border rounded" />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Amount (₹)</label>
              <input type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full px-3 py-2 border rounded" />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={onClose} className="px-3 py-1.5 bg-slate-200 font-bold rounded">Cancel</button>
              <button
                type="submit"
                disabled={saving || scanning}
                className="px-3 py-1.5 bg-[#010073] text-white font-bold rounded disabled:opacity-50 flex items-center gap-1.5"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Save Record
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
