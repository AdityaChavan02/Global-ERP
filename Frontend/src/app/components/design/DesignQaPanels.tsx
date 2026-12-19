import { useCallback, useEffect, useState } from "react";
import { ClipboardList, Plus, RefreshCw, Trash2, Wrench, X } from "lucide-react";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Badge } from "../ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/table";
import { DatePicker } from "../ui/date-picker";
import { formatRegisterDate } from "../../utils/dateFormat";

type ProjectRef = { projectId: string; projectName: string };

const INSPECTION_RESULTS = ["Pass", "Fail", "Conditional"] as const;
const MATERIAL_STATUSES = ["Delivered", "In Transit", "Ordered", "Pending"] as const;

type BadgeVariant = "success" | "warning" | "critical" | "secondary" | "default";
const RESULT_VARIANT: Record<string, BadgeVariant> = { Pass: "success", Fail: "critical", Conditional: "warning" };
const STATUS_VARIANT: Record<string, BadgeVariant> = {
  Delivered: "success",
  "In Transit": "default",
  Ordered: "secondary",
  Pending: "warning",
};

interface Inspection {
  id: string;
  projectId: string;
  department: string;
  subDiscipline: string | null;
  inspectionType: string;
  result: string;
  inspector: string;
  inspectedOn: string;
  notes: string | null;
}

interface Material {
  id: string;
  projectId: string;
  department: string;
  materialName: string;
  grade: string | null;
  quantity: string | null;
  unit: string | null;
  supplier: string | null;
  deliveryDate: string | null;
  status: string;
}

/** Shared write path: refetches on success, surfaces the failure otherwise. */
function useWriter(reload: () => Promise<void>, setError: (m: string | null) => void) {
  return useCallback(
    async (url: string, method: string, body?: unknown): Promise<boolean> => {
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
        await reload();
        return true;
      } catch {
        setError("Could not reach the server.");
        return false;
      }
    },
    [reload, setError],
  );
}

function ProjectName({ projectId, projects }: { projectId: string; projects: ProjectRef[] }) {
  const name = projects.find((p) => p.projectId === projectId)?.projectName;
  return <span>{name || projectId}</span>;
}

function PanelShell({
  icon,
  title,
  count,
  onRefresh,
  onAdd,
  addLabel,
  error,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  count: number;
  onRefresh: () => void;
  onAdd: () => void;
  addLabel: string;
  error: string | null;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-card border border-border rounded-card shadow-flat overflow-hidden">
      <div className="px-5 py-4 flex flex-wrap items-center gap-3 border-b border-border bg-muted/10">
        <h3 className="text-overline text-muted-foreground flex items-center gap-2">
          {icon} {title}
        </h3>
        <span className="text-caption text-muted-foreground/70">{count} records</span>
        <div className="ml-auto flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={onRefresh}>
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </Button>
          <Button size="sm" onClick={onAdd}>
            <Plus className="w-3.5 h-3.5" /> {addLabel}
          </Button>
        </div>
      </div>
      {error && (
        <div className="px-5 py-2 text-caption text-crit bg-crit-soft border-b border-crit/30">{error}</div>
      )}
      <div className="overflow-x-auto min-w-0">{children}</div>
    </div>
  );
}

