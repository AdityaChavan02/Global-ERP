import { useEffect, useRef, useState } from "react";
import PageContainer from "../shell/PageContainer";
import { Card, CardContent } from "../ui/card";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../ui/tabs";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "../ui/table";
import { FileText, Download, Trash2, Search } from "lucide-react";
import { hrmsApi, EmployeeDocument, EmployeeDocumentType, DOCUMENT_TYPE_LABELS } from "../../services/hrmsApi";
import { getCurrentUser, isHrOrAdmin } from "../../utils/auth";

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
  showOwner,
}: {
  docs: EmployeeDocument[];
  loading: boolean;
  onDelete: (id: string) => void;
  deletingId: string | null;
  showOwner?: boolean;
}) {
  const colSpan = showOwner ? 6 : 5;
  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            {showOwner && <TableHead>Employee</TableHead>}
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
              <TableCell colSpan={colSpan} className="text-center text-muted-foreground py-8">Loading…</TableCell>
            </TableRow>
          )}
          {!loading && docs.length === 0 && (
            <TableRow>
              <TableCell colSpan={colSpan} className="text-center text-muted-foreground py-8">No documents uploaded yet.</TableCell>
            </TableRow>
          )}
          {!loading &&
            docs.map((d) => (
              <TableRow key={d.id} className="hover:bg-muted">
                {showOwner && (
                  <TableCell>
                    <div className="font-medium text-foreground">{d.employee?.name ?? d.employeeId}</div>
                    <div className="text-xs text-muted-foreground">{d.employee?.department ?? ""}</div>
                  </TableCell>
                )}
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
  const user = getCurrentUser();
  const empno = user?.employee_id ?? null;
  const hrOrAdmin = isHrOrAdmin(user);

  const [docs, setDocs] = useState<EmployeeDocument[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [docType, setDocType] = useState<EmployeeDocumentType>("OTHER");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [allDocs, setAllDocs] = useState<EmployeeDocument[]>([]);
  const [loadingAll, setLoadingAll] = useState(true);
  const [orgSearch, setOrgSearch] = useState("");
  const [uploadForEmpNo, setUploadForEmpNo] = useState("");
  const [orgDocType, setOrgDocType] = useState<EmployeeDocumentType>("OTHER");
  const [orgUploading, setOrgUploading] = useState(false);
  const [orgUploadError, setOrgUploadError] = useState<string | null>(null);
  const orgFileInputRef = useRef<HTMLInputElement>(null);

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

  async function loadAll() {
    if (!hrOrAdmin) return;
    setLoadingAll(true);
    try {
      const res = await hrmsApi.listAllDocuments();
      setAllDocs(res.data ?? []);
    } catch {
      setAllDocs([]);
    } finally {
      setLoadingAll(false);
    }
  }

  useEffect(() => {
    load();
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  async function handleOrgUpload(file: File) {
    if (!uploadForEmpNo.trim()) {
      setOrgUploadError("Enter an EMPNO to upload for.");
      return;
    }
    setOrgUploading(true);
    setOrgUploadError(null);
    try {
      await hrmsApi.uploadDocumentForEmployee(uploadForEmpNo.trim(), file, orgDocType);
      await loadAll();
    } catch (e: any) {
      setOrgUploadError(e?.message ?? "Failed to upload document.");
    } finally {
      setOrgUploading(false);
      if (orgFileInputRef.current) orgFileInputRef.current.value = "";
    }
  }

  async function handleOrgDelete(id: string) {
    setDeletingId(id);
    try {
      await hrmsApi.deleteDocument(id);
      await loadAll();
    } finally {
      setDeletingId(null);
    }
  }

  const filteredAllDocs = allDocs.filter((d) => {
    const q = orgSearch.trim().toLowerCase();
    if (!q) return true;
    return (d.employee?.name ?? "").toLowerCase().includes(q) || d.employeeId.toLowerCase().includes(q) || d.filename.toLowerCase().includes(q);
  });

  const filteredDocs = docs.filter((d) => {
    const q = searchQuery.toLowerCase();
    return (
      d.filename.toLowerCase().includes(q) ||
      DOCUMENT_TYPE_LABELS[d.documentType].toLowerCase().includes(q)
    );
  });

  if (!empno) {
    return (
      <PageContainer title="Document Center">
        <Card className="border-border max-w-2xl">
          <CardContent className="pt-6 text-sm text-muted-foreground text-center py-8">
            No employee record is linked to this account.
          </CardContent>
        </Card>
      </PageContainer>
    );
  }

  return (
    <PageContainer title="Document Center">
      <Tabs defaultValue="mine" className="w-full">
        <TabsList>
          <TabsTrigger value="mine">My Documents</TabsTrigger>
          {hrOrAdmin && <TabsTrigger value="org">Org Overview</TabsTrigger>}
        </TabsList>

        <TabsContent value="mine" className="mt-4">
          <Card className="border-border">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between mb-4">
                <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">My Documents</div>
                <div className="relative sm:max-w-xs w-full">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search my documents..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-8"
                  />
                </div>
              </div>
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
              <DocumentsTable docs={filteredDocs} loading={loading} onDelete={handleDelete} deletingId={deletingId} />
            </CardContent>
          </Card>
        </TabsContent>

        {hrOrAdmin && (
          <TabsContent value="org" className="mt-4 space-y-6">
            <Card className="border-border">
              <CardContent className="pt-6">
                <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-4">Upload on Behalf of an Employee</div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <Input placeholder="EMPNO" value={uploadForEmpNo} onChange={(e) => setUploadForEmpNo(e.target.value)} className="sm:w-40" />
                  <Select value={orgDocType} onValueChange={(v) => setOrgDocType(v as EmployeeDocumentType)}>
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
                    ref={orgFileInputRef}
                    type="file"
                    disabled={orgUploading}
                    onChange={(e) => e.target.files?.[0] && handleOrgUpload(e.target.files[0])}
                    className="sm:max-w-xs"
                  />
                  {orgUploading && <span className="text-sm text-muted-foreground self-center">Uploading…</span>}
                </div>
                {orgUploadError && (
                  <div className="text-sm text-destructive bg-destructive/10 border border-destructive/20 rounded-lg px-4 py-3 mt-3">{orgUploadError}</div>
                )}
              </CardContent>
            </Card>

            <Card className="border-border">
              <CardContent className="pt-6">
                <div className="flex items-center justify-between mb-4">
                  <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Every Document, Every Employee</div>
                  <Input placeholder="Search by employee, EMPNO, or filename…" value={orgSearch} onChange={(e) => setOrgSearch(e.target.value)} className="w-72" />
                </div>
                <DocumentsTable docs={filteredAllDocs} loading={loadingAll} onDelete={handleOrgDelete} deletingId={deletingId} showOwner />
              </CardContent>
            </Card>
          </TabsContent>
        )}
      </Tabs>
    </PageContainer>
  );
}
