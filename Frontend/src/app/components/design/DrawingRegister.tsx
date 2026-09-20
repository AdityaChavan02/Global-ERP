import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router";
import {
  useReactTable,
  getCoreRowModel,
  type ColumnDef,
  type VisibilityState,
} from "@tanstack/react-table";
import { ArrowLeft, Plus, RefreshCw, Trash2, X, AlertTriangle, Columns3 } from "lucide-react";
import PageContainer from "../shell/PageContainer";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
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

const STATUS_OPTIONS = ["Pending", "In Progress", "Issued", "Approved"];
const UNGROUPED = "GENERAL DRAWINGS";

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
  const [error, setError] = useState<string | null>(null);
  const [extraCols, setExtraCols] = useState<Record<string, string[]>>({});
  const [newSections, setNewSections] = useState<Record<string, string[]>>({});
  const [pendingSection, setPendingSection] = useState("");

  const load = useCallback(async (silent = false) => {
    if (!dept) { setLoading(false); return; }
    if (!silent) setLoading(true);
    try {
      const res = await fetch(
        `/api/pmg/design/my-register?projectId=${encodeURIComponent(projectId)}&department=${encodeURIComponent(dept.key)}`,
        { credentials: "same-origin" },
      );
      const data = await res.json();
      if (data.success && Array.isArray(data.drawings)) {
        setDrawings(data.drawings);
        if (data.drawings[0]?.projectName) setProjectName(data.drawings[0].projectName);
      } else {
        setError(data.error || "Could not load the register.");
      }
    } catch {
      setError("Could not reach the server.");
    } finally {
      setLoading(false);
    }
  }, [dept, projectId]);

  useEffect(() => { load(); }, [load]);

  const layout: "ARCH" | "GFC" = dept?.layout ?? "GFC";
  const families = REVISION_FAMILIES_BY_LAYOUT[layout];

  /** Single write path: surfaces failures instead of failing silently. */
  const api = useCallback(async (url: string, method: string, body?: unknown): Promise<boolean> => {
    setError(null);
    try {
      const res = await fetch(url, {
        method,
        credentials: "same-origin",
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.success === false) {
        setError(data?.error || `That change was rejected (${res.status}). You may not have edit rights here.`);
        return false;
      }
      await load(true); // silent: keep the table on screen while it refetches
      return true;
    } catch {
      setError("Could not reach the server.");
      return false;
    }
  }, [load]);

  // dynamic revision sub-columns: union of codes per family across rows + locally added
  const columnsByFamily = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const fam of families) {
      const codes = new Set<string>(extraCols[fam] ?? []);
      drawings.forEach((d) => d.revisions.filter((r) => r.family === fam).forEach((r) => codes.add(r.code)));
      if (codes.size === 0) codes.add(REVISION_FAMILY_META[fam].prefix + (fam === "GFC" ? "0" : "1"));
      map[fam] = [...codes].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    }
    return map;
  }, [drawings, families, extraCols]);

  // TanStack column model. Rows and the two-level band/section grouping stay
  // hand-rendered (they do not map onto a flat row model), but the revision
  // families become column groups so a wide ARCH register can hide the ones
  // it is not working on. Visibility persists per department.
  const visKey = `design.register.cols.${dept?.key ?? "x"}`;
  const [colVis, setColVis] = useState<VisibilityState>(() => {
    try { return JSON.parse(localStorage.getItem(visKey) || "{}"); } catch { return {}; }
  });
  useEffect(() => {
    try { localStorage.setItem(visKey, JSON.stringify(colVis)); } catch { /* ignore */ }
  }, [colVis, visKey]);

  const tableColumns = useMemo<ColumnDef<Drawing>[]>(() => [
    { id: "sr", header: "Sr" },
    { id: "drawingNo", header: "Drawing No" },
    { id: "description", header: "Description" },
    ...families.map((fam): ColumnDef<Drawing> => ({
      id: fam,
      header: REVISION_FAMILY_META[fam].label,
      columns: columnsByFamily[fam].map((code) => ({ id: `${fam}:${code}`, header: code })),
    })),
    { id: "status", header: "Status" },
    ...(layout === "ARCH" ? [{ id: "total", header: "Total deliv." } as ColumnDef<Drawing>] : []),
    { id: "remarks", header: "Remarks" },
  ], [families, columnsByFamily, layout]);

  const table = useReactTable({
    data: drawings,
    columns: tableColumns,
    state: { columnVisibility: colVis },
    onColumnVisibilityChange: setColVis,
    getCoreRowModel: getCoreRowModel(),
  });

  const visFamilies = useMemo(
    () => families.filter((f) => colVis[f] !== false),
    [families, colVis],
  );
  const revFamilyColumns = table.getAllColumns().filter((c) => c.columns.length > 0);

  // group rows: Mechanical -> subDiscipline band then section; else -> section
  const groups = useMemo(() => {
    const bands = isMechanical ? MECHANICAL_SUB_DISCIPLINES.map((s) => s.key) : [null];
    const out: { band: string | null; sections: { section: string; rows: Drawing[] }[] }[] = [];
    for (const band of bands) {
      const inBand = drawings.filter((d) =>
        isMechanical ? (d.subDiscipline ?? "General") === band : true);
      const bySection = new Map<string, Drawing[]>();
      for (const d of inBand) {
        const key = d.sectionGroup?.trim() || UNGROUPED;
        if (!bySection.has(key)) bySection.set(key, []);
        bySection.get(key)!.push(d);
      }
      for (const s of newSections[band ?? "_"] ?? []) if (!bySection.has(s)) bySection.set(s, []);
      if (bySection.size === 0) continue;
      out.push({
        band,
        sections: [...bySection.entries()]
          .sort((a, b) => a[0].localeCompare(b[0]))
          .map(([section, rows]) => ({ section, rows: rows.sort((a, b) => a.srNo - b.srNo) })),
      });
    }
    return out;
  }, [drawings, isMechanical, newSections]);

  const revColCount = visFamilies.reduce((n, f) => n + columnsByFamily[f].length, 0);
  const totalCols = 3 + revColCount + visFamilies.length + (layout === "ARCH" ? 3 : 2) + 1; // +visFamilies "add column" cells, +1 row actions

  const disciplineCode = DEPARTMENT_TO_DISCIPLINE[dept?.key ?? ""] ?? "AR";

  const addDrawing = async (section: string, band: string | null) => {
    const seq = drawings.length + 1;
    const starter = composeDocNumber(projectId, deriveOrgCode(projectName), "00", disciplineCode, seq, "DWG", "R0");
    await api("/api/pmg/deliverables", "POST", {
      drawingNo: starter,
      description: "",
      department: dept!.key,
      projectId,
      projectName,
      sectionGroup: section === UNGROUPED ? null : section,
      subDiscipline: isMechanical ? band : null,
      status: "Pending",
      registerLayout: layout,
      createdBy: user?.name ?? null,
    });
  };

  const patchDrawing = (id: string, body: Record<string, unknown>) =>
    api(`/api/pmg/deliverables/${id}`, "PATCH", body);

  const deleteDrawing = (id: string) => api(`/api/pmg/deliverables/${id}`, "DELETE");

  const renameSection = async (from: string, to: string, band: string | null) => {
    const clean = to.trim();
    if (!clean || clean === from) return;
    const rows = drawings.filter(
      (d) => (d.sectionGroup?.trim() || UNGROUPED) === from &&
        (!isMechanical || (d.subDiscipline ?? "General") === band),
    );
    for (const r of rows) {
      await patchDrawing(r.id, { sectionGroup: clean === UNGROUPED ? null : clean });
    }
  };

  const addRevision = (d: Drawing, family: RevisionFamily, code?: string) =>
    api(`/api/pmg/deliverables/${d.id}/revisions`, "POST", {
      family,
      code: code ?? nextRevCode(family, d.revisions.filter((r) => r.family === family).map((r) => r.code)),
      createdBy: user?.name ?? null,
    });

  const patchRevision = (drawingId: string, revId: string, body: Record<string, unknown>) =>
    api(`/api/pmg/deliverables/${drawingId}/revisions/${revId}`, "PATCH", body);

  const deleteRevision = (drawingId: string, revId: string) =>
    api(`/api/pmg/deliverables/${drawingId}/revisions/${revId}`, "DELETE");

  const addColumn = (fam: RevisionFamily) => {
    const code = nextRevCode(fam, columnsByFamily[fam]);
    setExtraCols((p) => ({ ...p, [fam]: [...(p[fam] ?? []), code] }));
  };

  const rollup = useMemo(() => {
    const total = drawings.length;
    const expected = drawings.reduce(
      (n, d) => n + (d.totalDeliverables ?? d.revisions.length), 0);
    const submitted = drawings.reduce(
      (n, d) => n + d.revisions.filter((r) => r.issuedDate).length, 0);
    return { total, expected, submitted, pct: expected ? Math.round((submitted / expected) * 100) : 0 };
  }, [drawings]);

  if (!dept) {
    return (
      <PageContainer title="Drawing Register">
        <p className="text-body text-muted-foreground">This account is not assigned to a design sub-department.</p>
      </PageContainer>
    );
  }

  return (
    <PageContainer title={`${dept.label} - Drawing Register`}>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" onClick={() => navigate("/design/projects")}>
              <ArrowLeft className="w-3.5 h-3.5" /> Projects
            </Button>
            <div>
              <div className="text-section text-foreground leading-tight">{projectName}</div>
              <div className="text-caption font-mono text-muted-foreground">
                {projectId} · {dept.label} · {layout === "ARCH" ? "Tender + Schematic + GFC" : "GFC only"}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1">
            {revFamilyColumns.length > 1 && (
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="ghost" size="sm">
                    <Columns3 className="w-3.5 h-3.5" /> Columns
                  </Button>
                </PopoverTrigger>
                <PopoverContent align="end" className="w-56 p-1">
                  <div className="px-2 py-1.5 text-overline text-muted-foreground">Revision families</div>
                  {revFamilyColumns.map((col) => (
                    <label
                      key={col.id}
                      className="flex cursor-pointer items-center gap-2 rounded-field px-2 py-1.5 text-caption hover:bg-muted"
                    >
                      <input
                        type="checkbox"
                        checked={col.getIsVisible()}
                        onChange={col.getToggleVisibilityHandler()}
                      />
                      {REVISION_FAMILY_META[col.id as RevisionFamily].label}
                    </label>
                  ))}
                </PopoverContent>
              </Popover>
            )}
            <Button variant="ghost" size="sm" onClick={() => load()}>
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            </Button>
          </div>
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-field border border-crit/30 bg-crit-soft px-3 py-2 text-caption text-crit">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
            <span className="flex-1">{error}</span>
            <button type="button" onClick={() => setError(null)} className="shrink-0"><X className="w-3.5 h-3.5" /></button>
          </div>
        )}

        <div className="bg-card border border-border rounded-card overflow-hidden">
          <div className="overflow-x-auto min-w-0">
            <Table className="text-caption">
              <TableHeader>
                <TableRow className="bg-muted/60">
                  <TableHead className="text-overline w-10">Sr</TableHead>
                  <TableHead className="text-overline">Drawing No</TableHead>
                  <TableHead className="text-overline">Description</TableHead>
                  {visFamilies.map((fam) => (
                    <Fragment key={fam}>
                      {columnsByFamily[fam].map((code) => (
                        <TableHead key={fam + code} className="text-overline text-center whitespace-nowrap">
                          <span className="block text-overline text-muted-foreground/60 font-normal">
                            {REVISION_FAMILY_META[fam].label}
                          </span>
                          {code}
                        </TableHead>
                      ))}
                      <TableHead className="w-8 p-0 text-center">
                        <button
                          type="button"
                          onClick={() => addColumn(fam)}
                          title={`Add a ${REVISION_FAMILY_META[fam].label} column`}
                          className="text-muted-foreground/50 hover:text-primary transition-fast"
                        >
                          <Plus className="w-3.5 h-3.5 mx-auto" />
                        </button>
                      </TableHead>
                    </Fragment>
                  ))}
                  <TableHead className="text-overline">Status</TableHead>
                  {layout === "ARCH" && <TableHead className="text-overline text-center whitespace-nowrap">Total deliv.</TableHead>}
                  <TableHead className="text-overline">Remarks</TableHead>
                  <TableHead className="w-8" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow><TableCell colSpan={totalCols} className="py-10 text-center text-muted-foreground">Loading register...</TableCell></TableRow>
                ) : groups.length === 0 ? (
                  <TableRow><TableCell colSpan={totalCols} className="py-10 text-center text-muted-foreground">
                    No drawings yet. Add a section below, then add rows.
                  </TableCell></TableRow>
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
                            <TableCell colSpan={totalCols} className="py-1">
                              <SectionHeader
                                name={sec.section}
                                count={sec.rows.length}
                                onRename={(to) => renameSection(sec.section, to, g.band)}
                              />
                            </TableCell>
                          </TableRow>
                          {sec.rows.map((d) => (
                            <TableRow key={d.id} className="group/row align-top">
                              <TableCell className="text-muted-foreground tabular pt-2.5">{d.srNo}</TableCell>
                              <TableCell className="p-1 min-w-[170px]">
                                <TextCell value={d.drawingNo} mono placeholder="Drawing no." onSave={(v) => patchDrawing(d.id, { drawingNo: v })} />
                              </TableCell>
                              <TableCell className="p-1 min-w-[240px]">
                                <TextCell value={d.description} placeholder="Description" onSave={(v) => patchDrawing(d.id, { description: v })} />
                              </TableCell>
                              {visFamilies.map((fam) => (
                                <Fragment key={fam}>
                                  {columnsByFamily[fam].map((code) => {
                                    const rev = d.revisions.find((r) => r.family === fam && r.code === code);
                                    return (
                                      <TableCell key={fam + code} className="text-center whitespace-nowrap px-1">
                                        {rev ? (
                                          <RevisionCell
                                            rev={rev}
                                            onPatch={(b) => patchRevision(d.id, rev.id, b)}
                                            onDelete={() => deleteRevision(d.id, rev.id)}
                                          />
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={() => addRevision(d, fam, code)}
                                            className="text-muted-foreground/40 hover:text-primary transition-fast px-1"
                                            title={`Set ${code}`}
                                          >
                                            -
                                          </button>
                                        )}
                                      </TableCell>
                                    );
                                  })}
                                  <TableCell className="p-0" />
                                </Fragment>
                              ))}
                              <TableCell className="p-1 whitespace-nowrap">
                                <StatusCell value={d.status} onChange={(v) => patchDrawing(d.id, { status: v })} />
                              </TableCell>
                              {layout === "ARCH" && (
                                <TableCell className="p-1 text-center">
                                  <NumberCell
                                    value={d.totalDeliverables}
                                    hint={`${d.revisions.filter((r) => r.issuedDate).length} issued`}
                                    onSave={(v) => patchDrawing(d.id, { totalDeliverables: v })}
                                  />
                                </TableCell>
                              )}
                              <TableCell className="p-1 min-w-[150px]">
                                <TextCell value={d.remarks ?? ""} placeholder="-" onSave={(v) => patchDrawing(d.id, { remarks: v })} />
                              </TableCell>
                              <TableCell className="p-1 text-center">
                                <button
                                  type="button"
                                  onClick={() => deleteDrawing(d.id)}
                                  title="Delete row"
                                  className="text-muted-foreground/30 hover:text-crit transition-fast opacity-0 group-hover/row:opacity-100"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </TableCell>
                            </TableRow>
                          ))}
                          <TableRow className="hover:bg-transparent">
                            <TableCell />
                            <TableCell colSpan={totalCols - 1} className="py-1">
                              <button
                                type="button"
                                onClick={() => addDrawing(sec.section, g.band)}
                                className="inline-flex items-center gap-1.5 text-caption text-primary hover:underline"
                              >
                                <Plus className="w-3.5 h-3.5" /> Add drawing to {sec.section}
                              </button>
                            </TableCell>
                          </TableRow>
                        </Fragment>
                      ))}
                    </Fragment>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-2.5">
            <form
              className="flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const name = pendingSection.trim().toUpperCase();
                if (!name) return;
                const bandKey = isMechanical ? "General" : "_";
                setNewSections((p) => ({ ...p, [bandKey]: [...(p[bandKey] ?? []), name] }));
                setPendingSection("");
              }}
            >
              <Input
                value={pendingSection}
                onChange={(e) => setPendingSection(e.target.value)}
                placeholder="New section (e.g. CHCE BUILDING)"
                className="h-8 w-56 text-caption"
              />
              <Button type="submit" size="sm" variant="secondary"><Plus className="w-3.5 h-3.5" /> Section</Button>
            </form>
            <div className="text-caption text-muted-foreground tabular">
              {rollup.total} drawings · {rollup.submitted}/{rollup.expected} deliverables submitted · {rollup.pct}% complete
            </div>
          </div>
        </div>
      </div>
    </PageContainer>
  );
}

