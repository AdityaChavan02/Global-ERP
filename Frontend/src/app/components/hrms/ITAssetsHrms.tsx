import { FormEvent, useEffect, useState } from "react";
import PageContainer from "../shell/PageContainer";
import { Card, CardContent } from "../ui/card";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Textarea } from "../ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { DatePicker } from "../ui/date-picker";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../ui/tabs";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "../ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "../ui/dialog";
import DownloadPdfButton from "../ui/download-pdf-button";
import { buildAssetRecordDoc } from "../../utils/exitFormDocs";
import { Search, Laptop } from "lucide-react";
import {
  listMyAssets,
  reportAssetHealth,
  uploadAssetDetailPhoto,
  getAssetRegister,
  getAssetDetail,
  getAssetPhotoUrl,
  submitITAssetAssignment,
  ITAssetDetailRow,
  AssetRegisterRow,
  AssetDetailFull,
  AssetHealthStatus,
  ASSET_HEALTH_STATUS_LABELS,
} from "../../services/assetApi";
import { getCurrentUser, isHr, isAdmin } from "../../utils/auth";
import { useMyHrPortal } from "../../hooks/useMyHrPortal";
import { useEmployeePrefill } from "../../hooks/useEmployeePrefill";

type StatusVariant = "secondary" | "warning" | "success" | "critical";
const HEALTH_VARIANTS: Record<AssetHealthStatus, StatusVariant> = {
  WORKING_FINE: "success",
  NEEDS_SERVICE: "warning",
  NEEDS_REPLACEMENT: "warning",
  DAMAGED: "critical",
  LOST: "critical",
};

const fmt = (d: string | null) => (d ? new Date(d).toLocaleDateString() : "-");

/** My IT Assets: the asset's holder reports their own health - a
 * dropdown + reason (required unless Working Fine) + note, plus photo
 * upload. HR never sets this. */
