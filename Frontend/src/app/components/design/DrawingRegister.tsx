import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { ArrowLeft, Plus, Check, RefreshCw } from "lucide-react";
import PageContainer from "../shell/PageContainer";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Badge } from "../ui/badge";
import { Textarea } from "../ui/textarea";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "../ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import { DatePicker } from "../ui/date-picker";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/table";
import { formatRegisterDate } from "../../utils/dateFormat";
import { getCurrentUser } from "../../utils/auth";
import {
  DESIGN_DEPARTMENT_BY_DEPARTMENT_ID,
  MECHANICAL_SUB_DISCIPLINES,
  REVISION_FAMILIES_BY_LAYOUT,
  REVISION_FAMILY_META,
  type RevisionFamily,
} from "../../constants/designDepartment";
import {
  ORG_CODES,
  AREA_CODES,
  DISCIPLINE_CODES,
  DOC_TYPE_CODES,
  REVISION_CODES,
  DEPARTMENT_TO_DISCIPLINE,
  deriveOrgCode,
  composeDocNumber,
} from "../../constants/documentNumberStandard";

interface Revision {
  id: string;
  family: RevisionFamily;
  code: string;
  plannedDate: string | null;
  issuedDate: string | null;
  isActual: boolean;
}
interface Drawing {
  id: string;
  srNo: number;
  drawingNo: string;
  description: string;
  department: string;
  sectionGroup: string | null;
  subDiscipline: string | null;
  registerLayout: "ARCH" | "GFC";
  status: string;
  remarks: string | null;
  totalDeliverables: number | null;
  revisions: Revision[];
}

const STATUS_VARIANT: Record<string, "success" | "warning" | "secondary" | "default"> = {
  Approved: "success",
  Issued: "success",
  "In Progress": "default",
  Pending: "warning",
};
const nextRevCode = (family: RevisionFamily, existing: string[]) => {
  const prefix = REVISION_FAMILY_META[family].prefix;
  const nums = existing
    .filter((c) => c.startsWith(prefix))
    .map((c) => parseInt(c.slice(prefix.length), 10))
    .filter((n) => !isNaN(n));
  if (family === "GFC") return `${prefix}${nums.length ? Math.max(...nums) + 1 : 0}`;
  return `${prefix}${nums.length ? Math.max(...nums) + 1 : 1}`;
};