/* ── inline cells ─────────────────────────────────────────────────────────── */

function TextCell({
  value, onSave, placeholder, mono,
}: { value: string; onSave: (v: string) => void; placeholder?: string; mono?: boolean }) {
  const [text, setText] = useState(value);
  const [synced, setSynced] = useState(value);
  if (value !== synced) { setSynced(value); setText(value); }
  const commit = () => { if (text !== value) onSave(text.trim()); };
  return (
    <Input
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
      placeholder={placeholder}
      className={`h-7 px-1.5 text-caption border-transparent bg-transparent hover:border-border focus-visible:border-input ${mono ? "font-mono text-primary font-medium" : ""}`}
    />
  );
}

function NumberCell({
  value, onSave, hint,
}: { value: number | null; onSave: (v: number | null) => void; hint?: string }) {
  const [text, setText] = useState(value == null ? "" : String(value));
  const [synced, setSynced] = useState(value);
  if (value !== synced) { setSynced(value); setText(value == null ? "" : String(value)); }
  const commit = () => {
    const next = text.trim() === "" ? null : Number(text);
    if (next !== value && (next === null || Number.isFinite(next))) onSave(next);
  };
  return (
    <div className="flex flex-col items-center">
      <Input
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
        inputMode="numeric"
        className="h-7 w-14 px-1 text-center text-caption tabular border-transparent bg-transparent hover:border-border focus-visible:border-input"
      />
      {hint && <span className="text-overline text-muted-foreground/70">{hint}</span>}
    </div>
  );
}

