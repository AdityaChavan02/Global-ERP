import { FormEvent, useEffect, useState } from "react";
import { useLiveRefresh } from "../../hooks/useLiveRefresh";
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
import { Combobox } from "../ui/combobox";
import { tasksApi, DirectoryEmployee } from "../../services/tasksApi";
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

const fmt = (d: string | null) => (d ? new Date(d).toLocaleDateString("en-GB") : "-");

/** My Assets: the asset's holder reports their own health - a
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
  useLiveRefresh(() => {
    void load();
  });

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
      setError("A reason is needed for anything other than Working Fine.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await reportAssetHealth(reportingFor.id, { healthStatus, healthReason: healthReason.trim() || undefined, healthNote: healthNote.trim() || undefined });
      setReportingFor(null);
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "We couldn't submit report just now. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePhoto(id: string, file: File, field: "photoUrl" | "serialPlateUrl") {
    try {
      await uploadAssetDetailPhoto(id, file, field);
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "We couldn't upload photo just now. Please try again.");
    }
  }

  return (
    <Card className="border-border">
      <CardContent className="pt-6">
        <div className="text-overline text-muted-foreground mb-3">My Assets</div>
        {loading && <div className="py-8 text-center text-muted-foreground">Loading...</div>}
        {!loading && assets.length === 0 && <div className="py-8 text-center text-muted-foreground">No assets issued to you yet.</div>}
        <ul className="grid gap-3 @3xl:grid-cols-2">
          {!loading && assets.map((a) => (
            <li key={a.id} className="space-y-2 rounded-card border border-border p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex min-w-0 items-center gap-2 text-body font-semibold text-foreground"><Laptop className="h-4 w-4 shrink-0 text-primary" /><span className="truncate">{a.assetName}</span></span>
                <Badge variant={HEALTH_VARIANTS[a.healthStatus]}>{ASSET_HEALTH_STATUS_LABELS[a.healthStatus]}</Badge>
              </div>
              <dl className="grid grid-cols-2 gap-x-3 gap-y-1">
                {([["Model", a.modelName], ["Serial no.", a.serialNumber], ["Asset tag", a.assetId], ["Issued on", fmt(a.dateAssigned)], ["Warranty till", a.warrantyDate ? fmt(a.warrantyDate) : ""], ["Details", a.description]] as const)
                  .filter(([, v]) => !!v)
                  .map(([k, v]) => (
                    <div key={k} className="min-w-0">
                      <dt className="text-caption text-muted-foreground">{k}</dt>
                      <dd className="break-words text-body text-foreground">{v}</dd>
                    </div>
                  ))}
              </dl>
              <div className="flex items-center justify-between gap-2">
                <label className="cursor-pointer text-caption font-medium text-primary hover:underline">
                  Add photo
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && handlePhoto(a.id, e.target.files[0], "photoUrl")} />
                </label>
                <Button size="sm" variant="outline" onClick={() => openReport(a)}>Report an issue</Button>
              </div>
            </li>
          ))}
        </ul>
        {error && !reportingFor && <div className="mt-2 text-body text-destructive">{error}</div>}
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
                <Label className="mb-1.5">Reason (please add one)</Label>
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
function IssueAssetsSection({ onIssued }: { onIssued: () => void }) {
  const [empNo, setEmpNo] = useState("");
  const [people, setPeople] = useState<DirectoryEmployee[]>([]);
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

  useEffect(() => {
    tasksApi.directory().then((r) => r.success && setPeople(r.employees)).catch(() => setError("Could not load the list of people."));
  }, []);

  const dateOfJoining = prefill?.dateOfJoining || null;
  async function handleIssue(e: FormEvent) {
    e.preventDefault();
    if (!prefill || !assetName.trim() || !assetTag.trim()) {
      setError("Please add asset name and asset tag.");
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
        add: true,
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
      if (!res.success) throw new Error(res.message || "We couldn't issue asset.");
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
      onIssued();
    } catch (err) {
      setError(err instanceof Error ? err.message : "We couldn't issue asset.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card className="border-border max-w-2xl">
      <CardContent className="pt-6">
        <div className="text-overline text-muted-foreground mb-4">Give an asset</div>
        <div className="mb-4">
          <Label className="mb-1.5">Person</Label>
          <Combobox value={empNo} onChange={(v) => { setEmpNo(v); setSuccess(null); setError(null); lookup(v); }} placeholder="Choose a person" searchPlaceholder="Search people..."
            options={people.map((p) => ({ value: p.EMPNO, label: p.name, hint: p.department ?? undefined }))} />
        </div>
        {loadingEmp && <div className="mb-3 text-caption text-muted-foreground">Loading...</div>}
        {notFound && <div className="mb-3 text-body text-destructive">We couldn't read that person's record just now. Please try again.</div>}

        {prefill && (
          <>
              <form onSubmit={handleIssue} className="space-y-4">
                <div className="grid gap-4 @md:grid-cols-2">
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
                <Button type="submit" disabled={submitting}>{submitting ? "Saving..." : "Give asset"}</Button>
              </form>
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
  useLiveRefresh(() => {
    void load();
  });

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
        <DialogContent resizable resizeKey="global-erp.asset.register.width" defaultWidth={440} minWidth={360}>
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

export function AssetRegisterSectionWrapper() {
  return <AssetRegisterSection />;
}

export default function ITAssetsHrms() {
  return (
    <PageContainer title="My Assets">
      <MyAssetsSection />
    </PageContainer>
  );
}
