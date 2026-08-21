import { useEffect, useRef, useState } from "react";
import HrmsShell from "./HrmsShell";
import { Card, CardContent } from "../ui/card";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "../ui/table";
import { FileText, Download, Trash2 } from "lucide-react";
import { hrmsApi, EmployeeDocument, EmployeeDocumentType, DOCUMENT_TYPE_LABELS } from "../../services/hrmsApi";

function getMyEmpno(): string | null {
  try {
    const raw = localStorage.getItem("user");
    if (!raw) return null;
    return JSON.parse(raw)?.employee_id ?? null;
  } catch {
    return null;
  }
}

function getCurrentRole(): "HR" | "ADMIN" | "EMPLOYEE" {
  try {
    const raw = localStorage.getItem("user");
    if (!raw) return "EMPLOYEE";
    return JSON.parse(raw)?.role ?? "EMPLOYEE";
  } catch {
    return "EMPLOYEE";
  }
}

const DOCUMENT_TYPE_OPTIONS: EmployeeDocumentType[] = [
  "ID_PROOF", "ADDRESS_PROOF", "EDUCATIONAL_CERTIFICATE", "EXPERIENCE_LETTER",
  "PAN_CARD", "AADHAAR_CARD", "PASSPORT", "BANK_DOCUMENT", "OFFER_LETTER", "OTHER",
];

function fmtSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function DocumentsTable({
  docs,
  loading,
  onDelete,
  deletingId,
}: {
  docs: EmployeeDocument[];
  loading: boolean;
  onDelete: (id: string) => void;
  deletingId: string | null;
}) {
  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Document</TableHead>
            <TableHead>Type</TableHead>
            <TableHead>Size</TableHead>
            <TableHead>Uploaded</TableHead>
            <TableHead></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading && (
            <TableRow>
              <TableCell colSpan={5} className="text-center text-muted-foreground py-8">Loading…</TableCell>
            </TableRow>
          )}
          {!loading && docs.length === 0 && (
            <TableRow>
              <TableCell colSpan={5} className="text-center text-muted-foreground py-8">No documents uploaded yet.</TableCell>
            </TableRow>
          )}
          {!loading &&
            docs.map((d) => (
              <TableRow key={d.id} className="hover:bg-muted">
                <TableCell className="font-medium text-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <FileText size={14} className="text-muted-foreground" />
                    {d.filename}
                  </span>
                </TableCell>
                <TableCell>
                  <Badge variant="outline" className="text-muted-foreground">{DOCUMENT_TYPE_LABELS[d.documentType]}</Badge>
                </TableCell>
                <TableCell className="text-muted-foreground">{fmtSize(d.size)}</TableCell>
                <TableCell className="text-muted-foreground">{new Date(d.createdAt).toLocaleDateString()}</TableCell>
                <TableCell className="text-right space-x-3">
                  <a href={d.downloadURL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-primary hover:underline font-medium">
                    <Download size={12} /> Download
                  </a>
                  <button
                    onClick={() => onDelete(d.id)}
                    disabled={deletingId === d.id}
                    className="inline-flex items-center gap-1 text-xs text-destructive hover:underline font-medium disabled:opacity-50"
                  >
                    <Trash2 size={12} /> {deletingId === d.id ? "…" : "Delete"}
                  </button>
                </TableCell>
              </TableRow>
            ))}
        </TableBody>
      </Table>
    </div>
  );
}

