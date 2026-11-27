import { useCallback, useMemo, useRef, useState } from "react";
import { UploadCloud, Loader2, FileText, AlertTriangle } from "lucide-react";
import {
  uploadInvoiceFile,
  confirmInvoiceRecord,
  InvoiceUploadResult,
  PmgBillingCollectionEntry,
} from "../../services/financeApi";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "../ui/dialog";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { DatePicker } from "../ui/date-picker";
import { Label } from "../ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select";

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
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="sm:max-w-lg gap-5">
        <DialogHeader>
          <DialogTitle className="text-section">Add {label(recordType)} Record</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          {/* Drop zone */}
          <div
            onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
            onDragLeave={() => setDragActive(false)}
            onDrop={onDrop}
            onClick={() => inputRef.current?.click()}
            className={`rounded-card border-2 border-dashed p-6 text-center cursor-pointer transition-base ${
              dragActive ? "border-primary bg-accent" : "border-border hover:border-muted-foreground/60"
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
              <div className="flex flex-col items-center gap-2 text-primary">
                <Loader2 className="w-6 h-6 animate-spin" />
                <span className="text-label">Scanning Document...</span>
              </div>
            ) : fileName ? (
              <div className="flex flex-col items-center gap-1 text-foreground">
                <FileText className="w-6 h-6 text-primary" />
                <span className="text-label">{fileName}</span>
                <span className="text-caption">Click to choose a different file</span>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-1 text-muted-foreground">
                <UploadCloud className="w-7 h-7" />
                <span className="text-label text-foreground">Drag an invoice here, or click to browse</span>
                <span className="text-caption">PDF or image</span>
              </div>
            )}
          </div>

          {ocrNote && (
            <div className="flex items-start gap-2 rounded-field border border-warn/30 bg-warn-soft p-2 text-caption text-warn">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{ocrNote}</span>
            </div>
          )}
          {error && (
            <div className="flex items-start gap-2 rounded-field border border-crit/30 bg-crit-soft p-2 text-caption text-crit">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Verification form */}
          <form onSubmit={handleSave} className="space-y-4">
            <div className="space-y-1.5">
              <Label className="text-label">Project</Label>
              <Select value={projectId} onValueChange={setProjectId}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select a project..." />
                </SelectTrigger>
                <SelectContent>
                  {projectOptions.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.id} - {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-label">Invoice Number</Label>
                <Input value={invoiceNumber} onChange={(e) => setInvoiceNumber(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-label">Date</Label>
                <DatePicker value={date || null} onChange={(v) => setDate(v ?? "")} className="w-full" />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-label">Particulars</Label>
              <Input value={particulars} onChange={(e) => setParticulars(e.target.value)} />
            </div>

            <div className="space-y-1.5">
              <Label className="text-label">Amount (₹)</Label>
              <Input type="number" step="0.01" className="tabular" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </div>

            <DialogFooter className="gap-2 @md:gap-2">
              <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
              <Button type="submit" disabled={saving || scanning}>
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Save Record
              </Button>
            </DialogFooter>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
