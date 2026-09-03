import { useCallback, useState } from "react";
import { Search, Check } from "lucide-react";
import PageContainer from "../shell/PageContainer";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Badge } from "../ui/badge";
import { DatePicker } from "../ui/date-picker";
import { notify } from "../ui/notify";
import { assetIssuanceApi } from "../../services/assetApi";
import { getEmployeeByEmpNo } from "../../services/adminApi";
import DownloadPdfButton from "../ui/download-pdf-button";
import { buildAssetIssuanceDoc } from "../../utils/exitFormDocs";

type Obj = Record<string, unknown>;
const asObj = (v: unknown): Obj => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});
const s = (v: unknown) => (v == null ? "" : String(v));

const CONDITIONS = ["New", "Good", "Fair"];

const TERMS = [
  "The Asset(s) remain the sole property of the Company at all times, are issued solely for official business use, and the employee is responsible for their safekeeping and proper handling throughout the period of use.",
  "Physical damage / loss: in the event of any physical damage, breakage, theft, or loss of the Asset(s) arising from the employee's negligence, misuse, or mishandling, the repair cost or the current depreciated value of the Asset (as assessed by the IT/HR Department) shall be borne by the employee and may be recovered through payroll deduction or direct payment.",
  "Software / technical issues: any software malfunction, operating system errors, virus or malware issues, hardware failure due to normal wear and tear, or manufacturing defects will be assessed and rectified by the Company's IT Department at the Company's own cost, free of charge to the employee.",
  "Any damage, malfunction, loss, or theft must be reported to the IT Department within 24 hours; unauthorised software installation, jailbreaking or rooting, or use of the Asset(s) for personal or illegal activity is strictly prohibited.",
  "The Asset(s), with all accessories, must be returned in good working condition at the time of resignation, termination, or on request; failure to do so will result in recovery of the full replacement cost from the employee's full and final settlement, and the Company reserves the right to remotely monitor, lock, or wipe data on the Asset(s) for security purposes.",
];