// ─── Inspections ──────────────────────────────────────────────────────────
export function DesignInspectionsPanel({ department, projects }: { department: string; projects: ProjectRef[] }) {
  const [rows, setRows] = useState<Inspection[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/pmg/design/inspections?department=${encodeURIComponent(department)}`, {
        credentials: "same-origin",
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.inspections)) setRows(data.inspections);
      else setError(data.error || "We couldn't load inspections just now. Please try again in a moment.");
    } catch {
      setError("Could not reach the server.");
    } finally {
      setLoading(false);
    }
  }, [department]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const write = useWriter(load, setError);

  return (
    <PanelShell
      icon={<ClipboardList className="w-4 h-4 text-primary" />}
      title="QA / QC Inspection Log"
      count={rows.length}
      onRefresh={() => void load()}
      onAdd={() => setAdding(true)}
      addLabel="Log inspection"
      error={error}
    >
      <Table>
        <TableHeader>
          <TableRow>
            {["Project", "Type", "Result", "Inspector", "Inspected on", "Notes", ""].map((c) => (
              <TableHead key={c} className="whitespace-nowrap">
                {c}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading ? (
            <TableRow>
              <TableCell colSpan={7} className="py-12 text-center text-body text-muted-foreground/70">
                Loading…
              </TableCell>
            </TableRow>
          ) : rows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={7} className="py-12 text-center text-body text-muted-foreground/70">
                No inspections logged yet
              </TableCell>
            </TableRow>
          ) : (
            rows.map((r) => (
              <TableRow key={r.id}>
                <TableCell className="text-caption font-medium text-foreground">
                  <ProjectName projectId={r.projectId} projects={projects} />
                </TableCell>
                <TableCell className="text-caption text-foreground">{r.inspectionType}</TableCell>
                <TableCell>
                  <Select value={r.result} onValueChange={(v) => void write(`/api/pmg/design/inspections/${r.id}`, "PATCH", { result: v })}>
                    <SelectTrigger className="h-7 w-32 border-0 bg-transparent px-0 shadow-none">
                      <Badge variant={RESULT_VARIANT[r.result] ?? "secondary"}>{r.result}</Badge>
                    </SelectTrigger>
                    <SelectContent>
                      {INSPECTION_RESULTS.map((s) => (
                        <SelectItem key={s} value={s}>
                          {s}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </TableCell>
                <TableCell className="text-caption text-muted-foreground">{r.inspector}</TableCell>
                <TableCell className="text-caption text-muted-foreground whitespace-nowrap">
                  {formatRegisterDate(r.inspectedOn)}
                </TableCell>
                <TableCell className="text-caption text-muted-foreground max-w-[280px]">{r.notes}</TableCell>
                <TableCell>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-muted-foreground hover:text-crit"
                    onClick={() => void write(`/api/pmg/design/inspections/${r.id}`, "DELETE")}
                    aria-label="Remove inspection"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>

      {adding && (
        <AddInspectionDialog
          department={department}
          projects={projects}
          onClose={() => setAdding(false)}
          onSubmit={async (body) => {
            const ok = await write("/api/pmg/design/inspections", "POST", body);
            if (ok) setAdding(false);
          }}
        />
      )}
    </PanelShell>
  );
}

function AddInspectionDialog({
  department,
  projects,
  onClose,
  onSubmit,
}: {
  department: string;
  projects: ProjectRef[];
  onClose: () => void;
  onSubmit: (body: Record<string, unknown>) => void;
}) {
  const [projectId, setProjectId] = useState(projects[0]?.projectId ?? "");
  const [inspectionType, setInspectionType] = useState("");
  const [result, setResult] = useState<string>("Pass");
  const [inspector, setInspector] = useState("");
  const [inspectedOn, setInspectedOn] = useState<string | undefined>(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState("");

  const valid = projectId && inspectionType.trim() && inspector.trim() && inspectedOn;

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-section">Log an inspection</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label className="text-label">Project</Label>
            <Select value={projectId} onValueChange={setProjectId}>
              <SelectTrigger>
                <SelectValue placeholder="Select a project" />
              </SelectTrigger>
              <SelectContent>
                {projects.map((p) => (
                  <SelectItem key={p.projectId} value={p.projectId}>
                    {p.projectId} · {p.projectName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-label">Inspection type</Label>
            <Input value={inspectionType} onChange={(e) => setInspectionType(e.target.value)} placeholder="Concrete pour, weld quality, reinforcement check…" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-label">Result</Label>
              <Select value={result} onValueChange={setResult}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {INSPECTION_RESULTS.map((s) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-label">Inspected on</Label>
              <DatePicker value={inspectedOn} onChange={setInspectedOn} />
            </div>
          </div>
          <div>
            <Label className="text-label">Inspector</Label>
            <Input value={inspector} onChange={(e) => setInspector(e.target.value)} placeholder="QC team / agency / engineer" />
          </div>
          <div>
            <Label className="text-label">Notes</Label>
            <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            <X className="w-3.5 h-3.5" /> Cancel
          </Button>
          <Button
            disabled={!valid}
            onClick={() =>
              onSubmit({
                projectId,
                department,
                inspectionType: inspectionType.trim(),
                result,
                inspector: inspector.trim(),
                inspectedOn,
                notes: notes.trim() || undefined,
              })
            }
          >
            Log inspection
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Materials ────────────────────────────────────────────────────────────
export function DesignMaterialsPanel({ department, projects }: { department: string; projects: ProjectRef[] }) {
  const [rows, setRows] = useState<Material[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/pmg/design/materials?department=${encodeURIComponent(department)}`, {
        credentials: "same-origin",
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.materials)) setRows(data.materials);
      else setError(data.error || "We couldn't load materials just now. Please try again in a moment.");
    } catch {
      setError("Could not reach the server.");
    } finally {
      setLoading(false);
    }
  }, [department]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const write = useWriter(load, setError);

  return (
    <PanelShell
      icon={<Wrench className="w-4 h-4 text-primary" />}
      title="Materials Procurement Pipeline"
      count={rows.length}
      onRefresh={() => void load()}
      onAdd={() => setAdding(true)}
      addLabel="Add material"
      error={error}
    >
      <Table>
        <TableHeader>
          <TableRow>
            {["Project", "Material", "Grade", "Quantity", "Supplier", "Delivery", "Status", ""].map((c) => (
              <TableHead key={c} className="whitespace-nowrap">
                {c}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading ? (
            <TableRow>
              <TableCell colSpan={8} className="py-12 text-center text-body text-muted-foreground/70">
                Loading…
              </TableCell>
            </TableRow>
          ) : rows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={8} className="py-12 text-center text-body text-muted-foreground/70">
                No materials in the pipeline yet
              </TableCell>
            </TableRow>
          ) : (
            rows.map((r) => (
              <TableRow key={r.id}>
                <TableCell className="text-caption font-medium text-foreground">
                  <ProjectName projectId={r.projectId} projects={projects} />
                </TableCell>
                <TableCell className="text-caption text-foreground">{r.materialName}</TableCell>
                <TableCell className="text-caption text-muted-foreground">{r.grade}</TableCell>
                <TableCell className="text-caption text-muted-foreground whitespace-nowrap">
                  {[r.quantity, r.unit].filter(Boolean).join(" ")}
                </TableCell>
                <TableCell className="text-caption text-muted-foreground">{r.supplier}</TableCell>
                <TableCell className="text-caption text-muted-foreground whitespace-nowrap">
                  {r.deliveryDate ? formatRegisterDate(r.deliveryDate) : "-"}
                </TableCell>
                <TableCell>
                  <Select value={r.status} onValueChange={(v) => void write(`/api/pmg/design/materials/${r.id}`, "PATCH", { status: v })}>
                    <SelectTrigger className="h-7 w-32 border-0 bg-transparent px-0 shadow-none">
                      <Badge variant={STATUS_VARIANT[r.status] ?? "secondary"}>{r.status}</Badge>
                    </SelectTrigger>
                    <SelectContent>
                      {MATERIAL_STATUSES.map((s) => (
                        <SelectItem key={s} value={s}>
                          {s}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </TableCell>
                <TableCell>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-muted-foreground hover:text-crit"
                    onClick={() => void write(`/api/pmg/design/materials/${r.id}`, "DELETE")}
                    aria-label="Remove material"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>

      {adding && (
        <AddMaterialDialog
          department={department}
          projects={projects}
          onClose={() => setAdding(false)}
          onSubmit={async (body) => {
            const ok = await write("/api/pmg/design/materials", "POST", body);
            if (ok) setAdding(false);
          }}
        />
      )}
    </PanelShell>
  );
}

function AddMaterialDialog({
  department,
  projects,
  onClose,
  onSubmit,
}: {
  department: string;
  projects: ProjectRef[];
  onClose: () => void;
  onSubmit: (body: Record<string, unknown>) => void;
}) {
  const [projectId, setProjectId] = useState(projects[0]?.projectId ?? "");
  const [materialName, setMaterialName] = useState("");
  const [grade, setGrade] = useState("");
  const [quantity, setQuantity] = useState("");
  const [unit, setUnit] = useState("");
  const [supplier, setSupplier] = useState("");
  const [deliveryDate, setDeliveryDate] = useState<string | undefined>();
  const [status, setStatus] = useState<string>("Pending");

  const valid = projectId && materialName.trim();

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-section">Add a material</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label className="text-label">Project</Label>
            <Select value={projectId} onValueChange={setProjectId}>
              <SelectTrigger>
                <SelectValue placeholder="Select a project" />
              </SelectTrigger>
              <SelectContent>
                {projects.map((p) => (
                  <SelectItem key={p.projectId} value={p.projectId}>
                    {p.projectId} · {p.projectName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-label">Material</Label>
            <Input value={materialName} onChange={(e) => setMaterialName(e.target.value)} placeholder="TMT Fe500D bars, structural steel, RMC M40…" />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <Label className="text-label">Grade</Label>
              <Input value={grade} onChange={(e) => setGrade(e.target.value)} placeholder="Fe500D" />
            </div>
            <div>
              <Label className="text-label">Quantity</Label>
              <Input value={quantity} onChange={(e) => setQuantity(e.target.value)} placeholder="120" />
            </div>
            <div>
              <Label className="text-label">Unit</Label>
              <Input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="MT / cum / Nos" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-label">Supplier</Label>
              <Input value={supplier} onChange={(e) => setSupplier(e.target.value)} placeholder="Optional" />
            </div>
            <div>
              <Label className="text-label">Delivery date</Label>
              <DatePicker value={deliveryDate} onChange={setDeliveryDate} />
            </div>
          </div>
          <div>
            <Label className="text-label">Status</Label>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MATERIAL_STATUSES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            <X className="w-3.5 h-3.5" /> Cancel
          </Button>
          <Button
            disabled={!valid}
            onClick={() =>
              onSubmit({
                projectId,
                department,
                materialName: materialName.trim(),
                grade: grade.trim() || undefined,
                quantity: quantity.trim() || undefined,
                unit: unit.trim() || undefined,
                supplier: supplier.trim() || undefined,
                deliveryDate: deliveryDate || undefined,
                status,
              })
            }
          >
            Add material
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

