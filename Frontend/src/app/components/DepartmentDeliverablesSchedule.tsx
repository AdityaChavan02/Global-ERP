import React, { useState, useEffect, useMemo } from "react";
import { FileText, Plus, Save, Trash2, Pencil, Hash } from "lucide-react";
import {
  ORG_CODES,
  AREA_CODES,
  DISCIPLINE_CODES,
  DOC_TYPE_CODES,
  REVISION_CODES,
  DEPARTMENT_TO_DISCIPLINE,
  deriveOrgCode,
  composeDocNumber,
} from "../constants/documentNumberStandard";
import { Card } from "./ui/card";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Badge } from "./ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "./ui/dialog";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "./ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./ui/table";
import { DatePicker } from "./ui/date-picker";

export interface DepartmentDeliverablesProps {
  department: "Architecture" | "Structural" | "Mechanical" | "Electrical" | "PHE&FF";
  title?: string;
  themeColor?: "purple" | "blue" | "indigo" | "amber" | "teal";
}

interface DeliverableItem {
  id?: string;
  srNo: number;
  drawingNo: string;
  description: string;
  department: string;
  projectId: string;
  projectName: string;
  deadline?: string;
  deadlineSetBy?: string;
  status: "Pending" | "In Progress" | "Issued" | "Approved";
}

interface PMGProject {
  projectId: string;
  projectName: string;
  architecture: number;
  structural: number;
  mechanical: number;
  electrical: number;
  pheFf: number;
  totalDrawings: number;
}