export default function ITAssetFormHrms() {
  const [empNo, setEmpNo] = useState("");
  const [loaded, setLoaded] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("Active");
  const [savedAt, setSavedAt] = useState<string | null>(null);

  const [header, setHeader] = useState({
    employeeName: "", department: "", designation: "", dateOfJoining: "",
    reportingManager: "", officeLocation: "", contactNumber: "",
  });
  const [laptop, setLaptop] = useState<Obj>({});
  const [mobile, setMobile] = useState<Obj>({});
  const [ack, setAck] = useState<Obj>({});
  const [ret, setRet] = useState<Obj>({});

  const load = useCallback(async (id: string) => {
    setBusy(true);
    setNotFound(false);
    try {
      const [rec, emp] = await Promise.all([
        assetIssuanceApi.get(id).catch(() => ({ success: false } as const)),
        getEmployeeByEmpNo(id).catch(() => null),
      ]);
      const e = emp as Record<string, unknown> | null;
      const form = rec.success && rec.data ? asObj(rec.data.issuanceForm) : {};
      if (!rec.success && !e) { setNotFound(true); setBusy(false); return; }
      const eh = asObj(form.employee);
      setHeader({
        employeeName: s(eh.name) || s(e?.name) || (rec.success ? s(rec.data?.employeeName) : ""),
        department: s(eh.department) || s(e?.department),
        designation: s(eh.designation) || s(e?.designation),
        dateOfJoining: s(eh.dateOfJoining) || (e?.dateOfJoining ? String(e.dateOfJoining).slice(0, 10) : ""),
        reportingManager: s(eh.reportingManager) || s(e?.reportingManager),
        officeLocation: s(eh.officeLocation),
        contactNumber: s(eh.contactNumber) || s(e?.presentMobile),
      });
      setLaptop(asObj(form.laptop));
      setMobile(asObj(form.mobile));
      setAck(asObj(form.acknowledgement));
      setRet(asObj(form.assetReturn));
      if (rec.success && rec.data) { setStatus(rec.data.status); setSavedAt(rec.data.updatedAt); }
      else { setStatus("Active"); setSavedAt(null); }
      setLoaded(id);
    } catch {
      notify.error("Could not load the issuance record.");
    } finally {
      setBusy(false);
    }
  }, []);

  const save = async () => {
    if (!loaded) return;
    setBusy(true);
    try {
      const res = await assetIssuanceApi.save(loaded, {
        employeeName: header.employeeName || loaded,
        status,
        issuanceForm: {
          employee: { empNo: loaded, ...header },
          laptop, mobile, acknowledgement: ack, assetReturn: ret,
        },
      });
      if (res.success) {
        setSavedAt(res.data.updatedAt);
        notify.success("IT asset issuance saved.");
      } else {
        notify.error(res.message || "Save was rejected.");
      }
    } catch {
      notify.error("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  };

  const hdr = (label: string, key: keyof typeof header) => (
    <div className="space-y-1">
      <Label className="text-caption">{label}</Label>
      <Input value={header[key]} onChange={(e) => setHeader((h) => ({ ...h, [key]: e.target.value }))} className="h-8 text-caption" placeholder={label} />
    </div>
  );

  const specField = (
    obj: Obj, setObj: (v: Obj) => void, key: string, label: string, type: "text" | "yesno" | "date" | "condition" = "text",
  ) => (
    <div className="space-y-1">
      <Label className="text-caption">{label}</Label>
      {type === "date" ? (
        <DatePicker value={s(obj[key]) || null} onChange={(v) => setObj({ ...obj, [key]: v ?? "" })} size="sm" className="w-full" />
      ) : type === "yesno" ? (
        <div className="flex gap-4 text-caption pt-1">
          {["Yes", "No"].map((o) => (
            <label key={o} className="flex items-center gap-1.5">
              <input type="radio" name={`${label}`} checked={obj[key] === o} onChange={() => setObj({ ...obj, [key]: o })} />
              {o}
            </label>
          ))}
        </div>
      ) : type === "condition" ? (
        <div className="flex gap-4 text-caption pt-1">
          {CONDITIONS.map((o) => (
            <label key={o} className="flex items-center gap-1.5">
              <input type="radio" name={`${label}`} checked={obj[key] === o} onChange={() => setObj({ ...obj, [key]: o })} />
              {o}
            </label>
          ))}
        </div>
      ) : (
        <Input value={s(obj[key])} onChange={(e) => setObj({ ...obj, [key]: e.target.value })} className="h-8 text-caption" placeholder={label} />
      )}
    </div>
  );

  return (
    <PageContainer title="IT Asset Issuance">
      <div className="space-y-5">
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => { e.preventDefault(); if (empNo.trim()) load(empNo.trim()); }}
        >
          <div className="space-y-1">
            <Label className="text-caption">Employee number</Label>
            <Input value={empNo} onChange={(e) => setEmpNo(e.target.value)} placeholder="e.g. EMP_MECH_01" className="w-56" />
          </div>
          <Button type="submit" variant="secondary" size="sm" disabled={busy}>
            <Search className="w-3.5 h-3.5" /> Load
          </Button>
          {loaded && <Badge variant="secondary">{status}</Badge>}
        </form>

        {notFound && (
          <div className="rounded-field border border-crit/30 bg-crit-soft px-3 py-2 text-caption text-crit">
            No employee found for that number.
          </div>
        )}

        {loaded && !notFound && (
          <>
            <section className="bg-card border border-border rounded-card p-4 space-y-3">
              <h3 className="text-label text-foreground">Employee details</h3>
              <div className="grid gap-3 sm:grid-cols-3">
                {hdr("Employee name", "employeeName")}
                <div className="space-y-1">
                  <Label className="text-caption">Employee ID</Label>
                  <Input value={loaded} readOnly className="h-8 text-caption bg-muted" />
                </div>
                {hdr("Department", "department")}
                {hdr("Designation", "designation")}
                <div className="space-y-1">
                  <Label className="text-caption">Date of joining</Label>
                  <DatePicker value={header.dateOfJoining || null} onChange={(v) => setHeader((h) => ({ ...h, dateOfJoining: v ?? "" }))} size="sm" className="w-full" />
                </div>
                {hdr("Reporting manager", "reportingManager")}
                {hdr("Office location", "officeLocation")}
                {hdr("Contact number", "contactNumber")}
              </div>
            </section>

            <section className="bg-card border border-border rounded-card p-4 space-y-3">
              <h3 className="text-label text-foreground">Laptop details</h3>
              <div className="grid gap-3 sm:grid-cols-3">
                {specField(laptop, setLaptop, "makeModel", "Make and model")}
                {specField(laptop, setLaptop, "serialTag", "Serial / asset tag no.")}
                {specField(laptop, setLaptop, "spec", "Processor / RAM / storage")}
                {specField(laptop, setLaptop, "os", "Operating system")}
                {specField(laptop, setLaptop, "charger", "Charger provided", "yesno")}
                {specField(laptop, setLaptop, "bag", "Laptop bag provided", "yesno")}
                {specField(laptop, setLaptop, "dateOfIssue", "Date of issue", "date")}
                {specField(laptop, setLaptop, "condition", "Condition at issue", "condition")}
              </div>
            </section>

            <section className="bg-card border border-border rounded-card p-4 space-y-3">
              <h3 className="text-label text-foreground">Mobile phone details</h3>
              <div className="grid gap-3 sm:grid-cols-3">
                {specField(mobile, setMobile, "makeModel", "Make and model")}
                {specField(mobile, setMobile, "imei1", "IMEI no. 1")}
                {specField(mobile, setMobile, "imei2", "IMEI no. 2 (if dual SIM)")}
                {specField(mobile, setMobile, "sim", "SIM card provided", "yesno")}
                {specField(mobile, setMobile, "charger", "Charger provided", "yesno")}
                {specField(mobile, setMobile, "dateOfIssue", "Date of issue", "date")}
                {specField(mobile, setMobile, "condition", "Condition at issue", "condition")}
              </div>
            </section>

            <section className="bg-card border border-border rounded-card p-4 space-y-3">
              <h3 className="text-label text-foreground">Terms and conditions of use</h3>
              <ol className="list-decimal pl-5 space-y-1.5 text-caption text-muted-foreground">
                {TERMS.map((t, i) => <li key={i}>{t}</li>)}
              </ol>
              <label className="flex items-center gap-2 text-caption text-foreground pt-1">
                <input type="checkbox" checked={!!ack.accepted} onChange={(e) => setAck({ ...ack, accepted: e.target.checked })} />
                The employee has read, understood and agreed to the terms and conditions above.
              </label>
            </section>

            <section className="bg-card border border-border rounded-card p-4 space-y-3">
              <h3 className="text-label text-foreground">Employee acknowledgement</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                {specField(ack, setAck, "employeeName", "Employee name")}
                {specField(ack, setAck, "employeeDate", "Date", "date")}
                {specField(ack, setAck, "signatoryName", "Authorised signatory (HR)")}
                {specField(ack, setAck, "signatoryDate", "Date", "date")}
              </div>
            </section>

            <section className="bg-card border border-border rounded-card p-4 space-y-3">
              <h3 className="text-label text-foreground">For HR use only - asset return</h3>
              <p className="text-caption text-muted-foreground">Filled at the time of separation or asset return.</p>
              <div className="grid gap-3 sm:grid-cols-2">
                {specField(ret, setRet, "dateOfReturn", "Date of return", "date")}
                {specField(ret, setRet, "conditionAtReturn", "Condition at return")}
                {specField(ret, setRet, "damageObserved", "Damage observed (if any)")}
                {specField(ret, setRet, "amountRecoverable", "Amount recoverable (if any)")}
                {specField(ret, setRet, "verifiedBy", "Verified by (HR)")}
              </div>
            </section>

            <div className="flex flex-wrap items-center gap-2">
              <Button onClick={save} disabled={busy}>{busy ? "Saving." : "Save issuance"}</Button>
              <DownloadPdfButton
                filename={`it-asset-issuance-${loaded}`}
                label="Issuance PDF"
                html={() => buildAssetIssuanceDoc({
                  employeeId: loaded,
                  employeeName: header.employeeName,
                  issuanceForm: { employee: { empNo: loaded, ...header }, laptop, mobile, acknowledgement: ack, assetReturn: ret },
                })}
              />
              {savedAt && (
                <span className="text-caption text-good inline-flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" /> Last saved {new Date(savedAt).toLocaleString()}
                </span>
              )}
            </div>
          </>
        )}
      </div>
    </PageContainer>
  );
}