function MyAssetsSection() {
  const [assets, setAssets] = useState<ITAssetDetailRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [reportingFor, setReportingFor] = useState<ITAssetDetailRow | null>(null);
  const [healthStatus, setHealthStatus] = useState<AssetHealthStatus>("WORKING_FINE");
  const [healthReason, setHealthReason] = useState("");
  const [healthNote, setHealthNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    try {
      const res = await listMyAssets();
      setAssets(res.data ?? []);
    } catch {
      setAssets([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  function openReport(asset: ITAssetDetailRow) {
    setReportingFor(asset);
    setHealthStatus(asset.healthStatus);
    setHealthReason(asset.healthReason ?? "");
    setHealthNote(asset.healthNote ?? "");
    setError(null);
  }

  async function handleSubmitReport() {
    if (!reportingFor) return;
    if (healthStatus !== "WORKING_FINE" && !healthReason.trim()) {
      setError("A reason is required for anything other than Working Fine.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await reportAssetHealth(reportingFor.id, { healthStatus, healthReason: healthReason.trim() || undefined, healthNote: healthNote.trim() || undefined });
      setReportingFor(null);
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to submit report.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePhoto(id: string, file: File, field: "photoUrl" | "serialPlateUrl") {
    try {
      await uploadAssetDetailPhoto(id, file, field);
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to upload photo.");
    }
  }

  return (
    <Card className="border-border">
      <CardContent className="pt-6">
        <div className="text-overline text-muted-foreground mb-3">My IT Assets</div>
        <div className="overflow-x-auto min-w-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Asset</TableHead>
                <TableHead>Model</TableHead>
                <TableHead>Serial No.</TableHead>
                <TableHead>Issued</TableHead>
                <TableHead>Health</TableHead>
                <TableHead></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading && <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground py-8">Loading...</TableCell></TableRow>}
              {!loading && assets.length === 0 && (
                <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground py-8">No assets issued to you yet.</TableCell></TableRow>
              )}
              {!loading && assets.map((a) => (
                <TableRow key={a.id} className="hover:bg-muted">
                  <TableCell className="font-medium text-foreground">
                    <span className="inline-flex items-center gap-1.5"><Laptop className="w-3.5 h-3.5 text-muted-foreground" />{a.assetName}</span>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{a.modelName}</TableCell>
                  <TableCell className="text-muted-foreground">{a.serialNumber ?? "-"}</TableCell>
                  <TableCell className="text-muted-foreground">{fmt(a.dateAssigned)}</TableCell>
                  <TableCell><Badge variant={HEALTH_VARIANTS[a.healthStatus]}>{ASSET_HEALTH_STATUS_LABELS[a.healthStatus]}</Badge></TableCell>
                  <TableCell className="text-right space-x-2">
                    <label className="text-caption text-primary hover:underline cursor-pointer">
                      Photo
                      <input type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && handlePhoto(a.id, e.target.files[0], "photoUrl")} />
                    </label>
                    <Button size="sm" variant="outline" onClick={() => openReport(a)}>Report an Issue</Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>

      <Dialog open={!!reportingFor} onOpenChange={(open) => !open && setReportingFor(null)}>
        <DialogContent centered>
          <DialogHeader><DialogTitle>Report Asset Health - {reportingFor?.assetName}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div>
              <Label className="mb-1.5">Status</Label>
              <Select value={healthStatus} onValueChange={(v) => setHealthStatus(v as AssetHealthStatus)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(Object.keys(ASSET_HEALTH_STATUS_LABELS) as AssetHealthStatus[]).map((s) => (
                    <SelectItem key={s} value={s}>{ASSET_HEALTH_STATUS_LABELS[s]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {healthStatus !== "WORKING_FINE" && (
              <div>
                <Label className="mb-1.5">Reason (required)</Label>
                <Input value={healthReason} onChange={(e) => setHealthReason(e.target.value)} />
              </div>
            )}
            <div>
              <Label className="mb-1.5">Description (optional)</Label>
              <Textarea value={healthNote} onChange={(e) => setHealthNote(e.target.value)} rows={3} />
            </div>
            {error && <div className="text-body text-destructive bg-destructive/10 border border-destructive/20 rounded-field px-4 py-3">{error}</div>}
          </div>
          <DialogFooter>
            <Button disabled={submitting} onClick={handleSubmitReport}>{submitting ? "Submitting..." : "Submit"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

/** HR: type an employee -> prefill their details -> issue one or more IT
 * assets. Only available once the employee's joining date is confirmed -
 * this is the onboarding-flow step (F8 spec), not a freestanding form. */
function IssueAssetsSection() {
  const [empNo, setEmpNo] = useState("");
  const { prefill, loading: loadingEmp, notFound, lookup } = useEmployeePrefill();
  const [assetName, setAssetName] = useState("");
  const [modelName, setModelName] = useState("");
  const [serialNumber, setSerialNumber] = useState("");
  const [assetTag, setAssetTag] = useState("");
  const [dateAssigned, setDateAssigned] = useState("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [lastIssued, setLastIssued] = useState<Record<string, unknown> | null>(null);

  function handleLookup(e: FormEvent) {
    e.preventDefault();
    lookup(empNo);
  }

  const dateOfJoining = prefill?.dateOfJoining || null;
  const joiningConfirmed = !!dateOfJoining && new Date(dateOfJoining) <= new Date();

  async function handleIssue(e: FormEvent) {
    e.preventDefault();
    if (!prefill || !assetName.trim() || !assetTag.trim()) {
      setError("Asset name and asset tag are required.");
      return;
    }
    setSubmitting(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await submitITAssetAssignment({
        employeeId: prefill.empNo || empNo.trim(),
        employeeName: prefill.employeeName,
        employeeEmail: "N/A",
        status: "Active",
        assets: [{
          assetId: assetTag.trim(),
          assetName: assetName.trim(),
          assetType: "IT Asset",
          serialNumber: serialNumber.trim() || "",
          modelName: modelName.trim() || "",
          dateAssigned: dateAssigned ? new Date(dateAssigned).toISOString() : new Date().toISOString(),
          description: description.trim() || "",
        }],
      });
      if (!res.success) throw new Error(res.message || "Failed to issue asset.");
      setLastIssued({
        employeeName: prefill.employeeName,
        empNo: prefill.empNo || empNo.trim(),
        department: prefill.department,
        designation: prefill.designation,
        dateOfJoining: prefill.dateOfJoining,
        reportingManager: prefill.reportingManager,
        contactNumber: prefill.contactNumber,
        assetName: assetName.trim(),
        modelName: modelName.trim(),
        serialNumber: serialNumber.trim(),
        assetTag: assetTag.trim(),
        dateAssigned: dateAssigned || new Date().toISOString().slice(0, 10),
        description: description.trim(),
      });
      setSuccess("Asset issued successfully.");
      setAssetName(""); setModelName(""); setSerialNumber(""); setAssetTag(""); setDateAssigned(""); setDescription("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to issue asset.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card className="border-border max-w-2xl">
      <CardContent className="pt-6">
        <div className="text-overline text-muted-foreground mb-4">Issue an IT Asset</div>
        <form onSubmit={handleLookup} className="flex items-end gap-2 mb-4">
          <div className="flex-1">
            <Label className="mb-1.5">Employee Number</Label>
            <Input value={empNo} onChange={(e) => setEmpNo(e.target.value)} placeholder="e.g. EMP_MECH_01" />
          </div>
          <Button type="submit" variant="secondary" disabled={loadingEmp}>
            <Search className="w-3.5 h-3.5 mr-1.5" /> {loadingEmp ? "Looking up..." : "Look Up"}
          </Button>
        </form>

        {notFound && (
          <div className="text-body text-destructive bg-destructive/10 border border-destructive/20 rounded-field px-4 py-3 mb-4">
            No employee found for that number.
          </div>
        )}

        {prefill && (
          <>
            <div className="grid grid-cols-2 gap-3 text-body mb-4 rounded-field border border-border p-4">
              <div><span className="text-caption text-muted-foreground">Name: </span>{prefill.employeeName || "-"}</div>
              <div><span className="text-caption text-muted-foreground">Department: </span>{prefill.department || "-"}</div>
              <div><span className="text-caption text-muted-foreground">Designation: </span>{prefill.designation || "-"}</div>
              <div><span className="text-caption text-muted-foreground">Date of Joining: </span>{fmt(dateOfJoining)}</div>
              <div><span className="text-caption text-muted-foreground">Reporting Manager: </span>{prefill.reportingManager || "-"}</div>
              <div><span className="text-caption text-muted-foreground">Contact: </span>{prefill.contactNumber || "-"}</div>
            </div>

            {!joiningConfirmed ? (
              <div className="text-body text-muted-foreground py-6 text-center border border-dashed border-border rounded-field">
                Available once this employee's joining date is confirmed.
              </div>
            ) : (
              <form onSubmit={handleIssue} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div><Label className="mb-1.5">Asset Name</Label><Input value={assetName} onChange={(e) => setAssetName(e.target.value)} placeholder="e.g. Laptop" /></div>
                  <div><Label className="mb-1.5">Model</Label><Input value={modelName} onChange={(e) => setModelName(e.target.value)} /></div>
                  <div><Label className="mb-1.5">Serial Number</Label><Input value={serialNumber} onChange={(e) => setSerialNumber(e.target.value)} /></div>
                  <div><Label className="mb-1.5">Asset Tag</Label><Input value={assetTag} onChange={(e) => setAssetTag(e.target.value)} /></div>
                  <div><Label className="mb-1.5">Date Assigned</Label><DatePicker value={dateAssigned || null} onChange={(v) => setDateAssigned(v ?? "")} className="w-full" /></div>
                </div>
                <div><Label className="mb-1.5">Description</Label><Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} /></div>
                {error && <div className="text-body text-destructive bg-destructive/10 border border-destructive/20 rounded-field px-4 py-3">{error}</div>}
                {success && (
                  <div className="text-body text-good bg-good-soft border border-good/20 rounded-field px-4 py-3 flex items-center justify-between gap-3">
                    <span>{success}</span>
                    {lastIssued && (
                      <DownloadPdfButton
                        filename={`it-asset-record-${String(lastIssued.employeeName).replace(/\s+/g, "-")}`}
                        label="Download record (PDF)"
                        variant="outline"
                        html={() => buildAssetRecordDoc(lastIssued)}
                      />
                    )}
                  </div>
                )}
                <Button type="submit" disabled={submitting}>{submitting ? "Issuing..." : "Issue Asset"}</Button>
              </form>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

/** HR asset register: every issued asset, to whom, when, status - click a
 * row for the full detail drawer (make/model/serial/photo). */
function AssetRegisterSection() {
  const [rows, setRows] = useState<AssetRegisterRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [detail, setDetail] = useState<AssetDetailFull | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [serialPlateUrl, setSerialPlateUrl] = useState<string | null>(null);

  async function load() {
    try {
      const res = await getAssetRegister();
      setRows(res.data ?? []);
    } catch {
      setRows([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function openDetail(id: string) {
    setLoadingDetail(true);
    setPhotoUrl(null);
    setSerialPlateUrl(null);
    try {
      const res = await getAssetDetail(id);
      setDetail(res.data ?? null);
      if (res.data?.photoUrl) getAssetPhotoUrl(res.data.photoUrl).then((r) => setPhotoUrl(r.signedUrl)).catch(() => {});
      if (res.data?.serialPlateUrl) getAssetPhotoUrl(res.data.serialPlateUrl).then((r) => setSerialPlateUrl(r.signedUrl)).catch(() => {});
    } catch {
      setDetail(null);
    } finally {
      setLoadingDetail(false);
    }
  }

  const filtered = rows.filter((r) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return r.assetName.toLowerCase().includes(q) || r.assetAssignment.employeeName.toLowerCase().includes(q) || (r.serialNumber ?? "").toLowerCase().includes(q);
  });

  return (
    <Card className="border-border">
      <CardContent className="pt-6">
        <div className="flex items-center justify-between mb-4">
          <div className="text-overline text-muted-foreground">Asset Register</div>
          <div className="relative w-72">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search by employee, asset, or serial..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-8" />
          </div>
        </div>
        <div className="overflow-x-auto min-w-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Employee</TableHead>
                <TableHead>Asset</TableHead>
                <TableHead>Serial No.</TableHead>
                <TableHead>Assigned</TableHead>
                <TableHead>Health</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading && <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-8">Loading...</TableCell></TableRow>}
              {!loading && filtered.length === 0 && (
                <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-8">No assets found.</TableCell></TableRow>
              )}
              {!loading && filtered.map((r) => (
                <TableRow key={r.id} className="hover:bg-muted cursor-pointer" onClick={() => openDetail(r.id)}>
                  <TableCell>
                    <div className="font-medium text-foreground">{r.assetAssignment.employeeName}</div>
                    <div className="text-caption text-muted-foreground font-mono">{r.assetAssignment.employeeId}</div>
                  </TableCell>
                  <TableCell className="text-foreground">{r.assetName} <span className="text-muted-foreground">({r.modelName})</span></TableCell>
                  <TableCell className="text-muted-foreground">{r.serialNumber ?? "-"}</TableCell>
                  <TableCell className="text-muted-foreground">{fmt(r.dateAssigned)}</TableCell>
                  <TableCell><Badge variant={HEALTH_VARIANTS[r.healthStatus]}>{ASSET_HEALTH_STATUS_LABELS[r.healthStatus]}</Badge></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>

      <Dialog open={!!detail || loadingDetail} onOpenChange={(open) => !open && setDetail(null)}>
        <DialogContent resizable resizeKey="globalerp.asset.register.width" defaultWidth={440} minWidth={360}>
          <DialogHeader>
            <DialogTitle>Asset Detail</DialogTitle>
          </DialogHeader>
          {loadingDetail && <div className="text-body text-muted-foreground py-8 text-center">Loading...</div>}
          {!loadingDetail && detail && (
            <div className="space-y-4">
              <DownloadPdfButton
                filename={`it-asset-record-${detail.assetAssignment.employee.name.replace(/\s+/g, "-")}`}
                label="Download issuance record (PDF)"
                variant="outline"
                html={() => buildAssetRecordDoc({
                  employeeName: detail.assetAssignment.employee.name,
                  empNo: detail.assetAssignment.employeeId,
                  department: detail.assetAssignment.employee.department,
                  designation: detail.assetAssignment.employee.designation,
                  dateOfJoining: fmt(detail.assetAssignment.employee.dateOfJoining),
                  reportingManager: detail.assetAssignment.employee.reportingManagerId,
                  contactNumber: detail.assetAssignment.employee.presentMobile,
                  assetName: detail.assetName,
                  modelName: detail.modelName,
                  serialNumber: detail.serialNumber,
                  assetTag: detail.assetId,
                  dateAssigned: fmt(detail.dateAssigned),
                  description: detail.description,
                  healthStatus: ASSET_HEALTH_STATUS_LABELS[detail.healthStatus],
                  healthReason: detail.healthReason,
                  healthNote: detail.healthNote,
                })}
              />
              <div className="grid grid-cols-2 gap-3">
                <div><div className="text-caption text-muted-foreground">Employee</div><div className="text-body font-medium text-foreground">{detail.assetAssignment.employee.name}</div></div>
                <div><div className="text-caption text-muted-foreground">Department</div><div className="text-body text-foreground">{detail.assetAssignment.employee.department ?? "-"}</div></div>
                <div><div className="text-caption text-muted-foreground">Designation</div><div className="text-body text-foreground">{detail.assetAssignment.employee.designation ?? "-"}</div></div>
                <div><div className="text-caption text-muted-foreground">Contact</div><div className="text-body text-foreground">{detail.assetAssignment.employee.presentMobile ?? "-"}</div></div>
              </div>
              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-border">
                <div><div className="text-caption text-muted-foreground">Make / Model</div><div className="text-body text-foreground">{detail.assetName} / {detail.modelName}</div></div>
                <div><div className="text-caption text-muted-foreground">Serial No.</div><div className="text-body text-foreground">{detail.serialNumber ?? "-"}</div></div>
                <div><div className="text-caption text-muted-foreground">Asset Tag</div><div className="text-body text-foreground">{detail.assetId}</div></div>
                <div><div className="text-caption text-muted-foreground">Assigned</div><div className="text-body text-foreground">{fmt(detail.dateAssigned)}</div></div>
              </div>
              <div>
                <div className="text-caption text-muted-foreground">Health</div>
                <Badge variant={HEALTH_VARIANTS[detail.healthStatus]}>{ASSET_HEALTH_STATUS_LABELS[detail.healthStatus]}</Badge>
                {detail.healthReason && <div className="text-body text-foreground mt-1">{detail.healthReason}</div>}
                {detail.healthNote && <div className="text-caption text-muted-foreground mt-1">{detail.healthNote}</div>}
              </div>
              {(photoUrl || serialPlateUrl) && (
                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-border">
                  {photoUrl && <div><div className="text-caption text-muted-foreground mb-1">Photo</div><img src={photoUrl} alt="Asset" className="rounded-field border border-border" /></div>}
                  {serialPlateUrl && <div><div className="text-caption text-muted-foreground mb-1">Serial Plate</div><img src={serialPlateUrl} alt="Serial plate" className="rounded-field border border-border" /></div>}
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
}

export default function ITAssetsHrms() {
  const user = getCurrentUser();
  const inMyHrPortal = useMyHrPortal();
  const hrOrAdmin = (isHr(user) || isAdmin(user)) && !inMyHrPortal;

  return (
    <PageContainer title="IT Asset Issuance">
      {hrOrAdmin ? (
        <Tabs defaultValue="issue" className="w-full">
          <TabsList>
            <TabsTrigger value="issue">Issue Assets</TabsTrigger>
            <TabsTrigger value="register">Asset Register</TabsTrigger>
          </TabsList>
          <TabsContent value="issue" className="mt-4"><IssueAssetsSection /></TabsContent>
          <TabsContent value="register" className="mt-4"><AssetRegisterSection /></TabsContent>
        </Tabs>
      ) : (
        <MyAssetsSection />
      )}
    </PageContainer>
  );
}
