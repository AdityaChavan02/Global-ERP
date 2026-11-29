import { EmployeeDocumentPreviewDrawer } from "./EmployeeDocumentPreviewDrawer";
import { useLiveRefresh } from "../../hooks/useLiveRefresh";
import { DownloadMenu } from "../ui/download-menu";
import { RowActions } from "../ui/row-actions";
import { useIsMobile } from "../ui/use-mobile";
import { WriteButton } from "../ui/view-only";
import { useEffect, useRef, useState } from "react";
import PageContainer from "../shell/PageContainer";
import { Card, CardContent } from "../ui/card";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "../ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../ui/dialog";
import { ResizableDrawer } from "../ui/resizable-drawer";
import { FileText, Trash2, Search, X, Plus, Upload } from "lucide-react";
import {
  hrmsApi,
  EmployeeDocument,
  EmployeeDocumentType,
  DOCUMENT_TYPE_LABELS,
  DocumentClassification,
  HrDocument,
  HrDocumentDetail,
  HrmsEmployee,
} from "../../services/hrmsApi";
import { getCurrentUser, isHr, worksFor } from "../../utils/auth";
import { useMyHrPortal } from "../../hooks/useMyHrPortal";

const DOCUMENT_TYPE_OPTIONS: EmployeeDocumentType[] = [
  "ID_PROOF", "ADDRESS_PROOF", "EDUCATIONAL_CERTIFICATE", "EXPERIENCE_LETTER",
  "PAN_CARD", "AADHAAR_CARD", "PASSPORT", "BANK_DOCUMENT", "OFFER_LETTER",
  "APPOINTMENT_LETTER", "OTHER",
];

const UPLOAD_REASONS = ["Achievement", "Work", "Certification", "Training", "Personal", "Reference", "Other"];

function fmtSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString();

