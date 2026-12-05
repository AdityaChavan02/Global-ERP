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
import { Combobox } from "../ui/combobox";
import { notify } from "../ui/notify";
import { tasksApi, DirectoryEmployee } from "../../services/tasksApi";
import { ResizableDrawer } from "../ui/resizable-drawer";
import { FileText, Trash2, Search, Plus, Upload } from "lucide-react";
import {
  hrmsApi,
  EmployeeDocument,
  EmployeeDocumentType,
  DOCUMENT_TYPE_LABELS,
  DocumentClassification,
  HrDocument,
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

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("en-GB");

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
              <span className="text-caption text-muted-foreground">PDF or photo</span>
            </WriteButton>
            <input ref={fileInputRef} type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" className="hidden" onChange={(e) => e.target.files?.[0] && handleUpload(e.target.files[0])} />
          </div>
          {uploadError && <div className="text-body text-destructive">{uploadError}</div>}
        </div>
      </ResizableDrawer>
    </div>
  );
}

/** HR Document Center, one page: say whose it is, choose the file, save. The list below follows the choice. */
const EVERYONE = "__everyone__";
const ACCEPT = ".pdf,.jpg,.jpeg,.png,.webp";

function DocumentCenterSection() {
  const [people, setPeople] = useState<DirectoryEmployee[]>([]);
  const [who, setWho] = useState("");
  const [docType, setDocType] = useState<EmployeeDocumentType>("OTHER");
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hrDocs, setHrDocs] = useState<HrDocument[]>([]);
  const [theirs, setTheirs] = useState<EmployeeDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewAt, setViewAt] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const person = who && who !== EVERYONE ? people.find((p) => p.EMPNO === who) : undefined;

  async function load(silent = false) {
    if (!silent) setLoading(true);
    try {
      if (who && who !== EVERYONE) setTheirs((await hrmsApi.listDocumentsForEmployee(who)).data ?? []);
      else setHrDocs((await hrmsApi.listHrDocuments()).data ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load the documents.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    tasksApi.directory().then((r) => r.success && setPeople(r.employees)).catch(() => setError("Could not load the list of people."));
  }, []);
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [who]);
  useLiveRefresh(() => {
    load(true);
  });

  async function save() {
    if (!who || !file) return;
    setSaving(true);
    setError(null);
    try {
      await hrmsApi.uploadHrDocument({ file, documentType: docType, assignedToAll: who === EVERYONE, assignedTo: who === EVERYONE ? [] : [who] });
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      notify.success("Document saved.");
      await load(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to upload document.");
    } finally {
      setSaving(false);
    }
  }

  const rows = person
    ? theirs.map((d) => ({ id: d.id, name: d.filename, type: d.documentType, at: d.createdAt, url: d.downloadURL, note: d.sourceHrDocumentId ? "Added by HR" : "Added by them or at joining" }))
    : hrDocs.map((d) => ({ id: d.id, name: d.filename, type: d.documentType, at: d.createdAt, url: d.downloadURL, note: d.assignedToAll ? "Everyone" : `${d.assignedTo.length} ${d.assignedTo.length === 1 ? "person" : "people"}` }));

  async function remove(id: string, name: string) {
    if (!window.confirm(person ? `Delete ${name}?` : `Delete ${name} for everyone it was given to?`)) return;
    try {
      if (person) await hrmsApi.deleteDocument(id);
      else await hrmsApi.deleteHrDocument(id);
      await load(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not delete.");
    }
  }

  return (
    <div className="max-w-2xl space-y-4">
      <Card className="border-border">
        <CardContent className="space-y-4 pt-6">
          <div>
            <Label className="mb-1.5">Whose document</Label>
            <Combobox value={who} onChange={(v) => { setWho(v); setError(null); }} placeholder="Choose a person" searchPlaceholder="Search people..."
              options={[{ value: EVERYONE, label: "Everyone" }, ...people.map((p) => ({ value: p.EMPNO, label: p.name, hint: p.department ?? undefined }))]} />
          </div>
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
            <Label className="mb-1.5">File (PDF or photo)</Label>
            <Input ref={fileInputRef} type="file" accept={ACCEPT} onChange={(e) => { setFile(e.target.files?.[0] ?? null); setError(null); }} />
          </div>
          {error && <div className="text-body text-destructive">{error}</div>}
          <Button write className="w-full" disabled={saving || !who || !file} onClick={save}>{saving ? "Saving..." : "Save document"}</Button>
        </CardContent>
      </Card>

      <Card className="border-border">
        <CardContent className="pt-6">
          <div className="text-overline text-muted-foreground mb-2">{person ? `Documents of ${person.name}` : "Files added by HR"}</div>
          {loading && <div className="py-8 text-center text-body text-muted-foreground">Loading...</div>}
          {!loading && rows.length === 0 && <div className="py-8 text-center text-body text-muted-foreground">No documents yet.</div>}
          {!loading && (
            <ul className="divide-y divide-border">
              {rows.map((d, i) => (
                <li key={d.id} className="flex items-center gap-2">
                  <button type="button" onClick={() => setViewAt(i)} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 text-left">
                    <FileText className="h-5 w-5 shrink-0 text-primary" />
                    <span className="min-w-0">
                      <span className="block truncate text-body font-medium text-foreground">{d.name}</span>
                      <span className="block truncate text-caption text-muted-foreground">{DOCUMENT_TYPE_LABELS[d.type]} · {d.note} · {fmtDate(d.at)}</span>
                    </span>
                  </button>
                  <WriteButton type="button" aria-label={`Delete ${d.name}`} onClick={() => remove(d.id, d.name)} className="shrink-0 rounded-field p-2 text-destructive hover:bg-destructive/10">
                    <Trash2 className="h-4 w-4" />
                  </WriteButton>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <EmployeeDocumentPreviewDrawer
        key={viewAt ?? "closed"}
        open={viewAt !== null}
        onClose={() => setViewAt(null)}
        title={person ? person.name : "Documents"}
        startAt={viewAt ?? 0}
        docs={rows.map((d) => ({ label: d.name, url: d.url }))}
      />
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
