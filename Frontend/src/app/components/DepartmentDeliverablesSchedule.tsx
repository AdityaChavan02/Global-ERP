import React, { useState, useEffect, useMemo } from "react";
import { FileText, Plus, Save, X, Trash2, Pencil, CheckCircle2, Hash } from "lucide-react";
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
  themeColor = "blue",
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

  // COMPANY Document Numbering State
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

  // Theme styling helpers
  const themeStyles = {
    purple: { bgHeader: "bg-purple-900", badge: "bg-purple-100 text-purple-900", btn: "bg-purple-700 hover:bg-purple-800" },
    blue: { bgHeader: "bg-primary", badge: "bg-blue-100 text-blue-900", btn: "bg-blue-700 hover:bg-blue-800" },
    indigo: { bgHeader: "bg-indigo-900", badge: "bg-indigo-100 text-indigo-900", btn: "bg-indigo-700 hover:bg-indigo-800" },
    amber: { bgHeader: "bg-amber-900", badge: "bg-amber-100 text-amber-900", btn: "bg-amber-700 hover:bg-amber-800" },
    teal: { bgHeader: "bg-teal-900", badge: "bg-teal-100 text-teal-900", btn: "bg-teal-700 hover:bg-teal-800" },
  }[themeColor];

  return (
    <div className="bg-card rounded-xl border border-border shadow-sm p-6 space-y-6">
      {/* Overview Header */}
      <div className="flex items-center justify-between border-b border-border pb-3">
        <div>
          <h2 className="text-sm font-bold text-foreground uppercase tracking-wide flex items-center gap-2">
            <FileText className="w-4 h-4 text-primary" />
            {title || `${department} Deliverables & Drawing Schedule (HOD Fill)`}
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Select a project below to manage drawing deliverables. Adding rows auto-increments your department drawing count in PMG Project Overview!
          </p>
        </div>
        <span className={`px-3 py-1 rounded-full text-xs font-bold ${themeStyles.badge}`}>
          {department} HOD Active ✏️
        </span>
      </div>

      {/* Projects Summary Table */}
      <div className="overflow-x-auto border border-border rounded-xl">
        <table className="w-full text-left text-xs">
          <thead className="bg-primary text-primary-foreground font-bold uppercase tracking-wider">
            <tr>
              <th className="py-3.5 px-4">Project ID</th>
              <th className="py-3.5 px-4">Project Name</th>
              <th className="py-3.5 px-4 bg-blue-900 text-yellow-300">
                {department} Drawings Count (Auto-Inc ⚡)
              </th>
              <th className="py-3.5 px-4 text-right">Total Project Drawings</th>
              <th className="py-3.5 px-4 text-center">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border text-foreground font-medium">
            {projects.map((p) => {
              const count = deliverables.filter(d => d.projectId === p.projectId).length;
              const totalCount = allDeliverables.filter(d => d.projectId === p.projectId).length;
              const isSelected = selectedProjectId === p.projectId;

              return (
                <tr
                  key={p.projectId}
                  onClick={() => setSelectedProjectId(p.projectId)}
                  className={`cursor-pointer transition-colors ${
                    isSelected ? "bg-blue-50/80 border-l-4 border-l-primary" : "hover:bg-muted"
                  }`}
                >
                  <td className="py-3.5 px-4 font-mono font-bold text-primary">{p.projectId}</td>
                  <td className="py-3.5 px-4 font-bold text-foreground">{p.projectName}</td>
                  <td className="py-3.5 px-4 font-mono font-bold text-primary bg-blue-50/50">
                    <span className="px-2.5 py-1 bg-card border border-blue-300 rounded font-bold">
                      {count} Drawings
                    </span>
                  </td>
                  <td className="py-3.5 px-4 font-mono font-bold text-foreground text-right">{totalCount}</td>
                  <td className="py-3.5 px-4 text-center">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        openAddModal(p.projectId);
                      }}
                      className={`px-3 py-1.5 text-primary-foreground font-bold text-caption rounded-lg shadow-sm transition-all flex items-center gap-1 mx-auto cursor-pointer ${themeStyles.btn}`}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>+ Add Drawing</span>
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Drawing Schedule Table (Filtered for selected project) */}
      <div className="pt-4 border-t border-border space-y-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-muted p-3.5 rounded-xl border border-border">
          <div>
            <h3 className="text-xs font-bold text-foreground uppercase tracking-wider flex items-center gap-2">
              <FileText className="w-4 h-4 text-primary" />
              {department} Drawing Schedule — Project {selectedProjectId}
            </h3>
            <p className="text-caption text-muted-foreground mt-0.5">
              Showing drawings specifically for selected project: <strong className="text-primary font-mono">{selectedProjectId}</strong> ({filteredDeliverables.length} total)
            </p>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
            <div className="flex items-center gap-1.5 overflow-x-auto">
              {projects.map((p) => (
                <button
                  key={p.projectId}
                  onClick={() => setSelectedProjectId(p.projectId)}
                  className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                    selectedProjectId === p.projectId
                      ? "bg-primary text-primary-foreground shadow"
                      : "bg-card text-foreground border border-border hover:bg-muted"
                  }`}
                >
                  {p.projectName} ({p.projectId})
                </button>
              ))}
            </div>

            <button
              onClick={() => openAddModal(selectedProjectId)}
              className={`px-3.5 py-1.5 text-primary-foreground font-bold text-xs rounded-xl shadow-md transition-all flex items-center gap-1.5 cursor-pointer shrink-0 ${themeStyles.btn}`}
            >
              <Plus className="w-4 h-4" />
              <span>+ Add Deliverable Row</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto border border-border rounded-xl">
          <table className="w-full text-left text-xs">
            <thead className={`${themeStyles.bgHeader} text-primary-foreground font-bold uppercase tracking-wider`}>
              <tr>
                <th className="py-3 px-3 border-r border-card/10 w-12 text-center">SI No</th>
                <th className="py-3 px-4 border-r border-card/10">DRAWING NO</th>
                <th className="py-3 px-4 border-r border-card/10">DESCRIPTION</th>
                <th className="py-3 px-3 border-r border-card/10">Department</th>
                <th className="py-3 px-4 border-r border-card/10">Project</th>
                <th className="py-3 px-4 border-r border-card/10 bg-black/20 text-amber-300">
                  HOD Target Deadline 📅
                </th>
                <th className="py-3 px-3 border-r border-card/10">Status</th>
                <th className="py-3 px-3 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-foreground font-medium">
              {filteredDeliverables.map((row, idx) => (
                <tr key={row.id || idx} className="hover:bg-blue-50/50 transition-colors">
                  <td className="py-3 px-3 text-center font-bold text-muted-foreground border-r border-border">{idx + 1}</td>
                  <td className="py-3 px-4 font-mono font-bold text-primary border-r border-border">{row.drawingNo}</td>
                  <td className="py-3 px-4 font-bold text-foreground border-r border-border">{row.description}</td>
                  <td className="py-3 px-3 border-r border-border">
                    <span className={`px-2.5 py-1 rounded-full font-bold text-caption ${themeStyles.badge}`}>
                      {row.department}
                    </span>
                  </td>
                  <td className="py-3 px-4 border-r border-border font-semibold text-foreground">
                    {row.projectName} ({row.projectId})
                  </td>
                  <td className="py-3 px-4 border-r border-border bg-amber-50/50">
                    <div className="flex items-center gap-1.5">
                      <input
                        type="date"
                        value={row.deadline || ''}
                        onChange={(e) => handleSetDeadline(row.id!, e.target.value)}
                        className="px-2 py-1 bg-card border border-amber-400 rounded text-xs font-mono font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-amber-500/30 cursor-pointer"
                      />
                      {row.deadline && (
                        <span className="text-caption text-emerald-600 font-bold whitespace-nowrap">✓ Set</span>
                      )}
                    </div>
                  </td>
                  <td className="py-3 px-3 border-r border-border">
                    <span className="px-2.5 py-1 bg-emerald-100 text-emerald-800 rounded-full font-bold text-caption">
                      {row.status}
                    </span>
                  </td>
                  <td className="py-3 px-3 text-center">
                    <div className="flex items-center justify-center gap-1">
                      <button
                        onClick={() => openEditModal(row)}
                        className="p-1.5 text-blue-600 hover:bg-blue-100 rounded transition-colors"
                        title="Edit Drawing Deliverable"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDeleteDrawing(row.id)}
                        className="p-1.5 text-rose-600 hover:bg-rose-100 rounded transition-colors"
                        title="Delete Drawing Deliverable"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}

              {filteredDeliverables.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-muted-foreground font-medium">
                    No {department.toLowerCase()} deliverables added for Project {selectedProjectId} yet. Click <strong>'+ Add Deliverable Row'</strong> above to start adding drawings.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal for Adding / Editing Drawing Deliverable — COMPANY Standard */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-card rounded-2xl shadow-2xl border border-border w-full max-w-2xl overflow-hidden animate-in fade-in zoom-in duration-200 max-h-[90vh] overflow-y-auto">
            <div className={`${themeStyles.bgHeader} text-primary-foreground p-5 flex items-center justify-between sticky top-0 z-10`}>
              <h3 className="text-base font-bold flex items-center gap-2">
                <FileText className="w-5 h-5 text-yellow-300" />
                <span>{editingItem ? `Edit ${department} Drawing` : `Add ${department} Drawing Deliverable`}</span>
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 text-primary-foreground/80 hover:text-primary-foreground hover:bg-card/10 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Live Document Number Preview */}
            <div className="bg-gradient-to-r from-indigo-50 via-blue-50 to-purple-50 border-b border-indigo-100 px-6 py-3">
              <div className="flex items-center gap-2 mb-1">
                <Hash className="w-4 h-4 text-indigo-600" />
                <span className="text-caption font-bold text-indigo-700 uppercase tracking-wider">COMPANY Document Number (Auto-Composed)</span>
              </div>
              <div className="font-mono text-sm font-black text-primary bg-card px-3 py-2 rounded-lg border border-indigo-200 shadow-inner tracking-wider">
                {editingItem ? dwgNo : composedDocNo}
              </div>
              <p className="text-caption text-indigo-500 mt-1 font-medium">Format: XXXX-ORG-AA-DD-SSS-TTT-RR</p>
            </div>

            <form onSubmit={handleSaveDrawing} className="p-6 space-y-4">

              {/* Row 1: Project + Organization */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-caption font-bold text-foreground uppercase tracking-wider mb-1">
                    Project (XXXX) <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={selectedProjectId}
                    onChange={(e) => setSelectedProjectId(e.target.value)}
                    className="w-full px-3 py-2.5 border border-border rounded-xl text-xs font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                  >
                    {projects.map((p) => (
                      <option key={p.projectId} value={p.projectId}>
                        {p.projectName} ({p.projectId})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-caption font-bold text-foreground uppercase tracking-wider mb-1">
                    Organization (ORG)
                  </label>
                  <select
                    value={orgCode}
                    onChange={(e) => setOrgCode(e.target.value)}
                    className="w-full px-3 py-2.5 border border-border rounded-xl text-xs font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                  >
                    {dynamicOrgCodes.map((o) => (
                      <option key={o.code} value={o.code}>
                        {o.code} — {o.description}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Row 2: Area/Zone + Discipline */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-caption font-bold text-foreground uppercase tracking-wider mb-1">
                    Area / Zone (AA) <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={areaCode}
                    onChange={(e) => setAreaCode(e.target.value)}
                    className="w-full px-3 py-2.5 border border-border rounded-xl text-xs font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                  >
                    {AREA_CODES.map((a) => (
                      <option key={a.code} value={a.code}>
                        {a.code} — {a.description}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-caption font-bold text-foreground uppercase tracking-wider mb-1">
                    Discipline (DD)
                  </label>
                  <select
                    value={disciplineCode}
                    onChange={(e) => setDisciplineCode(e.target.value)}
                    className="w-full px-3 py-2.5 border border-border rounded-xl text-xs font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 bg-muted"
                  >
                    {DISCIPLINE_CODES.map((d) => (
                      <option key={d.code} value={d.code}>
                        {d.code} — {d.description}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Row 3: Document Type + Revision */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-caption font-bold text-foreground uppercase tracking-wider mb-1">
                    Document Type (TTT) <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={docTypeCode}
                    onChange={(e) => setDocTypeCode(e.target.value)}
                    className="w-full px-3 py-2.5 border border-border rounded-xl text-xs font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                  >
                    {(() => {
                      const categories = [...new Set(DOC_TYPE_CODES.map(d => d.category))];
                      return categories.map(cat => (
                        <optgroup key={cat} label={cat}>
                          {DOC_TYPE_CODES.filter(d => d.category === cat).map(d => (
                            <option key={d.code} value={d.code}>
                              {d.code} — {d.description}
                            </option>
                          ))}
                        </optgroup>
                      ));
                    })()}
                  </select>
                </div>
                <div>
                  <label className="block text-caption font-bold text-foreground uppercase tracking-wider mb-1">
                    Revision (RR)
                  </label>
                  <select
                    value={revisionCode}
                    onChange={(e) => setRevisionCode(e.target.value)}
                    className="w-full px-3 py-2.5 border border-border rounded-xl text-xs font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                  >
                    {REVISION_CODES.map((r) => (
                      <option key={r.code} value={r.code}>
                        {r.code} — {r.description}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Sequential Number (Read-only) */}
              <div className="bg-muted rounded-xl p-3 border border-border">
                <div className="flex items-center justify-between">
                  <span className="text-caption font-bold text-muted-foreground uppercase tracking-wider">Sequential No (SSS) — Auto</span>
                  <span className="font-mono font-black text-primary text-sm">{String(nextSeqNo).padStart(3, "0")}</span>
                </div>
              </div>

              {/* Description */}
              <div>
                <label className="block text-caption font-bold text-foreground uppercase tracking-wider mb-1">
                  Description <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. MASTER PLAN / FOUNDATION LAYOUT / SLD"
                  value={dwgDesc}
                  onChange={(e) => setDwgDesc(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-border rounded-xl text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>

              {/* Row 4: Target Deadline only */}
              <div>
                <label className="block text-caption font-bold text-foreground uppercase tracking-wider mb-1">
                  Target Deadline
                </label>
                <input
                  type="date"
                  value={dwgDeadline}
                  onChange={(e) => setDwgDeadline(e.target.value)}
                  className="w-full px-3 py-2.5 border border-border rounded-xl text-xs font-mono font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-muted-foreground hover:bg-muted rounded-xl transition-all"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={`px-5 py-2 text-primary-foreground text-xs font-bold rounded-xl shadow-md transition-all flex items-center gap-1.5 ${themeStyles.btn}`}
                >
                  <Save className="w-4 h-4" />
                  <span>{editingItem ? "Update Drawing" : "Save Drawing"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