/** My Documents: search + classification filter + a per-row classify select. */
function MyDocumentsSection() {
  const [docs, setDocs] = useState<EmployeeDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [docType, setDocType] = useState<EmployeeDocumentType>("OTHER");
  const [reason, setReason] = useState<string>("");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [classFilter, setClassFilter] = useState<"ALL" | DocumentClassification | "UNSET">("ALL");
  const [addOpen, setAddOpen] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const phone = useIsMobile();
  const [viewAt, setViewAt] = useState<number | null>(null);

  async function load(silent = false) {
    if (!silent) setLoading(true);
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
  useLiveRefresh(() => {
    load();
  });

  async function handleUpload(file: File) {
    setUploading(true);
    setUploadError(null);
    try {
      await hrmsApi.uploadMyDocument(file, docType, reason || undefined);
      await load(true);
      setAddOpen(false);
      setReason("");
    } catch (e) {
      setUploadError(e instanceof Error ? e.message : "Failed to upload document.");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleDelete(id: string) {
    setDeletingId(id);
    try {
      await hrmsApi.deleteDocument(id);
      await load(true);
    } finally {
      setDeletingId(null);
    }
  }

  async function handleClassify(id: string, classification: DocumentClassification) {
    setDocs((prev) => prev.map((d) => (d.id === id ? { ...d, classification } : d)));
    try {
      await hrmsApi.classifyDocument(id, classification);
    } catch {
      load(true);
    }
  }

  const filtered = docs.filter((d) => {
    if (classFilter === "UNSET" && d.classification) return false;
    if (classFilter !== "ALL" && classFilter !== "UNSET" && d.classification !== classFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return d.filename.toLowerCase().includes(q) || DOCUMENT_TYPE_LABELS[d.documentType].toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6">
      <Card className="border-border">
        <CardContent className="pt-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div className="text-overline text-muted-foreground max-md:hidden">My Documents</div>
            <div data-m-bar className="flex items-center gap-3">
              <Select value={classFilter} onValueChange={(v) => setClassFilter(v as typeof classFilter)}>
                <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All</SelectItem>
                  <SelectItem value="COMPANY">Company</SelectItem>
                  <SelectItem value="PERSONAL">Personal</SelectItem>
                  <SelectItem value="UNSET">Unclassified</SelectItem>
                </SelectContent>
              </Select>
              <div className="relative w-64">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input placeholder="Search..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-8" />
              </div>
              <WriteButton
                type="button"
                onClick={() => { setUploadError(null); setAddOpen(true); }}
                className="inline-flex h-9 items-center gap-1 rounded-field border border-border px-3 text-caption font-medium text-foreground transition-colors hover:bg-muted"
              >
                <Plus className="w-3.5 h-3.5" /> Add
              </WriteButton>
            </div>
          </div>
          {phone && (
            <ul className="divide-y divide-border">
              {loading && <li className="py-8 text-center text-muted-foreground">Loading...</li>}
              {!loading && filtered.length === 0 && <li className="py-8 text-center text-muted-foreground">No documents found.</li>}
              {!loading && filtered.map((d, i) => (
                <li key={d.id} className="flex items-center gap-3">
                  <button type="button" onClick={() => setViewAt(i)} className="flex min-h-16 min-w-0 flex-1 items-center gap-3 text-left active:opacity-70">
                    <FileText className="h-6 w-6 shrink-0 text-primary" />
                    <span className="min-w-0">
                      <span className="block truncate text-[15px] font-medium text-foreground">{d.filename}</span>
                      <span className="block truncate text-[13px] text-muted-foreground">{DOCUMENT_TYPE_LABELS[d.documentType]} · {fmtDate(d.createdAt)}</span>
                    </span>
                  </button>
                  <RowActions moreActions={[
                    { kind: "view", label: "Preview", onClick: () => setViewAt(i) },
                    { kind: "download", label: "Download", onClick: () => window.open(d.downloadURL, "_blank", "noopener") },
                    { kind: "delete", label: "Delete", onClick: () => { if (window.confirm(`Delete ${d.filename}?`)) handleDelete(d.id); } },
                  ]} />
                </li>
              ))}
            </ul>
          )}
          <EmployeeDocumentPreviewDrawer
            key={viewAt ?? "closed"}
            open={viewAt !== null}
            onClose={() => setViewAt(null)}
            title="Documents"
            startAt={viewAt ?? 0}
            docs={filtered.map((d) => ({ label: d.filename, url: d.downloadURL }))}
          />
          <div className={phone ? "hidden" : "overflow-x-auto min-w-0"}>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Document</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Reason</TableHead>
                  <TableHead>Size</TableHead>
                  <TableHead>Uploaded</TableHead>
                  <TableHead>Classification</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading && <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground py-8">Loading...</TableCell></TableRow>}
                {!loading && filtered.length === 0 && (
                  <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground py-8">No documents found.</TableCell></TableRow>
                )}
                {!loading && filtered.map((d) => (
                  <TableRow key={d.id} className="hover:bg-muted">
                    <TableCell className="font-medium text-foreground">
                      <span className="inline-flex items-center gap-1.5"><FileText className="w-3.5 h-3.5 text-muted-foreground" />{d.filename}</span>
                      {d.sourceHrDocumentId && <Badge variant="outline" className="ml-2 text-muted-foreground">Assigned by HR</Badge>}
                    </TableCell>
                    <TableCell><Badge variant="outline" className="text-muted-foreground">{DOCUMENT_TYPE_LABELS[d.documentType]}</Badge></TableCell>
                    <TableCell className="text-muted-foreground">{d.reason || "-"}</TableCell>
                    <TableCell className="text-muted-foreground">{fmtSize(d.size)}</TableCell>
                    <TableCell className="text-muted-foreground">{fmtDate(d.createdAt)}</TableCell>
                    <TableCell>
                      <Select value={d.classification ?? "UNSET"} onValueChange={(v) => v !== "UNSET" && handleClassify(d.id, v as DocumentClassification)}>
                        <SelectTrigger className="w-32 h-8"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="UNSET" disabled>Unclassified</SelectItem>
                          <SelectItem value="COMPANY">Company</SelectItem>
                          <SelectItem value="PERSONAL">Personal</SelectItem>
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell className="text-right space-x-3">
                      <DownloadMenu label="Download" options={[{ format: "Original file", run: () => window.open(d.downloadURL, "_blank", "noopener") }]} />
                      <WriteButton
                        onClick={() => handleDelete(d.id)}
                        disabled={deletingId === d.id}
                        className="inline-flex items-center gap-1 text-caption text-destructive hover:underline font-medium disabled:opacity-50"
                      >
                        <Trash2 className="w-3 h-3" /> {deletingId === d.id ? "..." : "Delete"}
                      </WriteButton>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <ResizableDrawer open={addOpen} onClose={() => setAddOpen(false)} title="Add a document" size="content">
        <div className="space-y-4 p-5">
          <div>
            <Label className="mb-1.5">Document type</Label>
            <Select value={docType} onValueChange={(v) => setDocType(v as EmployeeDocumentType)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {DOCUMENT_TYPE_OPTIONS.map((t) => <SelectItem key={t} value={t}>{DOCUMENT_TYPE_LABELS[t]}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="mb-1.5">Reason for upload <span className="text-muted-foreground font-normal">(optional)</span></Label>
            <Select value={reason || "none"} onValueChange={(v) => setReason(v === "none" ? "" : v)}>
              <SelectTrigger><SelectValue placeholder="Choose a reason" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Not specified</SelectItem>
                {UPLOAD_REASONS.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="mb-1.5">File</Label>
            <WriteButton
              type="button"
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                const f = e.dataTransfer.files?.[0];
                if (f) handleUpload(f);
              }}
              className={`flex w-full flex-col items-center justify-center gap-2 rounded-card border border-dashed px-4 py-10 text-center transition-colors ${
                dragOver ? "border-primary bg-primary/5" : "border-border hover:border-primary/40 hover:bg-muted/40"
              }`}
            >
              <Upload className="h-5 w-5 text-muted-foreground" />
              <span className="text-body text-foreground">{uploading ? "Uploading..." : "Drop a file here or click to browse"}</span>
              <span className="text-caption text-muted-foreground">PDF, image or document</span>
            </WriteButton>
            <input ref={fileInputRef} type="file" className="hidden" onChange={(e) => e.target.files?.[0] && handleUpload(e.target.files[0])} />
          </div>
          {uploadError && <div className="text-body text-destructive">{uploadError}</div>}
        </div>
      </ResizableDrawer>
    </div>
  );
}

/** HR Document Center: upload + assign, small cards, click -> preview drawer. */
function DocumentCenterSection() {
  const [hrDocs, setHrDocs] = useState<HrDocument[]>([]);
  const [loading, setLoading] = useState(true);

  const [docType, setDocType] = useState<EmployeeDocumentType>("OTHER");
  const [assignMode, setAssignMode] = useState<"ALL" | "SPECIFIC">("ALL");
  const [pickerQuery, setPickerQuery] = useState("");
  const [pickerResults, setPickerResults] = useState<HrmsEmployee[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [selected, setSelected] = useState<{ empNo: string; name: string }[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedDoc, setSelectedDoc] = useState<HrDocumentDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const res = await hrmsApi.listHrDocuments();
      setHrDocs(res.data ?? []);
    } catch {
      setHrDocs([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);
  useLiveRefresh(() => {
    load();
  });

  useEffect(() => {
    const q = pickerQuery.trim();
    if (q.length < 2) {
      setPickerResults([]);
      return;
    }
    const timeout = setTimeout(async () => {
      try {
        const res = await hrmsApi.listEmployees({ search: q, limit: 8 });
        setPickerResults(res.data ?? []);
      } catch {
        setPickerResults([]);
      }
    }, 250);
    return () => clearTimeout(timeout);
  }, [pickerQuery]);

  function addSelected(emp: HrmsEmployee) {
    if (!selected.some((s) => s.empNo === emp.EMPNO)) {
      setSelected((prev) => [...prev, { empNo: emp.EMPNO, name: emp.name }]);
    }
    setPickerQuery("");
    setPickerOpen(false);
  }

  async function handleUpload(file: File) {
    if (assignMode === "SPECIFIC" && selected.length === 0) {
      setUploadError("Add at least one employee, or assign to everyone.");
      return;
    }
    setUploading(true);
    setUploadError(null);
    try {
      await hrmsApi.uploadHrDocument({
        file,
        documentType: docType,
        assignedToAll: assignMode === "ALL",
        assignedTo: selected.map((s) => s.empNo),
      });
      setSelected([]);
      await load();
    } catch (e) {
      setUploadError(e instanceof Error ? e.message : "Failed to upload document.");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function openDoc(id: string) {
    setLoadingDetail(true);
    try {
      const res = await hrmsApi.getHrDocumentDetail(id);
      setSelectedDoc(res.data ?? null);
    } catch {
      setSelectedDoc(null);
    } finally {
      setLoadingDetail(false);
    }
  }

  async function handleDeleteDoc() {
    if (!selectedDoc) return;
    setDeleting(true);
    try {
      await hrmsApi.deleteHrDocument(selectedDoc.id);
      setSelectedDoc(null);
      await load();
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <Card className="border-border max-w-2xl">
        <CardContent className="pt-6">
          <div className="text-overline text-muted-foreground mb-4">Upload & Assign a Document</div>
          <div className="space-y-4">
            <div>
              <Label className="mb-1.5">Document Type</Label>
              <Select value={docType} onValueChange={(v) => setDocType(v as EmployeeDocumentType)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {DOCUMENT_TYPE_OPTIONS.map((t) => <SelectItem key={t} value={t}>{DOCUMENT_TYPE_LABELS[t]}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label className="mb-1.5">Assign To</Label>
              <Select value={assignMode} onValueChange={(v) => setAssignMode(v as typeof assignMode)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Everyone</SelectItem>
                  <SelectItem value="SPECIFIC">Specific People</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {assignMode === "SPECIFIC" && (
              <div>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    placeholder="Search name or EMPNO..."
                    value={pickerQuery}
                    onChange={(e) => { setPickerQuery(e.target.value); setPickerOpen(true); }}
                    onFocus={() => setPickerOpen(true)}
                    onBlur={() => setTimeout(() => setPickerOpen(false), 150)}
                    className="pl-8"
                  />
                  {pickerOpen && pickerResults.length > 0 && (
                    <div className="absolute z-20 mt-1 w-full bg-popover border border-border rounded-field shadow-md max-h-64 overflow-y-auto">
                      {pickerResults.map((emp) => (
                        <button key={emp.EMPNO} onMouseDown={() => addSelected(emp)} className="w-full text-left px-3 py-2 text-body hover:bg-muted transition-colors flex items-center justify-between gap-2">
                          <span className="text-foreground truncate">{emp.name}</span>
                          <span className="text-caption text-muted-foreground font-mono shrink-0">{emp.EMPNO}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                {selected.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {selected.map((s) => (
                      <Badge key={s.empNo} variant="secondary" className="gap-1">
                        {s.name}
                        <button onClick={() => setSelected((prev) => prev.filter((x) => x.empNo !== s.empNo))}><X className="w-3 h-3" /></button>
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center gap-3">
              <Button write disabled={uploading} onClick={() => fileInputRef.current?.click()}>
                {uploading ? "Uploading..." : "Choose File & Upload"}
              </Button>
              <input ref={fileInputRef} type="file" className="hidden" onChange={(e) => e.target.files?.[0] && handleUpload(e.target.files[0])} />
            </div>
            {uploadError && <div className="text-body text-destructive">{uploadError}</div>}
          </div>
        </CardContent>
      </Card>

      <div>
        <div className="text-overline text-muted-foreground mb-3">Every File HR Has Uploaded</div>
        {loading && <div className="text-body text-muted-foreground py-8 text-center">Loading...</div>}
        {!loading && hrDocs.length === 0 && (
          <div className="text-body text-muted-foreground py-8 text-center border border-dashed border-border rounded-field">No documents uploaded yet.</div>
        )}
        {!loading && hrDocs.length > 0 && (
          <div className="grid grid-cols-2 @md:grid-cols-3 @3xl:grid-cols-4 gap-4">
            {hrDocs.map((d) => (
              <Card key={d.id} className="border-border cursor-pointer hover:border-primary transition-colors" onClick={() => openDoc(d.id)}>
                <CardContent className="pt-6">
                  <FileText className="w-5 h-5 text-muted-foreground mb-2" />
                  <div className="font-medium text-foreground text-body truncate" title={d.filename}>{d.filename}</div>
                  <div className="text-caption text-muted-foreground mt-1">{DOCUMENT_TYPE_LABELS[d.documentType]}</div>
                  <div className="text-caption text-muted-foreground">{d.assignedToAll ? "Everyone" : `${d.assignedTo.length} people`}</div>
                  <div className="text-caption text-muted-foreground">{fmtDate(d.createdAt)}</div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      <Dialog open={!!selectedDoc || loadingDetail} onOpenChange={(open) => !open && setSelectedDoc(null)}>
        <DialogContent resizable resizeKey="global-erp.hrdocument.width" defaultWidth={420} minWidth={360}>
          <DialogHeader><DialogTitle>Document Preview</DialogTitle></DialogHeader>
          {loadingDetail && <div className="text-body text-muted-foreground py-8 text-center">Loading...</div>}
          {!loadingDetail && selectedDoc && (
            <div className="space-y-4">
              <div>
                <div className="text-caption text-muted-foreground">Filename</div>
                <div className="text-body font-medium text-foreground">{selectedDoc.filename}</div>
              </div>
              <div>
                <div className="text-caption text-muted-foreground">Type</div>
                <div className="text-body text-foreground">{DOCUMENT_TYPE_LABELS[selectedDoc.documentType]}</div>
              </div>
              <div>
                <div className="text-caption text-muted-foreground">Assigned To</div>
                <div className="text-body text-foreground">
                  {selectedDoc.assignedEmployees === null
                    ? `Everyone (${selectedDoc.assignedCount} active employees)`
                    : selectedDoc.assignedEmployees.map((e) => e.name).join(", ") || "No one"}
                </div>
              </div>
              <div>
                <div className="text-caption text-muted-foreground">Uploaded</div>
                <div className="text-body text-foreground">{fmtDate(selectedDoc.createdAt)}</div>
              </div>
              <DownloadMenu label="Download" options={[{ format: "Original file", run: () => window.open(selectedDoc.downloadURL, "_blank", "noopener") }]} />
              <div className="pt-4 border-t border-border">
                <Button write variant="outline" className="text-destructive" disabled={deleting} onClick={handleDeleteDoc}>
                  <Trash2 className="w-3.5 h-3.5 mr-1.5" /> {deleting ? "Deleting..." : "Delete for Everyone"}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function DocumentsHrms() {
  const user = getCurrentUser();
  const empno = user?.employee_id ?? null;
  const inMyHrPortal = useMyHrPortal();
  const hrOrAdmin = worksFor(user, "documents") && !inMyHrPortal;

  if (!empno) {
    return (
      <PageContainer title="Documents">
        <Card className="border-border max-w-2xl">
          <CardContent className="pt-6 text-body text-muted-foreground text-center py-8">
            No employee record is linked to this account.
          </CardContent>
        </Card>
      </PageContainer>
    );
  }

  return (
    <PageContainer title="Documents">
      {hrOrAdmin ? (
        // HR Portal: Document Center only - "My Documents" is a My HR page
        // (/hrms/my-documents), not a tab here.
        <DocumentCenterSection />
      ) : (
        <MyDocumentsSection />
      )}
    </PageContainer>
  );
}