export default function DrawingRegister() {
  const navigate = useNavigate();
  const { projectId = "" } = useParams();
  const user = getCurrentUser();
  const dept = useMemo(
    () => DESIGN_DEPARTMENT_BY_DEPARTMENT_ID[user?.department_id ?? ""] ?? null,
    [user?.department_id],
  );
  const isMechanical = dept?.key === "Mechanical";

  const [drawings, setDrawings] = useState<Drawing[]>([]);
  const [projectName, setProjectName] = useState(projectId);
  const [loading, setLoading] = useState(true);
  const [addOpen, setAddOpen] = useState(false);

  const load = useCallback(async () => {
    if (!dept) { setLoading(false); return; }
    setLoading(true);
    try {
      const res = await fetch(
        `/api/pmg/design/my-register?projectId=${encodeURIComponent(projectId)}&department=${encodeURIComponent(dept.key)}`,
        { credentials: "same-origin" },
      );
      const data = await res.json();
      if (data.success && Array.isArray(data.drawings)) {
        setDrawings(data.drawings);
        if (data.drawings[0]?.projectName) setProjectName(data.drawings[0].projectName);
      }
    } catch (err) {
      console.warn("Error loading register:", err);
    } finally {
      setLoading(false);
    }
  }, [dept, projectId]);

  useEffect(() => { load(); }, [load]);

  const layout: "ARCH" | "GFC" = dept?.layout ?? "GFC";
  const families = REVISION_FAMILIES_BY_LAYOUT[layout];

  // dynamic revision sub-columns: the union of codes per family across all rows
  const columnsByFamily = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const fam of families) {
      const codes = new Set<string>();
      drawings.forEach((d) => d.revisions.filter((r) => r.family === fam).forEach((r) => codes.add(r.code)));
      // always show at least the first column so the header isn't empty
      if (codes.size === 0) codes.add(REVISION_FAMILY_META[fam].prefix + (fam === "GFC" ? "0" : "1"));
      map[fam] = [...codes].sort((a, b) =>
        a.localeCompare(b, undefined, { numeric: true }));
    }
    return map;
  }, [drawings, families]);

  // group rows: Mechanical -> subDiscipline then sectionGroup; else -> sectionGroup
  const groups = useMemo(() => {
    const bands = isMechanical
      ? MECHANICAL_SUB_DISCIPLINES.map((s) => s.key)
      : [null];
    const out: { band: string | null; sections: { section: string; rows: Drawing[] }[] }[] = [];
    for (const band of bands) {
      const inBand = drawings.filter((d) =>
        isMechanical ? (d.subDiscipline ?? "General") === band : true);
      if (isMechanical && inBand.length === 0) continue;
      const bySection = new Map<string, Drawing[]>();
      for (const d of inBand) {
        const key = d.sectionGroup?.trim() || "GENERAL DRAWINGS";
        if (!bySection.has(key)) bySection.set(key, []);
        bySection.get(key)!.push(d);
      }
      out.push({
        band,
        sections: [...bySection.entries()]
          .sort((a, b) => a[0].localeCompare(b[0]))
          .map(([section, rows]) => ({ section, rows: rows.sort((a, b) => a.srNo - b.srNo) })),
      });
    }
    return out;
  }, [drawings, isMechanical]);

  const totalCols = 3 + families.reduce((n, f) => n + columnsByFamily[f].length, 0) + (layout === "ARCH" ? 3 : 2);

  const patchRevision = async (drawingId: string, revId: string, body: Record<string, unknown>) => {
    await fetch(`/api/pmg/deliverables/${drawingId}/revisions/${revId}`, {
      method: "PATCH", credentials: "same-origin",
      headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    load();
  };
  const addRevision = async (d: Drawing, family: RevisionFamily) => {
    const code = nextRevCode(family, d.revisions.filter((r) => r.family === family).map((r) => r.code));
    await fetch(`/api/pmg/deliverables/${d.id}/revisions`, {
      method: "POST", credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ family, code, createdBy: user?.name ?? null }),
    });
    load();
  };
  const markComplete = async (d: Drawing) => {
    await fetch(`/api/pmg/deliverables/${d.id}`, {
      method: "PATCH", credentials: "same-origin",
      headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: "Approved" }),
    });
    load();
  };

  if (!dept) {
    return (
      <PageContainer title="Drawing Register">
        <p className="text-body text-muted-foreground">This account is not assigned to a design sub-department.</p>
      </PageContainer>
    );
  }

  return (
    <PageContainer title={`${dept.label} — Drawing Register`}>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" onClick={() => navigate("/design/projects")}>
              <ArrowLeft className="w-3.5 h-3.5" /> Projects
            </Button>
            <div>
              <div className="text-section text-foreground leading-tight">{projectName}</div>
              <div className="text-caption font-mono text-muted-foreground">{projectId} · {dept.label} · {layout === "ARCH" ? "Architectural layout" : "GFC-only layout"}</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={load}><RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /></Button>
            <Button size="sm" onClick={() => setAddOpen(true)}><Plus className="w-3.5 h-3.5" /> Add sheet</Button>
          </div>
        </div>

        <div className="bg-card border border-border rounded-card overflow-hidden">
          <div className="overflow-x-auto min-w-0">
            <Table className="text-caption">
              <TableHeader>
                <TableRow className="bg-muted/60">
                  <TableHead className="text-overline">Sr</TableHead>
                  <TableHead className="text-overline">Drawing No</TableHead>
                  <TableHead className="text-overline">Description</TableHead>
                  {families.map((fam) =>
                    columnsByFamily[fam].map((code) => (
                      <TableHead key={fam + code} className="text-overline text-center">
                        <span className="block text-overline text-muted-foreground/60 font-normal">{REVISION_FAMILY_META[fam].label}</span>
                        {code}
                      </TableHead>
                    )),
                  )}
                  <TableHead className="text-overline">Status</TableHead>
                  {layout === "ARCH" && <TableHead className="text-overline text-center">Total</TableHead>}
                  <TableHead className="text-overline">Remarks</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow><TableCell colSpan={totalCols} className="py-10 text-center text-muted-foreground">Loading register…</TableCell></TableRow>
                ) : drawings.length === 0 ? (
                  <TableRow><TableCell colSpan={totalCols} className="py-10 text-center text-muted-foreground">No drawings yet. Use “Add sheet”.</TableCell></TableRow>
                ) : (
                  groups.map((g) => (
                    <Fragment key={`band-${g.band ?? "all"}`}>
                      {g.band && (
                        <TableRow className="bg-primary/5 hover:bg-primary/5">
                          <TableCell colSpan={totalCols} className="text-overline text-primary py-2">
                            {MECHANICAL_SUB_DISCIPLINES.find((s) => s.key === g.band)?.label ?? g.band}
                          </TableCell>
                        </TableRow>
                      )}
                      {g.sections.map((sec) => (
                        <Fragment key={`sec-${g.band ?? "all"}-${sec.section}`}>
                          <TableRow className="bg-muted/40 hover:bg-muted/40">
                            <TableCell colSpan={totalCols} className="text-label font-semibold py-1.5">{sec.section}</TableCell>
                          </TableRow>
                          {sec.rows.map((d) => (
                            <TableRow key={d.id}>
                              <TableCell className="text-muted-foreground tabular">{d.srNo}</TableCell>
                              <TableCell className="font-mono font-semibold text-primary whitespace-nowrap">{d.drawingNo}</TableCell>
                              <TableCell className="min-w-[220px]">{d.description}</TableCell>
                              {families.map((fam) =>
                                columnsByFamily[fam].map((code) => {
                                  const rev = d.revisions.find((r) => r.family === fam && r.code === code);
                                  return (
                                    <TableCell key={fam + code} className="text-center whitespace-nowrap">
                                      {rev ? (
                                        <RevisionCell rev={rev} onPatch={(b) => patchRevision(d.id, rev.id, b)} />
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() => addRevision(d, fam)}
                                          className="text-muted-foreground/40 hover:text-primary transition-fast"
                                          title={`Add ${code}`}
                                        >
                                          –
                                        </button>
                                      )}
                                    </TableCell>
                                  );
                                }),
                              )}
                              <TableCell className="whitespace-nowrap">
                                <div className="flex items-center gap-1.5">
                                  <Badge variant={STATUS_VARIANT[d.status] ?? "secondary"}>{d.status}</Badge>
                                  {d.status !== "Approved" && (
                                    <button type="button" onClick={() => markComplete(d)} title="Mark complete"
                                      className="text-good hover:bg-good-soft rounded-field p-0.5 transition-fast">
                                      <Check className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </TableCell>
                              {layout === "ARCH" && (
                                <TableCell className="text-center tabular text-muted-foreground">
                                  {d.revisions.filter((r) => r.issuedDate).length}/{d.totalDeliverables ?? d.revisions.length}
                                </TableCell>
                              )}
                              <TableCell className="min-w-[160px]">
                                <RemarksCell drawingId={d.id} value={d.remarks} onSaved={load} />
                              </TableCell>
                            </TableRow>
                          ))}
                        </Fragment>
                      ))}
                    </Fragment>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      </div>

      {addOpen && (
        <AddSheetModal
          open={addOpen}
          onClose={() => setAddOpen(false)}
          projectId={projectId}
          projectName={projectName}
          dept={dept.key}
          disciplineCode={DEPARTMENT_TO_DISCIPLINE[dept.key] ?? "AR"}
          isMechanical={isMechanical}
          nextSeq={drawings.length + 1}
          onCreated={load}
          createdBy={user?.name ?? null}
        />
      )}
    </PageContainer>
  );
}

function RevisionCell({ rev, onPatch }: { rev: Revision; onPatch: (b: Record<string, unknown>) => void }) {
  const [open, setOpen] = useState(false);
  const issued = !!rev.issuedDate;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={`font-mono text-caption px-1.5 py-0.5 rounded-field transition-fast ${
            issued
              ? "text-good bg-good-soft"
              : rev.plannedDate
                ? "text-warn bg-warn-soft"
                : "text-muted-foreground/50 border border-dashed border-border"
          }`}
        >
          {issued ? formatRegisterDate(rev.issuedDate) : rev.plannedDate ? formatRegisterDate(rev.plannedDate) : rev.code}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-64 space-y-3" align="center">
        <div className="text-overline">{rev.code} — {issued ? "issued" : "planned"}</div>
        <div className="space-y-1.5">
          <Label className="text-caption">Planned / target date</Label>
          <DatePicker value={rev.plannedDate} onChange={(iso) => onPatch({ plannedDate: iso ?? null })} size="sm" className="w-full" />
        </div>
        <div className="space-y-1.5">
          <Label className="text-caption">Issued date</Label>
          <DatePicker value={rev.issuedDate} onChange={(iso) => onPatch({ issuedDate: iso ?? null, isActual: !!iso })} size="sm" className="w-full" />
        </div>
      </PopoverContent>
    </Popover>
  );
}

function RemarksCell({ drawingId, value, onSaved }: { drawingId: string; value: string | null; onSaved: () => void }) {
  const [text, setText] = useState(value ?? "");
  useEffect(() => setText(value ?? ""), [value]);
  const save = async () => {
    if (text === (value ?? "")) return;
    await fetch(`/api/pmg/deliverables/${drawingId}`, {
      method: "PATCH", credentials: "same-origin",
      headers: { "Content-Type": "application/json" }, body: JSON.stringify({ remarks: text }),
    });
    onSaved();
  };
  return (
    <Input
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={save}
      placeholder="—"
      className="h-7 text-caption border-transparent hover:border-border focus-visible:border-input px-1.5"
    />
  );
}

function AddSheetModal({
  open, onClose, projectId, projectName, dept, disciplineCode, isMechanical, nextSeq, onCreated, createdBy,
}: {
  open: boolean; onClose: () => void; projectId: string; projectName: string; dept: string;
  disciplineCode: string; isMechanical: boolean; nextSeq: number; onCreated: () => void; createdBy: string | null;
}) {
  const [orgCode, setOrgCode] = useState(deriveOrgCode(projectName));
  const [areaCode, setAreaCode] = useState("00");
  const [docTypeCode, setDocTypeCode] = useState("DWG");
  const [revisionCode, setRevisionCode] = useState("R0");
  const [description, setDescription] = useState("");
  const [sectionGroup, setSectionGroup] = useState("");
  const [subDiscipline, setSubDiscipline] = useState(isMechanical ? "General" : "");
  const [saving, setSaving] = useState(false);

  const docNo = composeDocNumber(projectId, orgCode, areaCode, disciplineCode, nextSeq, docTypeCode, revisionCode);
  const categories = [...new Set(DOC_TYPE_CODES.map((d) => d.category))];

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim()) return;
    setSaving(true);
    try {
      await fetch("/api/pmg/deliverables", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          drawingNo: docNo,
          description: description.trim(),
          department: dept,
          projectId,
          projectName,
          sectionGroup: sectionGroup.trim() || null,
          subDiscipline: isMechanical ? subDiscipline : null,
          status: "Pending",
          createdBy,
        }),
      });
      onClose();
      onCreated();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-section">Add drawing to the register</DialogTitle>
        </DialogHeader>
        <div className="bg-muted/50 border border-border rounded-card px-4 py-2.5">
          <div className="text-overline text-primary">COMPANY document number (auto)</div>
          <div className="font-mono text-body font-bold text-primary tracking-wide">{docNo}</div>
        </div>
        <form onSubmit={submit} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1"><Label className="text-overline">Organization</Label>
              <Select value={orgCode} onValueChange={setOrgCode}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{ORG_CODES.map((o) => <SelectItem key={o.code} value={o.code}>{o.code} — {o.description}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1"><Label className="text-overline">Area / Zone</Label>
              <Select value={areaCode} onValueChange={setAreaCode}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{AREA_CODES.map((a) => <SelectItem key={a.code} value={a.code}>{a.code} — {a.description}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1"><Label className="text-overline">Discipline</Label>
              <Select value={disciplineCode} disabled>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{DISCIPLINE_CODES.map((d) => <SelectItem key={d.code} value={d.code}>{d.code} — {d.description}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1"><Label className="text-overline">Revision</Label>
              <Select value={revisionCode} onValueChange={setRevisionCode}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{REVISION_CODES.map((r) => <SelectItem key={r.code} value={r.code}>{r.code} — {r.description}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1 col-span-2"><Label className="text-overline">Document type</Label>
              <Select value={docTypeCode} onValueChange={setDocTypeCode}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {categories.map((cat) => (
                    <SelectGroup key={cat}>
                      <SelectLabel>{cat}</SelectLabel>
                      {DOC_TYPE_CODES.filter((d) => d.category === cat).map((d) => (
                        <SelectItem key={d.code} value={d.code}>{d.code} — {d.description}</SelectItem>
                      ))}
                    </SelectGroup>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {isMechanical && (
            <div className="space-y-1"><Label className="text-overline">Sub-discipline band</Label>
              <Select value={subDiscipline} onValueChange={setSubDiscipline}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{MECHANICAL_SUB_DISCIPLINES.map((s) => <SelectItem key={s.key} value={s.key}>{s.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          )}
          <div className="space-y-1"><Label className="text-overline">Section header (building / zone / package)</Label>
            <Input value={sectionGroup} onChange={(e) => setSectionGroup(e.target.value)} placeholder="e.g. CHCE BUILDING" />
          </div>
          <div className="space-y-1"><Label className="text-overline">Description *</Label>
            <Textarea required value={description} onChange={(e) => setDescription(e.target.value)} placeholder="e.g. MASTER PLAN / PARKING LAYOUT" className="h-16 resize-none" />
          </div>

          <DialogFooter className="gap-2 sm:gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={saving}>{saving ? "Adding…" : "Add drawing"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
