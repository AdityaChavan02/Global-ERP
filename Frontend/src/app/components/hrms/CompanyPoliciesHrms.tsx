import { WriteButton } from "../ui/view-only";
import { useEffect, useRef, useState } from "react";
import PageContainer from "../shell/PageContainer";
import { Card, CardContent } from "../ui/card";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../ui/tabs";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "../ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "../ui/dialog";
import { ShieldCheck, FileText, CheckCircle2, Eye, BellRing } from "lucide-react";
import { hrmsApi, PolicyDocument, PolicyDocumentWithStatus, PolicyAcknowledgmentAuditRow } from "../../services/hrmsApi";
import { getCurrentUser, isHr } from "../../utils/auth";
import { useMyHrPortal } from "../../hooks/useMyHrPortal";
import { EmployeeDocumentPreviewDrawer } from "./EmployeeDocumentPreviewDrawer";

function fmt(iso: string): string {
  const d = new Date(iso);
  return `${d.toLocaleDateString("en-GB")}, ${d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true })}`;
}

function fmtDate(iso: string | null): string {
  return iso ? new Date(iso).toLocaleDateString() : "-";
}

export default function CompanyPoliciesHrms() {
  const user = getCurrentUser();
  const inMyHrPortal = useMyHrPortal();
  const hrOrAdmin = isHr(user) && !inMyHrPortal;

  const [docs, setDocs] = useState<PolicyDocumentWithStatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [ackError, setAckError] = useState<string | null>(null);

  const [previewDoc, setPreviewDoc] = useState<{ title: string; url: string } | null>(null);

  // Typed-signature dialog
  const [signDoc, setSignDoc] = useState<PolicyDocumentWithStatus | null>(null);
  const [signName, setSignName] = useState("");
  const [signing, setSigning] = useState(false);

  const [uploadTitle, setUploadTitle] = useState("");
  const [uploadEffectiveDate, setUploadEffectiveDate] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [allDocs, setAllDocs] = useState<PolicyDocument[]>([]);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const [audit, setAudit] = useState<PolicyAcknowledgmentAuditRow[]>([]);
  const [loadingAudit, setLoadingAudit] = useState(true);

  const [remindingId, setRemindingId] = useState<string | null>(null);
  const [remindNotice, setRemindNotice] = useState<{ id: string; text: string; isError: boolean } | null>(null);

  async function load(silent = false) {
    if (!silent) setLoading(true);
    try {
      const res = await hrmsApi.getMyPolicyStatus();
      setDocs(res.data ?? []);
    } catch {
      setDocs([]);
    } finally {
      setLoading(false);
    }
  }

  async function loadManage() {
    if (!hrOrAdmin) return;
    setLoadingAudit(true);
    try {
      const [auditRes, allRes] = await Promise.all([
        hrmsApi.getPolicyAcknowledgmentAudit(),
        hrmsApi.listAllPolicyDocuments(),
      ]);
      setAudit(auditRes.data ?? []);
      setAllDocs(allRes.data ?? []);
    } catch {
      setAudit([]);
      setAllDocs([]);
    } finally {
      setLoadingAudit(false);
    }
  }

  useEffect(() => {
    // The HR Portal view is Manage + Audit Log only - the personal read &
    // sign list is a My HR page (/hrms/my-company-policies), not a tab here.
    if (!hrOrAdmin) void load();
    void loadManage();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleRemind(doc: PolicyDocument) {
    setRemindingId(doc.id);
    setRemindNotice(null);
    try {
      const res = await hrmsApi.remindPolicyDocument(doc.id);
      if (res.success && res.data) {
        setRemindNotice({
          id: doc.id,
          text: res.data.unsignedCount === 0 ? "Everyone required has already signed." : `Reminded ${res.data.remindedNow} of ${res.data.unsignedCount} who haven't signed.`,
          isError: false,
        });
      } else {
        setRemindNotice({ id: doc.id, text: res.message ?? "Could not send reminders.", isError: true });
      }
    } catch (e) {
      setRemindNotice({ id: doc.id, text: e instanceof Error ? e.message : "Could not reach the server.", isError: true });
    } finally {
      setRemindingId(null);
    }
  }

  function openSign(doc: PolicyDocumentWithStatus) {
    setSignDoc(doc);
    setSignName(user?.name ?? "");
    setAckError(null);
  }

  async function confirmSign() {
    if (!signDoc || !signName.trim()) return;
    setSigning(true);
    setAckError(null);
    try {
      await hrmsApi.acknowledgePolicyDocument(signDoc.id, signName.trim());
      setSignDoc(null);
      setSignName("");
      await load(true);
      await loadManage();
    } catch (e) {
      setAckError(e instanceof Error ? e.message : "Failed to record acknowledgment.");
    } finally {
      setSigning(false);
    }
  }

  async function handleToggleActive(doc: PolicyDocument) {
    setTogglingId(doc.id);
    try {
      await hrmsApi.setPolicyDocumentActive(doc.id, !doc.isActive);
      await load(true);
      await loadManage();
    } catch {
      // surfaced by the row staying as-is; keep it quiet
    } finally {
      setTogglingId(null);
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
      await hrmsApi.uploadPolicyDocument(uploadTitle.trim(), file, uploadEffectiveDate || undefined);
      setUploadSuccess(`Published "${uploadTitle.trim()}". Everyone active has been notified to read and sign it.`);
      setUploadTitle("");
      setUploadEffectiveDate("");
      await load(true);
      await loadManage();
    } catch (e) {
      setUploadError(e instanceof Error ? e.message : "Failed to upload policy document.");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  const policyList = (
        <div className="space-y-3">
          {ackError && !signDoc && (
            <div className="text-body text-destructive bg-destructive/10 border border-destructive/20 rounded-field px-4 py-3">{ackError}</div>
          )}
          {loading && <div className="text-body text-muted-foreground py-8 text-center">Loading...</div>}
          {!loading && docs.length === 0 && (
            <Card className="border-border border-dashed">
              <CardContent className="py-10 text-center text-body text-muted-foreground">No policy documents published yet.</CardContent>
            </Card>
          )}
          {!loading &&
            docs.map((doc) => (
              <Card key={doc.id} className="border-border">
                <CardContent className="flex items-center justify-between gap-4 px-4 py-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <FileText className="w-4 h-4 text-muted-foreground shrink-0" />
                    <div className="min-w-0">
                      <div className="text-label text-foreground truncate">{doc.title}</div>
                      <div className="text-caption text-muted-foreground mt-0.5">
                        Version {doc.version}
                        {doc.effectiveDate && ` · effective ${fmtDate(doc.effectiveDate)}`}
                      </div>
                      {doc.acknowledged && doc.acknowledgedAt && (
                        <div className="mt-0.5 flex items-center gap-1 text-caption text-good">
                          <CheckCircle2 className="w-3 h-3" /> Signed {fmt(doc.acknowledgedAt)}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <button
                      type="button"
                      onClick={() => setPreviewDoc({ title: doc.title, url: doc.downloadURL })}
                      title="Review document"
                      aria-label="Review document"
                      className="rounded-field p-1.5 text-warn transition-colors hover:bg-warn-soft"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                    {doc.acknowledged ? (
                      <span className="inline-flex items-center gap-1 text-caption font-medium text-good">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Authorised
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openSign(doc)}
                        className="text-caption font-medium text-primary hover:underline"
                      >
                        Read &amp; Sign
                      </button>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
        </div>
  );

  return (
    <PageContainer title="Company Policies">
      {hrOrAdmin ? (
        <Tabs defaultValue="manage" className="w-full">
          <TabsList>
            <TabsTrigger value="manage">Manage</TabsTrigger>
            <TabsTrigger value="audit">Audit Log</TabsTrigger>
          </TabsList>

          <TabsContent value="manage" className="mt-4 space-y-6">
            <Card className="border-border max-w-2xl">
              <CardContent className="pt-6">
                <div className="text-overline text-muted-foreground mb-4">Publish a Policy Document</div>
                <div className="space-y-4">
                  <div>
                    <Label className="mb-1.5">Title</Label>
                    <Input value={uploadTitle} onChange={(e) => setUploadTitle(e.target.value)} placeholder="e.g. Code of Conduct Policy" />
                    <p className="text-caption text-muted-foreground mt-1">
                      Uploading with a title that matches an existing policy publishes it as a new version. Employees who already acknowledged the old version will need to acknowledge the new one.
                    </p>
                  </div>
                  <div>
                    <Label className="mb-1.5">Effective date (optional)</Label>
                    <Input type="date" value={uploadEffectiveDate} onChange={(e) => setUploadEffectiveDate(e.target.value)} />
                  </div>
                  <div>
                    <Label className="mb-1.5">Document</Label>
                    <Input ref={fileInputRef} type="file" disabled={uploading} onChange={(e) => e.target.files?.[0] && handleUpload(e.target.files[0])} />
                  </div>
                  {uploadError && (
                    <div className="text-body text-destructive bg-destructive/10 border border-destructive/20 rounded-field px-4 py-3">{uploadError}</div>
                  )}
                  {uploadSuccess && (
                    <div className="text-body text-good bg-good-soft border border-good/20 rounded-field px-4 py-3">{uploadSuccess}</div>
                  )}
                  {uploading && <div className="text-body text-muted-foreground">Uploading...</div>}
                </div>
              </CardContent>
            </Card>

            <Card className="border-border">
              <CardContent className="pt-6">
                <div className="text-overline text-muted-foreground mb-4">All Policy Documents</div>
                <div className="overflow-x-auto min-w-0">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Title</TableHead>
                        <TableHead>Version</TableHead>
                        <TableHead>Effective</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Signed</TableHead>
                        <TableHead>Published</TableHead>
                        <TableHead className="text-right">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {allDocs.length === 0 && (
                        <TableRow>
                          <TableCell colSpan={7} className="text-center text-muted-foreground py-8">No policy documents published yet.</TableCell>
                        </TableRow>
                      )}
                      {allDocs.map((d) => (
                        <TableRow key={d.id} className="hover:bg-muted align-top">
                          <TableCell className="text-foreground font-medium">
                            <a href={d.downloadURL} target="_blank" rel="noreferrer" className="hover:underline">{d.title}</a>
                          </TableCell>
                          <TableCell className="text-muted-foreground">v{d.version}</TableCell>
                          <TableCell className="text-muted-foreground">{fmtDate(d.effectiveDate)}</TableCell>
                          <TableCell>
                            {d.isActive ? (
                              <Badge variant="outline" className="bg-good-soft text-good border-good/20">Active</Badge>
                            ) : (
                              <Badge variant="outline" className="text-muted-foreground">Retired</Badge>
                            )}
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1.5">
                              <span className={`tabular font-medium ${d.isActive && (d.signedCount ?? 0) < (d.totalRequired ?? 0) ? "text-warn" : "text-foreground"}`}>
                                {d.signedCount ?? 0}/{d.totalRequired ?? 0}
                              </span>
                              {d.isActive && (d.signedCount ?? 0) < (d.totalRequired ?? 0) && (
                                <WriteButton
                                  type="button"
                                  title="Remind everyone who hasn't signed"
                                  aria-label="Remind everyone who hasn't signed"
                                  disabled={remindingId === d.id}
                                  onClick={() => handleRemind(d)}
                                  className="rounded-field p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-primary disabled:opacity-50"
                                >
                                  <BellRing className="h-3.5 w-3.5" />
                                </WriteButton>
                              )}
                            </div>
                            {remindNotice?.id === d.id && (
                              <div className={`mt-1 text-caption ${remindNotice.isError ? "text-destructive" : "text-good"}`}>{remindNotice.text}</div>
                            )}
                          </TableCell>
                          <TableCell className="text-muted-foreground">{fmtDate(d.createdAt)}</TableCell>
                          <TableCell className="text-right">
                            <Button write
                              size="sm"
                              variant="outline"
                              disabled={togglingId === d.id}
                              onClick={() => handleToggleActive(d)}
                            >
                              {togglingId === d.id ? "..." : d.isActive ? "Retire" : "Reactivate"}
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="audit" className="mt-4">
            <Card className="border-border">
              <CardContent className="pt-6">
                <div className="flex items-center gap-2 mb-4">
                  <ShieldCheck className="w-4 h-4 text-muted-foreground" />
                  <div className="text-overline text-muted-foreground">Acknowledgment Audit Log</div>
                </div>
                <p className="text-caption text-muted-foreground mb-4">Every signature ever recorded, across every employee and every document version. This log is create-only and cannot be edited.</p>
                <div className="overflow-x-auto min-w-0">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Employee</TableHead>
                        <TableHead>Document</TableHead>
                        <TableHead>Version</TableHead>
                        <TableHead>Signed As</TableHead>
                        <TableHead>Signed At</TableHead>
                        <TableHead>IP Address</TableHead>
                        <TableHead>Content Hash</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {loadingAudit && (
                        <TableRow>
                          <TableCell colSpan={7} className="text-center text-muted-foreground py-8">Loading...</TableCell>
                        </TableRow>
                      )}
                      {!loadingAudit && audit.length === 0 && (
                        <TableRow>
                          <TableCell colSpan={7} className="text-center text-muted-foreground py-8">No acknowledgments recorded yet.</TableCell>
                        </TableRow>
                      )}
                      {!loadingAudit &&
                        audit.map((a) => (
                          <TableRow key={a.id} className="hover:bg-muted">
                            <TableCell>
                              <div className="font-medium text-foreground">{a.employee.name}</div>
                              <div className="text-caption text-muted-foreground">{a.employee.department ?? ""}</div>
                            </TableCell>
                            <TableCell className="text-foreground">{a.policyDocument.title}</TableCell>
                            <TableCell className="text-muted-foreground">v{a.policyDocument.version}</TableCell>
                            <TableCell className="text-muted-foreground">{a.signatureName ?? "-"}</TableCell>
                            <TableCell className="text-muted-foreground">{fmt(a.acknowledgedAt)}</TableCell>
                            <TableCell className="text-muted-foreground font-mono text-caption">{a.ipAddress ?? "-"}</TableCell>
                            <TableCell className="text-muted-foreground font-mono text-caption">{a.contentHashAtAcceptance.slice(0, 12)}...</TableCell>
                          </TableRow>
                        ))}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      ) : (
        policyList
      )}

      <Dialog open={!!signDoc} onOpenChange={(o) => { if (!o) { setSignDoc(null); setSignName(""); } }}>
        <DialogContent centered className="sm:max-w-2xl max-h-[88vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Read &amp; sign: {signDoc?.title}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            {signDoc && (
              <iframe
                src={signDoc.downloadURL}
                title={signDoc.title}
                className="h-[46vh] w-full rounded-field border border-border bg-muted"
              />
            )}
            <p className="text-caption text-muted-foreground">
              Confirm that you have read version {signDoc?.version} of this policy. Type your full name below to sign it. Your name, the exact document content, the time and your IP address are recorded permanently.
            </p>
            <div>
              <Label className="mb-1.5">Full name</Label>
              <Input value={signName} onChange={(e) => setSignName(e.target.value)} placeholder="Your full name" autoFocus />
            </div>
            {ackError && signDoc && (
              <div className="text-body text-destructive bg-destructive/10 border border-destructive/20 rounded-field px-3 py-2">{ackError}</div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setSignDoc(null); setSignName(""); }} disabled={signing}>Cancel</Button>
            <Button onClick={confirmSign} disabled={signing || !signName.trim()}>
              {signing ? "Signing..." : "Sign & authorise"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <EmployeeDocumentPreviewDrawer
        open={!!previewDoc}
        onClose={() => setPreviewDoc(null)}
        title={previewDoc?.title ?? "Policy"}
        docs={previewDoc ? [{ label: previewDoc.title, url: previewDoc.url }] : []}
      />
    </PageContainer>
  );
}