export default function DocumentsHrms() {
  const empno = getMyEmpno();
  const role = getCurrentRole();
  const isHrOrAdmin = role === "HR" || role === "ADMIN";

  const [docs, setDocs] = useState<EmployeeDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [docType, setDocType] = useState<EmployeeDocumentType>("OTHER");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [lookupEmpNo, setLookupEmpNo] = useState("");
  const [lookupDocs, setLookupDocs] = useState<EmployeeDocument[]>([]);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookupDocType, setLookupDocType] = useState<EmployeeDocumentType>("OTHER");
  const [lookupUploading, setLookupUploading] = useState(false);
  const lookupFileInputRef = useRef<HTMLInputElement>(null);

  async function load() {
    setLoading(true);
    try {
      const res = await hrmsApi.listMyDocuments();
      setDocs(res.data ?? []);
    } catch {
      setDocs([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleUpload(file: File) {
    setUploading(true);
    setUploadError(null);
    try {
      await hrmsApi.uploadMyDocument(file, docType);
      await load();
    } catch (e: any) {
      setUploadError(e?.message ?? "Failed to upload document.");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleDelete(id: string) {
    setDeletingId(id);
    try {
      await hrmsApi.deleteDocument(id);
      await load();
    } finally {
      setDeletingId(null);
    }
  }

  async function handleLookup() {
    if (!lookupEmpNo.trim()) return;
    setLookupLoading(true);
    setLookupError(null);
    try {
      const res = await hrmsApi.listDocumentsForEmployee(lookupEmpNo.trim());
      setLookupDocs(res.data ?? []);
    } catch (e: any) {
      setLookupError(e?.message ?? "Failed to load documents.");
      setLookupDocs([]);
    } finally {
      setLookupLoading(false);
    }
  }

  async function handleLookupUpload(file: File) {
    if (!lookupEmpNo.trim()) return;
    setLookupUploading(true);
    setLookupError(null);
    try {
      await hrmsApi.uploadDocumentForEmployee(lookupEmpNo.trim(), file, lookupDocType);
      await handleLookup();
    } catch (e: any) {
      setLookupError(e?.message ?? "Failed to upload document.");
    } finally {
      setLookupUploading(false);
      if (lookupFileInputRef.current) lookupFileInputRef.current.value = "";
    }
  }

  async function handleLookupDelete(id: string) {
    setDeletingId(id);
    try {
      await hrmsApi.deleteDocument(id);
      await handleLookup();
    } finally {
      setDeletingId(null);
    }
  }

  if (!empno) {
    return (
      <HrmsShell title="Document Center">
        <Card className="border-border max-w-2xl">
          <CardContent className="pt-6 text-sm text-muted-foreground text-center py-8">
            No employee record is linked to this account.
          </CardContent>
        </Card>
      </HrmsShell>
    );
  }

  return (
    <HrmsShell title="Document Center">
      <div className="space-y-6">
        <Card className="border-border">
          <CardContent className="pt-6">
            <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-4">My Documents</div>
            <div className="flex flex-col sm:flex-row gap-2 mb-4">
              <Select value={docType} onValueChange={(v) => setDocType(v as EmployeeDocumentType)}>
                <SelectTrigger className="sm:w-56">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DOCUMENT_TYPE_OPTIONS.map((t) => (
                    <SelectItem key={t} value={t}>{DOCUMENT_TYPE_LABELS[t]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                ref={fileInputRef}
                type="file"
                disabled={uploading}
                onChange={(e) => e.target.files?.[0] && handleUpload(e.target.files[0])}
                className="sm:max-w-xs"
              />
              {uploading && <span className="text-sm text-muted-foreground self-center">Uploading…</span>}
            </div>
            {uploadError && (
              <div className="text-sm text-destructive bg-destructive/10 border border-destructive/20 rounded-lg px-4 py-3 mb-4">{uploadError}</div>
            )}
            <DocumentsTable docs={docs} loading={loading} onDelete={handleDelete} deletingId={deletingId} />
          </CardContent>
        </Card>

        {isHrOrAdmin && (
          <Card className="border-border">
            <CardContent className="pt-6">
              <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-4">Manage Employee Documents</div>
              <div className="flex gap-2 mb-4">
                <Input placeholder="EMPNO" value={lookupEmpNo} onChange={(e) => setLookupEmpNo(e.target.value)} className="w-48" />
                <Button onClick={handleLookup} disabled={lookupLoading}>{lookupLoading ? "Loading…" : "Look Up"}</Button>
              </div>
              {lookupError && (
                <div className="text-sm text-destructive bg-destructive/10 border border-destructive/20 rounded-lg px-4 py-3 mb-4">{lookupError}</div>
              )}
              {lookupEmpNo.trim() && (
                <>
                  <div className="flex flex-col sm:flex-row gap-2 mb-4">
                    <Select value={lookupDocType} onValueChange={(v) => setLookupDocType(v as EmployeeDocumentType)}>
                      <SelectTrigger className="sm:w-56">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {DOCUMENT_TYPE_OPTIONS.map((t) => (
                          <SelectItem key={t} value={t}>{DOCUMENT_TYPE_LABELS[t]}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Input
                      ref={lookupFileInputRef}
                      type="file"
                      disabled={lookupUploading}
                      onChange={(e) => e.target.files?.[0] && handleLookupUpload(e.target.files[0])}
                      className="sm:max-w-xs"
                    />
                    {lookupUploading && <span className="text-sm text-muted-foreground self-center">Uploading…</span>}
                  </div>
                  <DocumentsTable docs={lookupDocs} loading={lookupLoading} onDelete={handleLookupDelete} deletingId={deletingId} />
                </>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </HrmsShell>
  );
}