export default function DepartmentDeliverablesSchedule({
  department,
  title,
}: DepartmentDeliverablesProps) {
  const [projects, setProjects] = useState<PMGProject[]>([
    { projectId: "1007", projectName: "M&M Nagpur", architecture: 16, structural: 4, mechanical: 0, electrical: 0, pheFf: 0, totalDrawings: 20 },
    { projectId: "1006", projectName: "M&M Chakan", architecture: 3, structural: 1, mechanical: 0, electrical: 0, pheFf: 0, totalDrawings: 4 },
    { projectId: "1002", projectName: "CEAT Nagpur", architecture: 2, structural: 0, mechanical: 0, electrical: 0, pheFf: 0, totalDrawings: 2 },
    { projectId: "1008", projectName: "Prologis KV", architecture: 1, structural: 0, mechanical: 0, electrical: 0, pheFf: 0, totalDrawings: 1 },
  ]);

  const [deliverables, setDeliverables] = useState<DeliverableItem[]>([]);
  const [allDeliverables, setAllDeliverables] = useState<DeliverableItem[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>("1007");

  // Modal State for Adding/Editing Drawing
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<DeliverableItem | null>(null);
  const [dwgNo, setDwgNo] = useState("");
  const [dwgDesc, setDwgDesc] = useState("");

  const [dwgDeadline, setDwgDeadline] = useState("");

  // Company Document Numbering State
  const [orgCode, setOrgCode] = useState("");
  const [areaCode, setAreaCode] = useState("00");
  const [disciplineCode, setDisciplineCode] = useState(DEPARTMENT_TO_DISCIPLINE[department] || "AR");
  const [docTypeCode, setDocTypeCode] = useState("DWG");
  const [revisionCode, setRevisionCode] = useState("R0");

  // Auto-derive ORG code when selected project changes
  useEffect(() => {
    const proj = projects.find((p) => p.projectId === selectedProjectId);
    if (proj) setOrgCode(deriveOrgCode(proj.projectName));
  }, [selectedProjectId, projects]);

  // Auto-compute next sequential number
  const nextSeqNo = useMemo(() => {
    const existing = deliverables.filter((d) => d.projectId === selectedProjectId);
    return existing.length + 1;
  }, [deliverables, selectedProjectId]);

  // Live-compose document number
  const composedDocNo = useMemo(() => {
    return composeDocNumber(selectedProjectId, orgCode, areaCode, disciplineCode, nextSeqNo, docTypeCode, revisionCode);
  }, [selectedProjectId, orgCode, areaCode, disciplineCode, nextSeqNo, docTypeCode, revisionCode]);

  const dynamicOrgCodes = useMemo(() => {
    const list = [...ORG_CODES];
    projects.forEach((p) => {
      const derived = deriveOrgCode(p.projectName);
      if (!list.some((o) => o.code === derived)) {
        list.push({
          code: derived,
          description: p.projectName,
          keywords: []
        });
      }
    });
    return list;
  }, [projects]);

  // Fetch PMG Projects from Backend API
  const fetchProjects = async () => {
    try {
      const res = await fetch("/api/pmg/projects", { credentials: "same-origin" });
      const data = await res.json();
      if (data.success && Array.isArray(data.projects) && data.projects.length > 0) {
        setProjects(data.projects);
      }
    } catch (err) {
      console.warn("Using local cache for PMG projects:", err);
    }
  };

  // Fetch Deliverables for this Department
  const fetchDeliverables = async () => {
    try {
      const res = await fetch(`/api/pmg/deliverables?department=${encodeURIComponent(department)}`);
      const data = await res.json();
      if (data.success && Array.isArray(data.deliverables)) {
        setDeliverables(data.deliverables);
      }
    } catch (err) {
      console.warn("Using local state for deliverables:", err);
    }
  };

  // Fetch ALL Deliverables (no department filter) for total project counts
  const fetchAllDeliverables = async () => {
    try {
      const res = await fetch("/api/pmg/deliverables", { credentials: "same-origin" });
      const data = await res.json();
      if (data.success && Array.isArray(data.deliverables)) {
        setAllDeliverables(data.deliverables);
      }
    } catch (err) {
      console.warn("Using local state for all deliverables:", err);
    }
  };

  useEffect(() => {
    fetchProjects();
    fetchDeliverables();
    fetchAllDeliverables();
  }, [department]);

  // Handle Save (Add or Update Drawing)
  const handleSaveDrawing = async (e: React.FormEvent) => {
    e.preventDefault();
    // For new drawings, use the auto-composed document number
    const finalDwgNo = editingItem ? dwgNo : composedDocNo;
    if (!finalDwgNo.trim() || !dwgDesc.trim()) return;

    const matchedProj = projects.find((p) => p.projectId === selectedProjectId);
    const projectName = matchedProj ? matchedProj.projectName : "M&M Nagpur";

    try {
      if (editingItem && editingItem.id) {
        // Update existing drawing
        const res = await fetch(`/api/pmg/deliverables/${editingItem.id}`, { credentials: "same-origin",
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            drawingNo: finalDwgNo.trim(),
            description: dwgDesc.trim(),
            department,
            projectId: selectedProjectId,
            projectName,
            status: editingItem.status,
            deadline: dwgDeadline,
            deadlineSetBy: `${department} HOD`,
          }),
        });
        const data = await res.json();
        if (data.success && data.deliverable) {
          setDeliverables((prev) => prev.map((d) => (d.id === data.deliverable.id ? data.deliverable : d)));
        }
      } else {
        // Create new drawing
        const res = await fetch("/api/pmg/deliverables", { credentials: "same-origin",
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            drawingNo: finalDwgNo.trim(),
            description: dwgDesc.trim(),
            department,
            projectId: selectedProjectId,
            projectName,
            status: "Pending",
            deadline: dwgDeadline,
            deadlineSetBy: `${department} HOD`,
          }),
        });
        const data = await res.json();
        if (data.success && data.deliverable) {
          const updatedList = [...deliverables, data.deliverable];
          setDeliverables(updatedList);
          setAllDeliverables(prev => [...prev, data.deliverable]);

          // Auto-calculate new count for this department & project
          const projDrawings = updatedList.filter((d) => d.projectId === selectedProjectId);
          const newDeptCount = projDrawings.length;

          // Map department prop to prisma field key
          const deptFieldMap: Record<string, string> = {
            Architecture: "architecture",
            Structural: "structural",
            Mechanical: "mechanical",
            Electrical: "electrical",
            "PHE&FF": "pheFf",
          };
          const dbKey = deptFieldMap[department] || "architecture";

          // Auto-sync new count to PostgreSQL PMG Projects table
          fetch(`/api/pmg/projects/${selectedProjectId}`, { credentials: "same-origin",
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ [dbKey]: newDeptCount }),
          })
            .then(() => fetchProjects())
            .catch((err) => console.warn("Auto-sync project count error:", err));
        }
      }
    } catch (err) {
      console.error("Error saving drawing deliverable:", err);
    }

    setDwgNo("");
    setDwgDesc("");
    setEditingItem(null);
    setIsModalOpen(false);
  };

  const openAddModal = (projId: string = selectedProjectId) => {
    setSelectedProjectId(projId);
    setEditingItem(null);
    setDwgNo("");
    setDwgDesc("");
    setDwgDeadline("");
    setIsModalOpen(true);
  };

  const openEditModal = (item: DeliverableItem) => {
    setEditingItem(item);
    setSelectedProjectId(item.projectId);
    setDwgNo(item.drawingNo);
    setDwgDesc(item.description);
    setDwgDeadline(item.deadline || "");
    setIsModalOpen(true);
  };

  const handleDeleteDrawing = async (id?: string) => {
    if (!id) return;
    if (!window.confirm("Are you sure you want to delete this drawing deliverable?")) return;
    try {
      const res = await fetch(`/api/pmg/deliverables/${id}`, { credentials: "same-origin", method: "DELETE" });
      const data = await res.json();
      if (data.success) {
        const updatedList = deliverables.filter((d) => d.id !== id);
        setDeliverables(updatedList);
        setAllDeliverables(prev => prev.filter(d => d.id !== id));

        // Auto-recalculate & sync count
        const projDrawings = updatedList.filter((d) => d.projectId === selectedProjectId);
        const newDeptCount = projDrawings.length;
        const deptFieldMap: Record<string, string> = {
          Architecture: "architecture",
          Structural: "structural",
          Mechanical: "mechanical",
          Electrical: "electrical",
          "PHE&FF": "pheFf",
        };
        const dbKey = deptFieldMap[department] || "architecture";

        fetch(`/api/pmg/projects/${selectedProjectId}`, { credentials: "same-origin",
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ [dbKey]: newDeptCount }),
        })
          .then(() => fetchProjects())
          .catch((err) => console.warn("Auto-sync project count error:", err));
      }
    } catch (err) {
      console.error("Error deleting deliverable:", err);
    }
  };

  const handleSetDeadline = async (id: string, deadlineDate: string) => {
    try {
      const res = await fetch(`/api/pmg/deliverables/${id}/deadline`, { credentials: "same-origin",
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deadline: deadlineDate,
          deadlineSetBy: `${department} HOD`
        }),
      });
      const data = await res.json();
      if (data.success && data.deliverable) {
        setDeliverables((prev) => prev.map((d) => (d.id === id ? data.deliverable : d)));
      }
    } catch (err) {
      console.error('Error setting deadline:', err);
    }
  };

  const filteredDeliverables = deliverables.filter((d) => d.projectId === selectedProjectId);

  return (
    <Card className="p-6 space-y-6">
      {/* Overview Header */}
      <div className="flex items-center justify-between border-b border-border pb-3">
        <div>
          <h2 className="text-overline text-foreground flex items-center gap-2">
            <FileText className="w-4 h-4 text-primary" />
            {title || `${department} Deliverables & Drawing Schedule (HOD Fill)`}
          </h2>
          <p className="text-caption text-muted-foreground mt-0.5">
            Select a project below to manage drawing deliverables. Adding rows auto-increments your department drawing count in PMG Project Overview!
          </p>
        </div>
        <Badge variant="secondary">{department} HOD Active</Badge>
      </div>

      {/* Projects Summary Table */}
      <div className="overflow-x-auto border border-border rounded-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Project ID</TableHead>
              <TableHead>Project Name</TableHead>
              <TableHead>{department} Drawings Count (Auto-Inc)</TableHead>
              <TableHead className="text-right">Total Project Drawings</TableHead>
              <TableHead className="text-center">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {projects.map((p) => {
              const count = deliverables.filter(d => d.projectId === p.projectId).length;
              const totalCount = allDeliverables.filter(d => d.projectId === p.projectId).length;
              const isSelected = selectedProjectId === p.projectId;

              return (
                <TableRow
                  key={p.projectId}
                  onClick={() => setSelectedProjectId(p.projectId)}
                  className={`cursor-pointer ${isSelected ? "bg-primary/5 border-l-4 border-l-primary" : ""}`}
                >
                  <TableCell className="font-mono font-semibold text-primary">{p.projectId}</TableCell>
                  <TableCell className="font-semibold text-foreground">{p.projectName}</TableCell>
                  <TableCell className="font-mono font-semibold text-primary">
                    <span className="px-2.5 py-1 bg-card border border-primary/30 rounded-field font-semibold">
                      {count} Drawings
                    </span>
                  </TableCell>
                  <TableCell className="font-mono font-semibold text-foreground text-right">{totalCount}</TableCell>
                  <TableCell className="text-center">
                    <Button
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        openAddModal(p.projectId);
                      }}
                      className="mx-auto"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Drawing
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {/* Drawing Schedule Table (Filtered for selected project) */}
      <div className="pt-4 border-t border-border space-y-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-muted p-3.5 rounded-card border border-border">
          <div>
            <h3 className="text-overline text-foreground flex items-center gap-2">
              <FileText className="w-4 h-4 text-primary" />
              {department} Drawing Schedule - Project {selectedProjectId}
            </h3>
            <p className="text-caption text-muted-foreground mt-0.5">
              Showing drawings specifically for selected project: <strong className="text-primary font-mono">{selectedProjectId}</strong> ({filteredDeliverables.length} total)
            </p>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
            <div className="flex items-center gap-1.5 overflow-x-auto">
              {projects.map((p) => (
                <Button
                  key={p.projectId}
                  size="sm"
                  variant={selectedProjectId === p.projectId ? "default" : "outline"}
                  onClick={() => setSelectedProjectId(p.projectId)}
                  className="whitespace-nowrap"
                >
                  {p.projectName} ({p.projectId})
                </Button>
              ))}
            </div>

            <Button onClick={() => openAddModal(selectedProjectId)} className="shrink-0">
              <Plus className="w-4 h-4" /> Add Deliverable Row
            </Button>
          </div>
        </div>

        <div className="overflow-x-auto border border-border rounded-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-12 text-center">SI No</TableHead>
                <TableHead>Drawing No</TableHead>
                <TableHead>Description</TableHead>
                <TableHead>Department</TableHead>
                <TableHead>Project</TableHead>
                <TableHead>HOD Target Deadline</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-center">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredDeliverables.map((row, idx) => (
                <TableRow key={row.id || idx}>
                  <TableCell className="text-center font-semibold text-muted-foreground">{idx + 1}</TableCell>
                  <TableCell className="font-mono font-semibold text-primary">{row.drawingNo}</TableCell>
                  <TableCell className="font-semibold text-foreground">{row.description}</TableCell>
                  <TableCell>
                    <Badge variant="secondary">{row.department}</Badge>
                  </TableCell>
                  <TableCell className="font-semibold text-foreground">
                    {row.projectName} ({row.projectId})
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1.5">
                      <DatePicker
                        value={row.deadline || null}
                        onChange={(v) => handleSetDeadline(row.id!, v ?? '')}
                        size="sm"
                        className="w-auto font-mono"
                      />
                      {row.deadline && (
                        <span className="text-caption text-good font-semibold whitespace-nowrap">Set</span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant="success">{row.status}</Badge>
                  </TableCell>
                  <TableCell className="text-center">
                    <div className="flex items-center justify-center gap-1">
                      <button
                        onClick={() => openEditModal(row)}
                        className="p-1.5 text-primary hover:bg-muted rounded-field transition-colors"
                        title="Edit Drawing Deliverable"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDeleteDrawing(row.id)}
                        className="p-1.5 text-crit hover:bg-crit-soft rounded-field transition-colors"
                        title="Delete Drawing Deliverable"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}

              {filteredDeliverables.length === 0 && (
                <TableRow>
                  <TableCell colSpan={8} className="py-8 text-center text-muted-foreground font-medium">
                    No {department.toLowerCase()} deliverables added for Project {selectedProjectId} yet. Click <strong>'Add Deliverable Row'</strong> above to start adding drawings.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Modal for Adding / Editing Drawing Deliverable - Company Standard */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileText className="w-5 h-5 text-primary" />
              <span>{editingItem ? `Edit ${department} Drawing` : `Add ${department} Drawing Deliverable`}</span>
            </DialogTitle>
          </DialogHeader>

          {/* Live Document Number Preview */}
          <div className="bg-primary/5 border border-primary/20 rounded-card px-4 py-3">
            <div className="flex items-center gap-2 mb-1">
              <Hash className="w-4 h-4 text-primary" />
              <span className="text-overline text-primary">Your Company Name Document Number (Auto-Composed)</span>
            </div>
            <div className="font-mono text-body font-semibold text-primary bg-card px-3 py-2 rounded-field border border-primary/20 tracking-wider">
              {editingItem ? dwgNo : composedDocNo}
            </div>
            <p className="text-caption text-muted-foreground mt-1">Format: XXXX-ORG-AA-DD-SSS-TTT-RR</p>
          </div>

          <form onSubmit={handleSaveDrawing} className="space-y-4">
            {/* Row 1: Project + Organization */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Project (XXXX) <span className="text-crit">*</span></Label>
                <Select value={selectedProjectId} onValueChange={setSelectedProjectId}>
                  <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {projects.map((p) => (
                      <SelectItem key={p.projectId} value={p.projectId}>{p.projectName} ({p.projectId})</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Organization (ORG)</Label>
                <Select value={orgCode} onValueChange={setOrgCode}>
                  <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {dynamicOrgCodes.map((o) => (
                      <SelectItem key={o.code} value={o.code}>{o.code} - {o.description}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Row 2: Area/Zone + Discipline */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Area / Zone (AA) <span className="text-crit">*</span></Label>
                <Select value={areaCode} onValueChange={setAreaCode}>
                  <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {AREA_CODES.map((a) => (
                      <SelectItem key={a.code} value={a.code}>{a.code} - {a.description}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Discipline (DD)</Label>
                <Select value={disciplineCode} onValueChange={setDisciplineCode}>
                  <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {DISCIPLINE_CODES.map((d) => (
                      <SelectItem key={d.code} value={d.code}>{d.code} - {d.description}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Row 3: Document Type + Revision */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Document Type (TTT) <span className="text-crit">*</span></Label>
                <Select value={docTypeCode} onValueChange={setDocTypeCode}>
                  <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {[...new Set(DOC_TYPE_CODES.map(d => d.category))].map(cat => (
                      <SelectGroup key={cat}>
                        <SelectLabel>{cat}</SelectLabel>
                        {DOC_TYPE_CODES.filter(d => d.category === cat).map(d => (
                          <SelectItem key={d.code} value={d.code}>{d.code} - {d.description}</SelectItem>
                        ))}
                      </SelectGroup>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Revision (RR)</Label>
                <Select value={revisionCode} onValueChange={setRevisionCode}>
                  <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {REVISION_CODES.map((r) => (
                      <SelectItem key={r.code} value={r.code}>{r.code} - {r.description}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Sequential Number (Read-only) */}
            <div className="bg-muted rounded-card p-3 border border-border">
              <div className="flex items-center justify-between">
                <span className="text-overline text-muted-foreground">Sequential No (SSS) - Auto</span>
                <span className="font-mono font-semibold text-primary text-body">{String(nextSeqNo).padStart(3, "0")}</span>
              </div>
            </div>

            {/* Description */}
            <div className="space-y-1">
              <Label>Description <span className="text-crit">*</span></Label>
              <Input
                type="text"
                required
                placeholder="e.g. MASTER PLAN / FOUNDATION LAYOUT / SLD"
                value={dwgDesc}
                onChange={(e) => setDwgDesc(e.target.value)}
              />
            </div>

            {/* Row 4: Target Deadline only */}
            <div className="space-y-1">
              <Label>Target Deadline</Label>
              <DatePicker
                value={dwgDeadline || null}
                onChange={(v) => setDwgDeadline(v ?? "")}
                className="w-full font-mono"
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setIsModalOpen(false)}>Cancel</Button>
              <Button type="submit">
                <Save className="w-4 h-4" />
                <span>{editingItem ? "Update Drawing" : "Save Drawing"}</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