function StatusCell({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <Select value={STATUS_OPTIONS.includes(value) ? value : "Pending"} onValueChange={onChange}>
      <SelectTrigger className="h-7 w-[118px] text-caption border-transparent bg-transparent hover:border-border">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {STATUS_OPTIONS.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

function SectionHeader({
  name, count, onRename,
}: { name: string; count: number; onRename: (to: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(name);
  const [synced, setSynced] = useState(name);
  if (name !== synced) { setSynced(name); setText(name); }
  if (editing) {
    return (
      <Input
        autoFocus
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => { setEditing(false); onRename(text.toUpperCase()); }}
        onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
        className="h-7 w-64 text-label font-semibold px-1.5"
      />
    );
  }
  return (
    <button
      type="button"
      onClick={() => setEditing(true)}
      className="text-label font-semibold text-foreground hover:text-primary transition-fast"
      title="Rename section"
    >
      {name} <span className="text-caption font-normal text-muted-foreground">({count})</span>
    </button>
  );
}

function RevisionCell({
  rev, onPatch, onDelete,
}: { rev: Revision; onPatch: (b: Record<string, unknown>) => void; onDelete: () => void }) {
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
                : "text-muted-foreground/60 border border-dashed border-border"
          }`}
        >
          {issued ? formatRegisterDate(rev.issuedDate) : rev.plannedDate ? formatRegisterDate(rev.plannedDate) : rev.code}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-64 space-y-3" align="center">
        <div className="flex items-center justify-between">
          <span className="text-overline">{rev.code} - {issued ? "issued" : "planned"}</span>
          <button type="button" onClick={() => { onDelete(); setOpen(false); }} title="Remove this revision"
            className="text-muted-foreground/60 hover:text-crit transition-fast">
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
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
