import { useEffect, useRef, useState } from "react";
import PageContainer from "../shell/PageContainer";
import { Card, CardContent } from "../ui/card";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../ui/tabs";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "../ui/table";
import { ShieldCheck, FileText, CheckCircle2 } from "lucide-react";
import { hrmsApi, PolicyDocumentWithStatus, PolicyAcknowledgmentAuditRow } from "../../services/hrmsApi";
import { getCurrentUser, isHr } from "../../utils/auth";

function fmt(iso: string): string {
  return new Date(iso).toLocaleString();
}

export default function CompanyPoliciesHrms() {
  const user = getCurrentUser();
  const hrOrAdmin = isHr(user);

  const [docs, setDocs] = useState<PolicyDocumentWithStatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [acknowledgingId, setAcknowledgingId] = useState<string | null>(null);
  const [ackError, setAckError] = useState<string | null>(null);

  const [uploadTitle, setUploadTitle] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [audit, setAudit] = useState<PolicyAcknowledgmentAuditRow[]>([]);
  const [loadingAudit, setLoadingAudit] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const res = await hrmsApi.getMyPolicyStatus();
      setDocs(res.data ?? []);
    } catch {
      setDocs([]);
    } finally {
      setLoading(false);
    }
  }

  async function loadAudit() {
    if (!hrOrAdmin) return;
    setLoadingAudit(true);
    try {
      const res = await hrmsApi.getPolicyAcknowledgmentAudit();
      setAudit(res.data ?? []);
    } catch {
      setAudit([]);
    } finally {
      setLoadingAudit(false);
    }
  }

  useEffect(() => {
    load();
    loadAudit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleAcknowledge(id: string) {
    setAcknowledgingId(id);
    setAckError(null);
    try {
      await hrmsApi.acknowledgePolicyDocument(id);
      await load();
      await loadAudit();
    } catch (e: any) {
      setAckError(e?.message ?? "Failed to record acknowledgment.");
    } finally {
      setAcknowledgingId(null);
    }
  }

  async function handleUpload(file: File) {
    if (!uploadTitle.trim()) {
      setUploadError("Enter a title for this policy.");
      return;
    }
    setUploading(true);
    setUploadError(null);
    setUploadSuccess(null);
    try {
      await hrmsApi.uploadPolicyDocument(uploadTitle.trim(), file);
      setUploadSuccess(`Published "${uploadTitle.trim()}". Employees will see it as a new version to acknowledge.`);
      setUploadTitle("");
      await load();
      await loadAudit();
    } catch (e: any) {
      setUploadError(e?.message ?? "Failed to upload policy document.");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  const pendingCount = docs.filter((d) => !d.acknowledged).length;

  return (
    <PageContainer title="Company Policies">
      <Tabs defaultValue="policies" className="w-full">
        <TabsList>
          <TabsTrigger value="policies">
            Policies
            {pendingCount > 0 && (
              <Badge className="ml-1.5 h-4 min-w-4 px-1 flex items-center justify-center text-caption bg-red-500 text-primary-foreground border-0">
                {pendingCount}
              </Badge>
            )}
          </TabsTrigger>
          {hrOrAdmin && <TabsTrigger value="manage">Manage</TabsTrigger>}
          {hrOrAdmin && <TabsTrigger value="audit">Audit Log</TabsTrigger>}
        </TabsList>

        <TabsContent value="policies" className="mt-4 space-y-4">
          <p className="text-sm text-muted-foreground max-w-2xl">
            Every policy below must be read and acknowledged. Acknowledging records a tamper-evident digital signature, tied to the exact document content, timestamp, and your account. This applies to everyone in the organization.
          </p>
          {ackError && (
            <div className="text-sm text-destructive bg-destructive/10 border border-destructive/20 rounded-lg px-4 py-3">{ackError}</div>
          )}
          {loading && <div className="text-sm text-muted-foreground py-8 text-center">Loading…</div>}
          {!loading && docs.length === 0 && (
            <Card className="border-border border-dashed">
              <CardContent className="py-10 text-center text-sm text-muted-foreground">No policy documents published yet.</CardContent>
            </Card>
          )}
          {!loading &&
            docs.map((doc) => (
              <Card key={doc.id} className="border-border">
                <CardContent className="pt-6 flex items-center justify-between gap-4">
                  <div className="flex items-start gap-3 min-w-0">
                    <FileText size={18} className="text-muted-foreground shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="font-medium text-foreground">{doc.title}</div>
                      <div className="text-xs text-muted-foreground mt-0.5">Version {doc.version}</div>
                      {doc.acknowledged && (
                        <div className="text-xs text-green-700 dark:text-green-400 mt-1 flex items-center gap-1">
                          <CheckCircle2 size={12} /> Signed {doc.acknowledgedAt ? fmt(doc.acknowledgedAt) : ""}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <a href={doc.downloadURL} target="_blank" rel="noreferrer" className="text-xs text-primary hover:underline font-medium">
                      View Document
                    </a>
                    {doc.acknowledged ? (
                      <Badge variant="outline" className="bg-green-100 dark:bg-green-950 text-green-700 dark:text-green-400 border-green-200 dark:border-green-900">
                        Acknowledged
                      </Badge>
                    ) : (
                      <Button size="sm" disabled={acknowledgingId === doc.id} onClick={() => handleAcknowledge(doc.id)}>
                        {acknowledgingId === doc.id ? "…" : "I Have Read & Accept"}
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
        </TabsContent>

        {hrOrAdmin && (
          <TabsContent value="manage" className="mt-4">
            <Card className="border-border max-w-2xl">
              <CardContent className="pt-6">
                <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-4">Publish a Policy Document</div>
                <div className="space-y-4">
                  <div>
                    <Label className="mb-1.5">Title</Label>
                    <Input value={uploadTitle} onChange={(e) => setUploadTitle(e.target.value)} placeholder="e.g. Code of Conduct Policy" />
                    <p className="text-xs text-muted-foreground mt-1">
                      Uploading with a title that matches an existing policy publishes it as a new version. Employees who already acknowledged the old version will need to acknowledge the new one.
                    </p>
                  </div>
                  <div>
                    <Label className="mb-1.5">Document</Label>
                    <Input ref={fileInputRef} type="file" disabled={uploading} onChange={(e) => e.target.files?.[0] && handleUpload(e.target.files[0])} />
                  </div>
                  {uploadError && (
                    <div className="text-sm text-destructive bg-destructive/10 border border-destructive/20 rounded-lg px-4 py-3">{uploadError}</div>
                  )}
                  {uploadSuccess && (
                    <div className="text-sm text-green-700 dark:text-green-400 bg-green-100/60 dark:bg-green-950/40 border border-green-200 dark:border-green-900 rounded-lg px-4 py-3">{uploadSuccess}</div>
                  )}
                  {uploading && <div className="text-sm text-muted-foreground">Uploading…</div>}
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {hrOrAdmin && (
          <TabsContent value="audit" className="mt-4">
            <Card className="border-border">
              <CardContent className="pt-6">
                <div className="flex items-center gap-2 mb-4">
                  <ShieldCheck size={16} className="text-muted-foreground" />
                  <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Acknowledgment Audit Log</div>
                </div>
                <p className="text-xs text-muted-foreground mb-4">Every signature ever recorded, across every employee and every document version. This log is create-only and cannot be edited.</p>
                <div className="overflow-x-auto min-w-0">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Employee</TableHead>
                        <TableHead>Document</TableHead>
                        <TableHead>Version</TableHead>
                        <TableHead>Signed At</TableHead>
                        <TableHead>IP Address</TableHead>
                        <TableHead>Content Hash</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {loadingAudit && (
                        <TableRow>
                          <TableCell colSpan={6} className="text-center text-muted-foreground py-8">Loading…</TableCell>
                        </TableRow>
                      )}
                      {!loadingAudit && audit.length === 0 && (
                        <TableRow>
                          <TableCell colSpan={6} className="text-center text-muted-foreground py-8">No acknowledgments recorded yet.</TableCell>
                        </TableRow>
                      )}
                      {!loadingAudit &&
                        audit.map((a) => (
                          <TableRow key={a.id} className="hover:bg-muted">
                            <TableCell>
                              <div className="font-medium text-foreground">{a.employee.name}</div>
                              <div className="text-xs text-muted-foreground">{a.employee.department ?? ""}</div>
                            </TableCell>
                            <TableCell className="text-foreground">{a.policyDocument.title}</TableCell>
                            <TableCell className="text-muted-foreground">v{a.policyDocument.version}</TableCell>
                            <TableCell className="text-muted-foreground">{fmt(a.acknowledgedAt)}</TableCell>
                            <TableCell className="text-muted-foreground font-mono text-xs">{a.ipAddress ?? "—"}</TableCell>
                            <TableCell className="text-muted-foreground font-mono text-xs">{a.contentHashAtAcceptance.slice(0, 12)}…</TableCell>
                          </TableRow>
                        ))}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        )}
      </Tabs>
    </PageContainer>
  );
}
