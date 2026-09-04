import { MasterDeliverablesList } from "./ui/MasterDeliverablesList";
import { useState, useMemo, useEffect } from "react";
import { tasksApi, Task } from "../services/tasksApi";
import { STATUS_META, PRIORITY_META, initials, relativeDue, isOverdue } from "./tasks/taskMeta";
import {
  Building2,
  Eye,
  Search,
  Layers,
  Calendar,
  Clock,
  Kanban,
  FileCheck,
  AlertTriangle,
  UserCheck,
  Plus,
  Filter,
  CheckCircle2,
  ListTodo,
  ShieldAlert,
  ArrowRight,
  Users,
  Edit2,
  Lock,
  Sparkles,
  X,
  Save,
  Shield,
  Radio,
  BarChart3,
  Crosshair,
  TrendingUp,
  CheckSquare,
  Pencil,
  Trash2,
  RotateCcw,
  FileText,
  Presentation,
  Clock8
} from "lucide-react";
import pptxgen from "pptxgenjs";
import { Card } from "./ui/card";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Badge } from "./ui/badge";
import { Textarea } from "./ui/textarea";
import { Checkbox } from "./ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "./ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Combobox } from "./ui/combobox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./ui/table";
import PMGFinancialTracker from "./PMGFinancialTracker";
import coverSlideImage from "../../imports/image-19.png";
import companyLogoImage from "../../imports/image-1.png";
import ReminderButton from "./reminders/ReminderButton";
import MasterVendorsTable, { MasterVendor } from "./MasterVendorsTable";
import { MasterVendorDetailScreen } from "./VendorManagementDashboard";

// ─── Data Types ───────────────────────────────────────────────────────────────

interface DeptScope {
  department: string;
  subDisciplines: string[];
}

interface ProjectOverviewItem {
  srNo: number;
  projectId: string;
  projectName: string;
  orgCode?: string;
  architecture: number;
  structural: number;
  mechanical: number;
  electrical: number;
  pheFf: number;
  totalDrawings: number;
  departmentScopes?: DeptScope[];
}

// ── Design department scope (PMG picks this per project) ──────────────────
const SCOPE_DEPTS = [
  { key: "Architecture", label: "Architecture" },
  { key: "Structural", label: "Structural" },
  { key: "Mechanical", label: "Mechanical" },
  { key: "Electrical", label: "Electrical" },
  { key: "PHE&FF", label: "PHE & FF" },
] as const;
const MECH_BANDS = ["General", "ELV", "FireFighting", "Instrumentation", "Utility"];
const MECH_BAND_LABEL: Record<string, string> = {
  General: "General", ELV: "ELV", FireFighting: "Fire Fighting",
  Instrumentation: "Instrumentation", Utility: "Utility",
};

type ScopeState = Record<string, { on: boolean; bands: string[] }>;

const fullScopeState = (): ScopeState => ({
  Architecture: { on: true, bands: [] },
  Structural: { on: true, bands: [] },
  Mechanical: { on: true, bands: [...MECH_BANDS] },
  Electrical: { on: true, bands: [] },
  "PHE&FF": { on: true, bands: [] },
});

const scopeStateToPayload = (s: ScopeState) => ({
  Architecture: s.Architecture.on,
  Structural: s.Structural.on,
  Mechanical: { enabled: s.Mechanical.on, bands: s.Mechanical.bands },
  Electrical: s.Electrical.on,
  "PHE&FF": s["PHE&FF"].on,
});

const scopeRowsToState = (rows: DeptScope[]): ScopeState => {
  const s: ScopeState = {
    Architecture: { on: false, bands: [] },
    Structural: { on: false, bands: [] },
    Mechanical: { on: false, bands: [] },
    Electrical: { on: false, bands: [] },
    "PHE&FF": { on: false, bands: [] },
  };
  for (const r of rows) {
    if (r.department === "Mechanical") {
      s.Mechanical = { on: true, bands: r.subDisciplines.length ? r.subDisciplines : [...MECH_BANDS] };
    } else if (s[r.department]) {
      s[r.department] = { on: true, bands: [] };
    }
  }
  return s;
};

const isDeptInScope = (p: Pick<ProjectOverviewItem, "departmentScopes">, deptKey: string): boolean => {
  if (!p.departmentScopes) return true; // no scope data loaded -> assume in scope
  return p.departmentScopes.some((r) => r.department === deptKey);
};

/** The 5 department checkboxes + Mechanical band expansion. Presentation only. */
function ScopeChecklist({ value, onChange }: { value: ScopeState; onChange: (s: ScopeState) => void }) {
  const setDept = (key: string, patch: Partial<{ on: boolean; bands: string[] }>) =>
    onChange({ ...value, [key]: { ...value[key], ...patch } });
  return (
    <div className="rounded-card border border-border divide-y divide-border">
      {SCOPE_DEPTS.map((d) => {
        const st = value[d.key];
        return (
          <div key={d.key} className="px-3 py-2.5">
            <label className="flex items-center gap-2.5 cursor-pointer">
              <Checkbox checked={st.on} onCheckedChange={(v) => setDept(d.key, { on: v === true })} />
              <span className="text-label text-foreground">{d.label}</span>
            </label>
            {d.key === "Mechanical" && st.on && (
              <div className="mt-2 ml-7 flex flex-wrap gap-x-4 gap-y-1.5">
                {MECH_BANDS.map((b) => (
                  <label key={b} className="flex items-center gap-1.5 cursor-pointer">
                    <Checkbox
                      checked={st.bands.includes(b)}
                      onCheckedChange={(v) =>
                        setDept("Mechanical", {
                          bands: v === true ? [...st.bands, b] : st.bands.filter((x) => x !== b),
                        })
                      }
                    />
                    <span className="text-caption text-muted-foreground">{MECH_BAND_LABEL[b]}</span>
                  </label>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

interface ScrumKanbanTask {
  id: string;
  projectId: string;
  projectName: string;
  task: string;
  department: "Architecture" | "Structural" | "Mechanical" | "Electrical" | "PHE&FF";
  assignedTo: string;
  dueDate: string;
  status: "TO DO" | "DOING" | "DONE";
  deliverableId?: string | null;
}

interface WWWItem {
  id?: string;
  srNo: number;
  projectId: string;
  projectName: string;
  what: string;
  byWhen: string;
  byWho: string;
  status: "Pending" | "In Progress" | "Completed";
}

interface PremortemItem {
  id?: string;
  srNo: number;
  projectId: string;
  projectName: string;
  riskDescription: string;
  potentialFailureMode: string;
  severity: "High" | "Medium" | "Low";
  mitigationPlan: string;
  owner: string;
  targetDate?: string;
}

// ─── Default Initial Data ──────────────────────────────────────────────────────

const defaultProjects: ProjectOverviewItem[] = [
  { srNo: 1, projectId: "1002", projectName: "CEAT Nagpur", architecture: 51, structural: 164, mechanical: 141, electrical: 74, pheFf: 15, totalDrawings: 445 },
  { srNo: 2, projectId: "1007", projectName: "M&M Nagpur", architecture: 27, structural: 39, mechanical: 30, electrical: 75, pheFf: 20, totalDrawings: 191 },
  { srNo: 3, projectId: "1006", projectName: "M&M Chakan", architecture: 16, structural: 28, mechanical: 7, electrical: 35, pheFf: 16, totalDrawings: 102 },
  { srNo: 4, projectId: "1008", projectName: "Prologis KV", architecture: 22, structural: 45, mechanical: 18, electrical: 30, pheFf: 12, totalDrawings: 127 },
];

const initialScrumTasks: ScrumKanbanTask[] = [
  { id: "T-01", projectId: "1006", projectName: "M&M Chakan", task: "Foundation & RCC Footing Drawing Approval", department: "Structural", assignedTo: "Arjun Mehta", dueDate: "2026-08-10", status: "DOING" },
  { id: "T-02", projectId: "1006", projectName: "M&M Chakan", task: "Main Substation Single Line Diagram (SLD)", department: "Electrical", assignedTo: "Rohan Patel", dueDate: "2026-08-12", status: "TO DO" },
  { id: "T-03", projectId: "1006", projectName: "M&M Chakan", task: "HVAC Chilled Water Piping Layout Clearance", department: "Mechanical", assignedTo: "Vikram Malhotra", dueDate: "2026-08-08", status: "DONE" },
  { id: "T-04", projectId: "1008", projectName: "Prologis KV", task: "Fire Hydrant & Sprinkler Hydro-Test Clearance", department: "PHE&FF", assignedTo: "Suresh Hegde", dueDate: "2026-08-14", status: "TO DO" },
  { id: "T-05", projectId: "1008", projectName: "Prologis KV", task: "Facade Glazing & Curtain Wall Details", department: "Architecture", assignedTo: "Ananya Deshmukh", dueDate: "2026-08-11", status: "DOING" },
  { id: "T-06", projectId: "1002", projectName: "CEAT Nagpur", task: "Heavy Machine Foundation Bolt Coordination", department: "Structural", assignedTo: "Karan Johar", dueDate: "2026-08-09", status: "DONE" },
];

const initialWwwSheetData: WWWItem[] = [
  { id: "W-1", srNo: 1, projectId: "1002", projectName: "CEAT Nagpur", what: "Machine Foundation Bolt Drawing Issuance", byWhen: "2026-08-15", byWho: "Arjun Mehta (Structural)", status: "In Progress" },
  { id: "W-2", srNo: 2, projectId: "1007", projectName: "M&M Nagpur", what: "HVAC Duct Layout Clearance & Sign-off", byWhen: "2026-08-18", byWho: "Vikram Malhotra (Mechanical)", status: "Pending" },
  { id: "W-3", srNo: 3, projectId: "1006", projectName: "M&M Chakan", what: "Transformer Substation SLD Final Approval", byWhen: "2026-08-10", byWho: "Rohan Patel (Electrical)", status: "Completed" },
  { id: "W-4", srNo: 4, projectId: "1008", projectName: "Prologis KV", what: "STP & Rainwater Drainage Line Connection", byWhen: "2026-08-22", byWho: "Suresh Hegde (PHE&FF)", status: "In Progress" },
];

const initialPremortemData: PremortemItem[] = [
  { id: "P-1", srNo: 1, projectId: "1002", projectName: "CEAT Nagpur", riskDescription: "Delay in Heavy Machine Anchor Bolt Delivery", potentialFailureMode: "Foundation civil work halt", severity: "High", mitigationPlan: "Advance procurement from approved secondary vendor", owner: "Procurement / PMG", targetDate: "2026-08-12" },
  { id: "P-2", srNo: 2, projectId: "1007", projectName: "M&M Nagpur", riskDescription: "Grid Transformer Delivery Lead Time", potentialFailureMode: "Power energization delay for trials", severity: "High", mitigationPlan: "Expedite manufacturer factory acceptance test (FAT)", owner: "Electrical Lead", targetDate: "2026-08-20" },
  { id: "P-3", srNo: 3, projectId: "1006", projectName: "M&M Chakan", riskDescription: "Chiller Piping Space Clash with Roof Truss", potentialFailureMode: "Rework of HVAC ducting", severity: "Medium", mitigationPlan: "Run 3D BIM clash detection before fabrication", owner: "BIM Lead", targetDate: "2026-08-14" },
  { id: "P-4", srNo: 4, projectId: "1008", projectName: "Prologis KV", riskDescription: "Monsoon Waterlogging at Drainage Outlet", potentialFailureMode: "Basement flooding during pour", severity: "Medium", mitigationPlan: "Install high-capacity dewatering pumps & temporary sump", owner: "Site Civil PM", targetDate: "2026-08-16" },
];

type WarRoomTab = "master-deliverables" | "overview"
  | "planning"
  | "scrum"
  | "www"
  | "billing-collection"
  | "premortem"
  | "vendor-master";

const isWithinDays = (dateStr: string | undefined | null, days: number) => {
  if (!dateStr) return false;
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return false;
  
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  const future = new Date(today);
  future.setDate(today.getDate() + days);
  future.setHours(23, 59, 59, 999);
  
  return date >= today && date <= future;
};

const isWithinCurrentWeek = (dateStr: string | undefined | null) => {
  if (!dateStr) return false;
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return false;
  
  const now = new Date();
  const dayOfWeek = now.getDay();
  const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const monday = new Date(now);
  monday.setDate(now.getDate() + mondayOffset);
  monday.setHours(0, 0, 0, 0);
  
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  sunday.setHours(23, 59, 59, 999);
  
  return date >= monday && date <= sunday;
};

export default function PMGDashboard() {
  const [activeTab, setActiveTab] = useState<WarRoomTab>("master-deliverables");
  
  // PMG Tasks state
  const [pmgTasks, setPmgTasks] = useState<Task[]>([]);
  useEffect(() => {
    tasksApi.list({}).then(r => setPmgTasks(r.tasks ?? [])).catch(() => {});
  }, []);

  const overdueTasks = useMemo(() => {
    return pmgTasks.filter(t => t.dueDate && isOverdue(t) && t.status !== 'COMPLETE');
  }, [pmgTasks]);

  const thisWeekTasks = useMemo(() => {
    const nextWeek = new Date();
    nextWeek.setDate(nextWeek.getDate() + 7);
    return pmgTasks.filter(t => t.dueDate && !isOverdue(t) && new Date(t.dueDate) <= nextWeek && t.status !== 'COMPLETE');
  }, [pmgTasks]);

  const dueTasksList = useMemo(() => {
    return [...overdueTasks, ...thisWeekTasks].slice(0, 10);
  }, [overdueTasks, thisWeekTasks]);

  const unassignedCount = useMemo(() => pmgTasks.filter(t => !(t.assignees && t.assignees.length > 0)).length, [pmgTasks]);
  const inProgressCount = useMemo(() => pmgTasks.filter(t => t.status === 'IN_PROGRESS').length, [pmgTasks]);
  const completedCount = useMemo(() => pmgTasks.filter(t => t.status === 'COMPLETE').length, [pmgTasks]);

  const latestActivity = useMemo(() => {
    return [...pmgTasks].sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()).slice(0, 5);
  }, [pmgTasks]);

  // Delivery Plan tab: one matrix, horizon chosen here (was 3 separate tabs).
  const [planHorizon, setPlanHorizon] = useState<"90day" | "30day" | "weekly">("90day");
  const [searchQuery, setSearchQuery] = useState("");
  const [masterDetailVendor, setMasterDetailVendor] = useState<any | null>(null);
  const [masterDetailMeta, setMasterDetailMeta] = useState<MasterVendor | null>(null);

  // Projects State
  const [projects, setProjects] = useState<ProjectOverviewItem[]>(() => {
    try {
      const saved = localStorage.getItem("pmg_projects_v3");
      return saved ? JSON.parse(saved) : defaultProjects;
    } catch {
      return defaultProjects;
    }
  });

  const userRole: string = "PM";

  // Save Projects State to Local Cache
  useEffect(() => {
    localStorage.setItem("pmg_projects_v3", JSON.stringify(projects));
  }, [projects]);

  // Fetch Projects from Backend API
  useEffect(() => {
    fetch("/api/pmg/projects", { credentials: "same-origin" })
      .then((res) => res.json())
      .then((data) => {
        if (data.success && Array.isArray(data.projects) && data.projects.length > 0) {
          setProjects(data.projects);
        }
      })
      .catch((err) => console.warn("Using local cache for PMG projects:", err));
  }, []);

  // Create Project Modal State
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newProjectName, setNewProjectName] = useState("");
  const [newProjectOrgCode, setNewProjectOrgCode] = useState("");
  const [newProjectScope, setNewProjectScope] = useState<ScopeState>(fullScopeState);

  // Edit-scope-on-an-existing-project modal state
  const [scopeEditor, setScopeEditor] = useState<{ projectId: string; projectName: string; state: ScopeState } | null>(null);
  const [savingScope, setSavingScope] = useState(false);

  // Cell Editing State
  const [editingCell, setEditingCell] = useState<{ projectId: string; field: keyof ProjectOverviewItem } | null>(null);
  const [editValue, setEditValue] = useState<number>(0);

  // Cell Viewing State for Deliverables Modal
  const [viewingDeliverables, setViewingDeliverables] = useState<{
    projectId: string;
    projectName: string;
    department: string;
    filterType: "all" | "30day" | "90day" | "weekly";
  } | null>(null);
  const [deliverableStatusFilter, setDeliverableStatusFilter] = useState<"All" | "Completed" | "Pending">("All");

  // ── Scrum & Kanban State (Connected to Backend REST API) ──
  const [scrumTasks, setScrumTasks] = useState<ScrumKanbanTask[]>(initialScrumTasks);
  const [selectedScrumProject, setSelectedScrumProject] = useState<string>("All");
  const [scrumDeptFilter, setScrumDeptFilter] = useState<string>("All");

  // Modals for Scrum Task Add/Edit
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<ScrumKanbanTask | null>(null);

  // Task Form Fields
  const [taskTitle, setTaskTitle] = useState("");
  const [taskProjectId, setTaskProjectId] = useState("1002");
  const [taskDepartment, setTaskDepartment] = useState<ScrumKanbanTask["department"]>("Structural");
  const [taskAssignedTo, setTaskAssignedTo] = useState("");
  const [taskDueDate, setTaskDueDate] = useState("");
  const [taskStatus, setTaskStatus] = useState<ScrumKanbanTask["status"]>("TO DO");

  // ── Premortem / Risk Backlog State (Connected to Backend REST API) ──
  const [premortems, setPremortems] = useState<PremortemItem[]>(initialPremortemData);
  const [isPremortemModalOpen, setIsPremortemModalOpen] = useState(false);
  const [editingPremortem, setEditingPremortem] = useState<PremortemItem | null>(null);

  // Premortem Form Fields
  const [riskDescription, setRiskDescription] = useState("");
  const [potentialFailureMode, setPotentialFailureMode] = useState("");
  const [riskSeverity, setRiskSeverity] = useState<"High" | "Medium" | "Low">("Medium");
  const [mitigationPlan, setMitigationPlan] = useState("");
  const [riskOwner, setRiskOwner] = useState("");
  const [riskProjectId, setRiskProjectId] = useState("1002");

  // ── WWW Action Tracker State (Connected to Backend REST API) ──
  const [wwwItems, setWwwItems] = useState<WWWItem[]>(initialWwwSheetData);
  const [isWwwModalOpen, setIsWwwModalOpen] = useState(false);
  const [editingWww, setEditingWww] = useState<WWWItem | null>(null);

  // WWW Form Fields
  const [wwwWhat, setWwwWhat] = useState("");
  const [wwwByWhen, setWwwByWhen] = useState("");
  const [wwwByWho, setWwwByWho] = useState("");
  const [wwwStatus, setWwwStatus] = useState<"Pending" | "In Progress" | "Completed">("Pending");
  const [wwwProjectId, setWwwProjectId] = useState("1002");

  // Owner / lead names recur across risk items and WWW actions - offer the
  // known ones as a searchable list, and let HR type a new one on the fly.
  const ownerOptions = Array.from(
    new Set(
      [
        "PMG Lead",
        "Procurement / PMG",
        "Structural Lead",
        "Mechanical Lead",
        "Electrical Lead",
        "PHE&FF Lead",
        "BIM Lead",
        "Site Civil PM",
        ...premortems.map((p) => p.owner),
        ...wwwItems.map((w) => w.byWho),
      ].filter(Boolean),
    ),
  ).sort();

  // ── Deliverables State (For dynamic target calculations) ──
  const [deliverables, setDeliverables] = useState<any[]>([]);

  // Fetch Scrum Tasks from Backend API
  const fetchScrumTasks = async () => {
    try {
      const res = await fetch("/api/pmg/scrum-tasks", { credentials: "same-origin" });
      const data = await res.json();
      if (data.success && Array.isArray(data.tasks)) {
        setScrumTasks(data.tasks);
      }
    } catch (err) {
      console.warn("Using local state for Scrum tasks:", err);
    }
  };

  // Fetch Premortem Risks from Backend API
  const fetchPremortems = async () => {
    try {
      const res = await fetch("/api/pmg/premortems", { credentials: "same-origin" });
      const data = await res.json();
      if (data.success && Array.isArray(data.premortems) && data.premortems.length > 0) {
        setPremortems(data.premortems);
      }
    } catch (err) {
      console.warn("Using local state for Premortems:", err);
    }
  };

  // Fetch WWW Items from Backend API
  const fetchWwwItems = async () => {
    try {
      const res = await fetch("/api/pmg/www-items", { credentials: "same-origin" });
      const data = await res.json();
      if (data.success && Array.isArray(data.wwwItems) && data.wwwItems.length > 0) {
        setWwwItems(data.wwwItems);
      }
    } catch (err) {
      console.warn("Using local state for WWW Items:", err);
    }
  };

  // Fetch All Deliverables from Backend API
  const fetchDeliverables = async () => {
    try {
      const res = await fetch("/api/pmg/deliverables", { credentials: "same-origin" });
      const data = await res.json();
      if (data.success && Array.isArray(data.deliverables)) {
        setDeliverables(data.deliverables);
      }
    } catch (err) {
      console.warn("Error fetching all deliverables:", err);
    }
  };

  useEffect(() => {
    fetchScrumTasks();
    fetchPremortems();
    fetchWwwItems();
    fetchDeliverables();
  }, []);

  // Auto-Generate 4-Digit Project ID (1001, 1002, 1003...)
  const autoGeneratedProjectId = useMemo(() => {
    let maxId = 1000;
    projects.forEach((p) => {
      const num = parseInt(p.projectId, 10);
      if (!isNaN(num) && num > maxId) {
        maxId = num;
      }
    });
    return String(maxId + 1);
  }, [projects]);

  // Calculate War Room Summary KPI Metrics
  const warRoomStats = useMemo(() => {
    const totalProjectsCount = projects.length;
    const totalDrawingsBaseline = projects.reduce((acc, curr) => acc + curr.totalDrawings, 0);
    const critical30DayTarget = projects.reduce(
      (acc, curr) => acc + Math.ceil(curr.architecture * 0.4 + curr.structural * 0.4 + curr.mechanical * 0.4 + curr.electrical * 0.4 + curr.pheFf * 0.4),
      0
    );
    const activeTasksCount = scrumTasks.filter((t) => t.status !== "DONE").length;

    return { totalProjectsCount, totalDrawingsBaseline, critical30DayTarget, activeTasksCount };
  }, [projects, scrumTasks]);

  // ── Project Overview delivery board (derived, read-only) ──
  // Planned = the PMG baseline on the project record; issued / overdue are
  // counted live from the drawing register (deliverables) exactly as each
  // department marks its rows. No new fetch: reuses projects + deliverables
  // + premortems + wwwItems already loaded above.
  const overviewBoard = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const isIssued = (s: string) => s === "Issued" || s === "Approved";
    const DEPTS: { key: string; label: string; field: keyof ProjectOverviewItem }[] = [
      { key: "Architecture", label: "Architecture", field: "architecture" },
      { key: "Structural", label: "Structural", field: "structural" },
      { key: "Mechanical", label: "Mechanical", field: "mechanical" },
      { key: "Electrical", label: "Electrical", field: "electrical" },
      { key: "PHE&FF", label: "PHE & FF", field: "pheFf" },
    ];

    const rows = projects.map((p) => {
      const projDeliv = deliverables.filter((d) => d.projectId === p.projectId);
      const disciplines = DEPTS.map((dep) => {
        const all = projDeliv.filter((d) => d.department === dep.key);
        const issued = all.filter((d) => isIssued(d.status)).length;
        const overdue = all.filter(
          (d) => !isIssued(d.status) && d.deadline && new Date(d.deadline) < today,
        ).length;
        const planned = Math.max(Number(p[dep.field]) || 0, all.length);
        return { ...dep, planned, issued, overdue, inScope: isDeptInScope(p, dep.key) };
      });
      const plannedTotal = disciplines.reduce((n, d) => n + d.planned, 0) || p.totalDrawings || 0;
      const issuedTotal = disciplines.reduce((n, d) => n + d.issued, 0);
      const overdueTotal = disciplines.reduce((n, d) => n + d.overdue, 0);
      const highRisk = premortems.filter((r) => r.projectId === p.projectId && r.severity === "High").length;
      const pct = plannedTotal > 0 ? Math.round((issuedTotal / plannedTotal) * 100) : 0;
      const health: "delayed" | "risk" | "ok" =
        overdueTotal > 0 ? "delayed" : highRisk > 0 ? "risk" : "ok";
      const nextDl =
        projDeliv
          .filter((d) => !isIssued(d.status) && d.deadline && new Date(d.deadline) >= today)
          .map((d) => d.deadline as string)
          .sort()[0] || null;
      return { projectId: p.projectId, projectName: p.projectName, disciplines, plannedTotal, issuedTotal, overdueTotal, pct, health, nextDl };
    });

    const kpi = {
      activeProjects: projects.length,
      delayed: rows.filter((r) => r.health === "delayed").length,
      atRisk: rows.filter((r) => r.health === "risk").length,
      issued: rows.reduce((n, r) => n + r.issuedTotal, 0),
      planned: rows.reduce((n, r) => n + r.plannedTotal, 0),
      overdue: rows.reduce((n, r) => n + r.overdueTotal, 0),
      highRisk: premortems.filter((r) => r.severity === "High").length,
      openRisks: premortems.length,
    };

    const attention: { kind: "overdue" | "risk" | "action"; title: string; who: string; meta: string }[] = [];
    for (const d of deliverables) {
      if (isIssued(d.status) || !d.deadline) continue;
      const dl = new Date(d.deadline);
      if (isNaN(dl.getTime()) || dl >= today) continue;
      const days = Math.round((today.getTime() - dl.getTime()) / 86400000);
      const proj = projects.find((p) => p.projectId === d.projectId);
      attention.push({
        kind: "overdue",
        title: `${d.drawingNo} ${d.description}`,
        who: `${proj?.projectName ?? d.projectId} · ${d.department}`,
        meta: `${days} day${days === 1 ? "" : "s"} overdue`,
      });
    }
    for (const r of premortems) {
      if (r.severity !== "High") continue;
      const proj = projects.find((p) => p.projectId === r.projectId);
      attention.push({
        kind: "risk",
        title: r.riskDescription,
        who: `${proj?.projectName ?? r.projectId} · owner ${r.owner}`,
        meta: r.targetDate ? `target ${r.targetDate}` : "high severity",
      });
    }
    for (const w of wwwItems) {
      if (w.status === "Completed" || !w.byWhen) continue;
      const bw = new Date(w.byWhen);
      if (isNaN(bw.getTime()) || bw >= today) continue;
      const days = Math.round((today.getTime() - bw.getTime()) / 86400000);
      attention.push({ kind: "action", title: w.what, who: `${w.projectName} · ${w.byWho}`, meta: `action ${days}d late` });
    }
    const rank = { overdue: 0, risk: 1, action: 2 };
    attention.sort((a, b) => rank[a.kind] - rank[b.kind]);

    return { rows, kpi, attention };
  }, [projects, deliverables, premortems, wwwItems]);

  // Create Project Action (PM Only)
  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjectName.trim()) return;

    try {
      const res = await fetch("/api/pmg/projects", { credentials: "same-origin",
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectName: newProjectName.trim(), scope: scopeStateToPayload(newProjectScope) }),
      });
      const data = await res.json();
      if (data.success && data.project) {
        setProjects((prev) => [...prev, data.project]);
      } else {
        const newProject: ProjectOverviewItem = {
          srNo: projects.length + 1,
          projectId: autoGeneratedProjectId,
          projectName: newProjectName.trim(),
          orgCode: newProjectOrgCode.trim().toUpperCase() || "GEN",
          architecture: 0,
          structural: 0,
          mechanical: 0,
          electrical: 0,
          pheFf: 0,
          totalDrawings: 0,
        };
        setProjects((prev) => [...prev, newProject]);
      }
    } catch {
      const newProject: ProjectOverviewItem = {
        srNo: projects.length + 1,
        projectId: autoGeneratedProjectId,
        projectName: newProjectName.trim(),
        orgCode: newProjectOrgCode.trim().toUpperCase() || "GEN",
        architecture: 0,
        structural: 0,
        mechanical: 0,
        electrical: 0,
        pheFf: 0,
        totalDrawings: 0,
      };
      setProjects((prev) => [...prev, newProject]);
    }
    setNewProjectName("");
    setNewProjectOrgCode("");
    setNewProjectScope(fullScopeState());
    setIsCreateModalOpen(false);
  };

  // Open the scope editor for an existing project (loads its current scope).
  const openScopeEditor = async (projectId: string, projectName: string) => {
    const existing = projects.find((p) => p.projectId === projectId);
    setScopeEditor({
      projectId,
      projectName,
      state: existing?.departmentScopes ? scopeRowsToState(existing.departmentScopes) : fullScopeState(),
    });
    try {
      const res = await fetch(`/api/pmg/projects/${projectId}/scope`, { credentials: "same-origin" });
      const data = await res.json();
      if (data.success && Array.isArray(data.scope)) {
        setScopeEditor((cur) => (cur && cur.projectId === projectId ? { ...cur, state: scopeRowsToState(data.scope) } : cur));
      }
    } catch {
      // keep the optimistic state from the project record
    }
  };

  const saveScopeEditor = async () => {
    if (!scopeEditor) return;
    setSavingScope(true);
    try {
      const res = await fetch(`/api/pmg/projects/${scopeEditor.projectId}/scope`, {
        credentials: "same-origin",
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope: scopeStateToPayload(scopeEditor.state) }),
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.scope)) {
        setProjects((prev) =>
          prev.map((p) => (p.projectId === scopeEditor.projectId ? { ...p, departmentScopes: data.scope } : p)),
        );
        setScopeEditor(null);
      }
    } finally {
      setSavingScope(false);
    }
  };

  // Check column edit permission
  const canEditColumn = (field: keyof ProjectOverviewItem) => {
    if (userRole === "PM") return true;
    if (userRole === "Architecture" && field === "architecture") return true;
    if (userRole === "Structural" && field === "structural") return true;
    if (userRole === "Mechanical" && field === "mechanical") return true;
    if (userRole === "Electrical" && field === "electrical") return true;
    if (userRole === "PHE&FF" && field === "pheFf") return true;
    return false;
  };

  // Start Cell Edit
  const startCellEdit = (projectId: string, field: keyof ProjectOverviewItem, currentValue: number) => {
    if (!canEditColumn(field)) return;
    setEditingCell({ projectId, field });
    setEditValue(currentValue);
  };

  // Save Cell Edit
  const saveCellEdit = async () => {
    if (!editingCell) return;

    try {
      await fetch(`/api/pmg/projects/${editingCell.projectId}`, { credentials: "same-origin",
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [editingCell.field]: editValue }),
      });
    } catch (e) {
      console.warn("Backend update failed, updating local state:", e);
    }

    setProjects((prev) =>
      prev.map((p) => {
        if (p.projectId === editingCell.projectId) {
          const updated = { ...p, [editingCell.field]: editValue };
          const totalDrawings =
            (editingCell.field === "architecture" ? editValue : p.architecture) +
            (editingCell.field === "structural" ? editValue : p.structural) +
            (editingCell.field === "mechanical" ? editValue : p.mechanical) +
            (editingCell.field === "electrical" ? editValue : p.electrical) +
            (editingCell.field === "pheFf" ? editValue : p.pheFf);
          return { ...updated, totalDrawings };
        }
        return p;
      })
    );
    setEditingCell(null);
  };

  // ── SCRUM TASK ACTIONS ──

  const openCreateTaskModal = () => {
    setEditingTask(null);
    setTaskTitle("");
    const firstProj = projects[0] || { projectId: "1002", projectName: "CEAT Nagpur" };
    setTaskProjectId(firstProj.projectId);
    setTaskDepartment("Structural");
    setTaskAssignedTo("");
    setTaskDueDate("");
    setTaskStatus("TO DO");
    setIsTaskModalOpen(true);
  };

  const openEditTaskModal = (t: ScrumKanbanTask) => {
    setEditingTask(t);
    setTaskTitle(t.task);
    setTaskProjectId(t.projectId);
    setTaskDepartment(t.department);
    setTaskAssignedTo(t.assignedTo);
    setTaskDueDate(t.dueDate || "");
    setTaskStatus(t.status);
    setIsTaskModalOpen(true);
  };

  const handleSaveScrumTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;

    const matchedProject = projects.find((p) => p.projectId === taskProjectId) || {
      projectId: taskProjectId,
      projectName: "CEAT Nagpur",
    };

    const payload = {
      projectId: matchedProject.projectId,
      projectName: matchedProject.projectName,
      task: taskTitle.trim(),
      department: taskDepartment,
      assignedTo: taskAssignedTo.trim() || "Unassigned",
      dueDate: taskDueDate || "",
      status: taskStatus,
    };

    if (editingTask) {
      try {
        await fetch(`/api/pmg/scrum-tasks/${editingTask.id}`, { credentials: "same-origin",
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      } catch (err) {
        console.warn("Backend update task failed:", err);
      }
      setScrumTasks((prev) =>
        prev.map((t) => (t.id === editingTask.id ? { ...t, ...payload } : t))
      );
    } else {
      try {
        const res = await fetch("/api/pmg/scrum-tasks", { credentials: "same-origin",
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (data.success && data.task) {
          setScrumTasks((prev) => [data.task, ...prev]);
        } else {
          const newTask: ScrumKanbanTask = { id: `T-${Date.now()}`, ...payload };
          setScrumTasks((prev) => [newTask, ...prev]);
        }
      } catch {
        const newTask: ScrumKanbanTask = { id: `T-${Date.now()}`, ...payload };
        setScrumTasks((prev) => [newTask, ...prev]);
      }
    }
    setIsTaskModalOpen(false);
  };

  const handleDeleteScrumTask = async (taskId: string) => {
    if (!confirm("Are you sure you want to delete this task?")) return;

    try {
      await fetch(`/api/pmg/scrum-tasks/${taskId}`, { credentials: "same-origin", method: "DELETE" });
    } catch (err) {
      console.warn("Backend delete task failed:", err);
    }
    setScrumTasks((prev) => prev.filter((t) => t.id !== taskId));
  };

  const moveTaskStatus = async (id: string, newStatus: "TO DO" | "DOING" | "DONE") => {
    try {
      await fetch(`/api/pmg/scrum-tasks/${id}`, { credentials: "same-origin",
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
    } catch (err) {
      console.warn("Backend move status failed:", err);
    }
    setScrumTasks((prev) => prev.map((t) => (t.id === id ? { ...t, status: newStatus } : t)));
  };

  // ── PREMORTEM / RISK ACTIONS ──

  const openCreatePremortemModal = () => {
    setEditingPremortem(null);
    setRiskDescription("");
    setPotentialFailureMode("");
    setRiskSeverity("Medium");
    setMitigationPlan("");
    setRiskOwner("");
    const firstProj = projects[0] || { projectId: "1002", projectName: "CEAT Nagpur" };
    setRiskProjectId(firstProj.projectId);
    setIsPremortemModalOpen(true);
  };

  const openEditPremortemModal = (p: PremortemItem) => {
    setEditingPremortem(p);
    setRiskDescription(p.riskDescription);
    setPotentialFailureMode(p.potentialFailureMode);
    setRiskSeverity(p.severity);
    setMitigationPlan(p.mitigationPlan);
    setRiskOwner(p.owner);
    setRiskProjectId(p.projectId);
    setIsPremortemModalOpen(true);
  };

  const handleSavePremortem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!riskDescription.trim()) return;

    const matchedProject = projects.find((p) => p.projectId === riskProjectId) || {
      projectId: riskProjectId,
      projectName: "CEAT Nagpur",
    };

    const payload = {
      projectId: matchedProject.projectId,
      projectName: matchedProject.projectName,
      riskDescription: riskDescription.trim(),
      potentialFailureMode: potentialFailureMode.trim() || "Potential Delay",
      severity: riskSeverity,
      mitigationPlan: mitigationPlan.trim() || "Standard Monitoring",
      owner: riskOwner.trim() || "PMG Lead",
    };

    if (editingPremortem && editingPremortem.id) {
      try {
        await fetch(`/api/pmg/premortems/${editingPremortem.id}`, { credentials: "same-origin",
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      } catch (err) {
        console.warn("Backend update premortem failed:", err);
      }
      setPremortems((prev) =>
        prev.map((item) => (item.id === editingPremortem.id ? { ...item, ...payload } : item))
      );
    } else {
      try {
        const res = await fetch("/api/pmg/premortems", { credentials: "same-origin",
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (data.success && data.premortem) {
          setPremortems((prev) => [...prev, data.premortem]);
        } else {
          const newItem: PremortemItem = {
            id: `P-${Date.now()}`,
            srNo: premortems.length + 1,
            ...payload,
          };
          setPremortems((prev) => [...prev, newItem]);
        }
      } catch {
        const newItem: PremortemItem = {
          id: `P-${Date.now()}`,
          srNo: premortems.length + 1,
          ...payload,
        };
        setPremortems((prev) => [...prev, newItem]);
      }
    }
    setIsPremortemModalOpen(false);
  };

  const handleDeletePremortem = async (id?: string) => {
    if (!id) return;
    if (!confirm("Are you sure you want to delete this risk item?")) return;

    try {
      await fetch(`/api/pmg/premortems/${id}`, { credentials: "same-origin", method: "DELETE" });
    } catch (err) {
      console.warn("Backend delete premortem failed:", err);
    }
    setPremortems((prev) => prev.filter((p) => p.id !== id));
  };

  // ── WWW ACTION TRACKER ACTIONS ──

  const openCreateWwwModal = () => {
    setEditingWww(null);
    setWwwWhat("");
    setWwwByWhen("");
    setWwwByWho("");
    setWwwStatus("Pending");
    const firstProj = projects[0] || { projectId: "1002", projectName: "CEAT Nagpur" };
    setWwwProjectId(firstProj.projectId);
    setIsWwwModalOpen(true);
  };

  const openEditWwwModal = (w: WWWItem) => {
    setEditingWww(w);
    setWwwWhat(w.what);
    setWwwByWhen(w.byWhen);
    setWwwByWho(w.byWho);
    setWwwStatus(w.status);
    setWwwProjectId(w.projectId);
    setIsWwwModalOpen(true);
  };

  const handleSaveWww = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wwwWhat.trim()) return;

    const matchedProject = projects.find((p) => p.projectId === wwwProjectId) || {
      projectId: wwwProjectId,
      projectName: "CEAT Nagpur",
    };

    const payload = {
      projectId: matchedProject.projectId,
      projectName: matchedProject.projectName,
      what: wwwWhat.trim(),
      byWhen: wwwByWhen || "",
      byWho: wwwByWho.trim() || "Unassigned",
      status: wwwStatus,
    };

    if (editingWww && editingWww.id) {
      try {
        await fetch(`/api/pmg/www-items/${editingWww.id}`, { credentials: "same-origin",
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      } catch (err) {
        console.warn("Backend update WWW item failed:", err);
      }
      setWwwItems((prev) =>
        prev.map((item) => (item.id === editingWww.id ? { ...item, ...payload } : item))
      );
    } else {
      try {
        const res = await fetch("/api/pmg/www-items", { credentials: "same-origin",
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (data.success && data.wwwItem) {
          setWwwItems((prev) => [...prev, data.wwwItem]);
        } else {
          const newItem: WWWItem = {
            id: `W-${Date.now()}`,
            srNo: wwwItems.length + 1,
            ...payload,
          };
          setWwwItems((prev) => [...prev, newItem]);
        }
      } catch {
        const newItem: WWWItem = {
          id: `W-${Date.now()}`,
          srNo: wwwItems.length + 1,
          ...payload,
        };
        setWwwItems((prev) => [...prev, newItem]);
      }
    }
    setIsWwwModalOpen(false);
  };

  const handleDeleteWww = async (id?: string) => {
    if (!id) return;
    if (!confirm("Are you sure you want to delete this action item?")) return;

    try {
      await fetch(`/api/pmg/www-items/${id}`, { credentials: "same-origin", method: "DELETE" });
    } catch (err) {
      console.warn("Backend delete WWW item failed:", err);
    }
    setWwwItems((prev) => prev.filter((w) => w.id !== id));
  };

  const openMasterVendorView = (master: MasterVendor) => {
    setMasterDetailVendor(master.rawRegistration);
    setMasterDetailMeta(master);
  };

  const closeMasterVendorView = () => {
    setMasterDetailVendor(null);
    setMasterDetailMeta(null);
  };

  const renderActions = (vendor: MasterVendor) => (
    <div className="flex justify-end gap-2">
      {vendor.rawRegistration && (
        <button
          onClick={() => openMasterVendorView(vendor)}
          className="p-1.5 text-primary hover:bg-muted rounded transition-colors"
          title="View Form"
        >
          <Eye className="w-4 h-4" />
        </button>
      )}
    </div>
  );

  // ── GENERATE DYNAMIC WEEKLY REPORT PPT ──
  const getMonThuWeekRange = (d = new Date()) => {
  const mon = new Date(d);
  const diffToMon = d.getDay() === 0 ? -6 : 1 - d.getDay();
  mon.setDate(d.getDate() + diffToMon);
  const thu = new Date(mon);
  thu.setDate(mon.getDate() + 3);
  const formatDate = (date: Date) => {
    return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
  };
  return `Week (${formatDate(mon)} - ${formatDate(thu)}, Mon-Thu)`;
};

const generatePresentation = async () => {
    try {
      const weekRange = getMonThuWeekRange();
    let weeklyUpdates: any[] = [];
    let deliveryRemarks: any[] = [];
    try {
      const res = await fetch('/api/pmg/weekly-updates?weekIdentifier=' + encodeURIComponent(weekRange));
      const data = await res.json();
      if (data.success && Array.isArray(data.updates)) {
        weeklyUpdates = data.updates;
      }
    } catch (err) {
      console.warn("Error fetching weekly updates for PPT:", err);
    }
    try {
      const res = await fetch('/api/pmg/delivery-remarks?weekIdentifier=' + encodeURIComponent(weekRange));
      const data = await res.json();
      if (data.success && Array.isArray(data.remarks)) {
        deliveryRemarks = data.remarks;
      }
    } catch (err) {
      console.warn("Error fetching delivery remarks for PPT:", err);
    }

    const pptx = new pptxgen();
      
      // Set to 16:9 widescreen layout
      pptx.layout = "LAYOUT_16x9";

      // ── SLIDE 1: COVER SLIDE (use branded image-19.png) ──
      const slide1 = pptx.addSlide();
      slide1.addImage({ path: coverSlideImage, x: 0, y: 0, w: 10, h: 5.625 });

      // Shared decoration helper
      const addHeaderDecorations = (slide: any, pageNoStr: string) => {
        // Top left COMPANY logo (image-1.png)
        slide.addImage({ path: companyLogoImage, x: 0.3, y: 0.15, w: 1.4, h: 0.55 });

        // Top right accent block
        slide.addShape(pptx.ShapeType.rect, { x: 9.3, y: 0, w: 0.7, h: 0.7, fill: { color: "010073" } });

        // Bottom right slide number
        slide.addText(pageNoStr, { x: 9.2, y: 5.2, w: 0.4, h: 0.3, fontFace: "Montserrat", fontSize: 10, color: "4A5568", align: "right" });
      };

      // Helper to format text with line breaks as separate text objects to prevent overlap
      const formatMultiLineText = (text: string, fontSize: number, color: string, bold: boolean = false) => {
        const lines = text.split("\n");
        return lines.map((line, idx) => ({
          text: line,
          options: {
            breakLine: idx < lines.length - 1,
            fontFace: "Outfit",
            fontSize: fontSize,
            color: color,
            bold: bold
          }
        }));
      };

      // ── SLIDE 2: OVERVIEW SLIDE ──
      const slide2 = pptx.addSlide();
      addHeaderDecorations(slide2, "2");
      slide2.addText("Overview", { x: 2.0, y: 0.4, w: 6.0, h: 0.5, fontFace: "Outfit", fontSize: 24, color: "010073", bold: true, align: "center" });
      
      const overviewText = "This weekly presentation aims to provide a concise update on project progress, financial performance, resource status, business development activities, key challenges, and improvement initiatives to support timely decision-making and effective project governance for the firm.";
      slide2.addText(overviewText, { x: 1.0, y: 1.6, w: 8.0, h: 2.8, fontFace: "Outfit", fontSize: 18, color: "010073", align: "center" });

      // ── SLIDE 3: AGENDA SLIDE ──
      const slide3 = pptx.addSlide();
      addHeaderDecorations(slide3, "2"); // Matches footer "2" from reference mockup
      slide3.addText("Agenda", { x: 2.0, y: 0.4, w: 6.0, h: 0.5, fontFace: "Outfit", fontSize: 24, color: "010073", bold: true, align: "center" });
      
      const agendaItems = [
        "1. Project progress",
        "2. Open order book status",
        "3. Billing & collection status",
        "4. BD Status",
        "5. Project-wise Travel Cost",
        "6. Recruitment Tracker",
        "7. Artificial intelligence",
        "8. Exports"
      ];
      const agendaTextObjects = formatMultiLineText(agendaItems.join("\n"), 16, "010073", true);
      slide3.addText(agendaTextObjects, { x: 1.5, y: 1.3, w: 7.0, h: 3.8 });

      // ── SLIDE 4: PROJECT PROGRESS SUMMARY TABLE ──
      const slide4 = pptx.addSlide();
      addHeaderDecorations(slide4, "3");
      slide4.addText("Project progress", { x: 2.0, y: 0.4, w: 6.0, h: 0.5, fontFace: "Outfit", fontSize: 24, color: "010073", bold: true, align: "center" });

      // Helper to compute overall progress dynamically based on completed deliverables
      const getProgressStats = (projId: string, defaultVal: string) => {
        const total = deliverables.filter(d => d.projectId === projId).length;
        if (total === 0) return defaultVal;
        const completed = deliverables.filter(d => d.projectId === projId && d.status === "Approved").length;
        return `${Math.round((completed / total) * 100)}%`;
      };

      // Helper to compute project status dynamically
      const getProjectStatus = (projId: string, projectName: string) => {
        if (projectName.toLowerCase().includes("guyana")) return "On Hold";
        const projD = deliverables.filter(d => d.projectId === projId);
        if (projD.length === 0) {
          if (projId === "1008") return "Delayed";
          return "On Track";
        }
        const overdue = projD.filter(d => {
          if (d.status === "Approved") return false;
          if (!d.deadline) return false;
          return new Date(d.deadline) < new Date();
        });
        if (overdue.length > 0) return "Delayed";
        const completed = projD.filter(d => d.status === "Approved").length;
        if (completed === projD.length && projD.length > 0) return "Completed";
        return "On Track";
      };

      // Helper to generate dynamic remarks for the project progress table
      const getProjectRemarks = (projId: string, projectName: string, deliveryRemarks: any[] = []) => {
        const deliveryRemarkObj = deliveryRemarks.find((r: any) => r.projectId === projId);
        if (deliveryRemarkObj && deliveryRemarkObj.remark && deliveryRemarkObj.remark.trim()) {
          return deliveryRemarkObj.remark.split(/\r?\n/).map((line: string) => {
            if (!line.trim()) return "";
            return line.trim().startsWith("•") || line.trim().startsWith("-") || line.trim().startsWith("*")
              ? line.trim()
              : `• ${line.trim()}`;
          }).filter(Boolean).join("\n");
        }
        if (projectName.toLowerCase().includes("guyana")) {
          return "• Overall project is put on hold pending statutory clearances.";
        }
        const projD = deliverables.filter(d => d.projectId === projId);
        if (projD.length === 0) {
          // Dynamic baselines for default seed projects
          if (projId === "1002") return "• Overall project is delayed, MEP work is in progress. Target to complete by July end.";
          if (projId === "1007") return "• MEP work to be started on priority.\n• Site visit for MEP (Fire fighting) is completed.";
          if (projId === "1006") return "• Shared RFI and waiting for response from client.\n• Site visit rescheduled on 17th July'26.";
          if (projId === "1008") return "• Work confirmed in December, PO yet to receive.\n• Tender submitted.";
          return "• Project initialized. Engineering baseline setup active.";
        }
        
        const overdue = projD.filter(d => {
          if (d.status === "Approved") return false;
          if (!d.deadline) return false;
          return new Date(d.deadline) < new Date();
        });
        
        if (overdue.length > 0) {
          const list = overdue.slice(0, 2).map(d => d.drawingNo).join(", ");
          return `• Delayed: ${overdue.length} drawings are overdue (${list}${overdue.length > 2 ? `, +${overdue.length - 2} more` : ""}).`;
        }
        
        const completed = projD.filter(d => d.status === "Approved").length;
        if (completed === projD.length && projD.length > 0) {
          return "• 100% of baseline deliverables have been approved and completed.";
        }
        
        const activeTasks = scrumTasks.filter(t => t.projectId === projId && t.status !== "DONE");
        if (activeTasks.length > 0) {
          return `• Active sprint tracking: ${activeTasks.length} tasks in progress on Weekly Scrum.`;
        }
        
        return "• All deliverables are on schedule. No critical issues reported.";
      };

      // Header row
      const tableRows: any[] = [
        [
          { text: "Sr.No", options: { bold: true, fill: "010073", color: "FFFFFF" } },
          { text: "Project", options: { bold: true, fill: "010073", color: "FFFFFF" } },
          { text: "Overall Progress", options: { bold: true, fill: "010073", color: "FFFFFF", align: "center" } },
          { text: "Status", options: { bold: true, fill: "010073", color: "FFFFFF" } },
          { text: "Remarks", options: { bold: true, fill: "010073", color: "FFFFFF" } }
        ]
      ];

      // Add dynamic rows for all projects from DB
      projects.forEach((proj, idx) => {
        const srNo = `${idx + 1}.`;
        const overallProgress = getProgressStats(proj.projectId, proj.projectId === "1002" ? "88%" : proj.projectId === "1007" ? "28%" : proj.projectId === "1006" ? "20%" : proj.projectId === "1008" ? "6%" : "-");
        const status = getProjectStatus(proj.projectId, proj.projectName);
        const remarks = getProjectRemarks(proj.projectId, proj.projectName, deliveryRemarks);
        tableRows.push([srNo, proj.projectName, overallProgress, status, remarks]);
      });

      slide4.addTable(tableRows as any, {
        x: 0.5,
        y: 1.2,
        w: 9.0,
        h: 3.8,
        colW: [0.6, 2.4, 1.3, 1.2, 3.5],
        border: { type: "solid", color: "CBD5E1", width: 1 },
        fontFace: "Outfit",
        fontSize: 10,
        valign: "middle"
      } as any);

      // ── SLIDES 5+: DETAILED LIVE PROJECTS ──
      // Helper to extract dynamic current status text from Scrum tasks in DOING/DONE
      const getDynamicCurrentStatus = (projId: string, defaultText: string) => {
        const active = scrumTasks.filter(t => t.projectId === projId && (t.status === "DOING" || t.status === "DONE"));
        if (active.length === 0) return defaultText;
        
        const groups: Record<string, string[]> = {};
        active.forEach(t => {
          if (!groups[t.department]) groups[t.department] = [];
          groups[t.department].push(t.task);
        });
        
        const lines: string[] = [];
        Object.entries(groups).forEach(([dept, tasks]) => {
          lines.push(`${dept}:-`);
          tasks.forEach(t => lines.push(`• ${t}`));
        });
        return lines.join("\n");
      };

      // Helper to extract dynamic upcoming sprint tasks from Scrum tasks in TO DO
      const getDynamicUpcoming = (projId: string, defaultText: string) => {
        const todo = scrumTasks.filter(t => t.projectId === projId && t.status === "TO DO");
        if (todo.length === 0) return defaultText;
        
        const groups: Record<string, string[]> = {};
        todo.forEach(t => {
          if (!groups[t.department]) groups[t.department] = [];
          groups[t.department].push(t.task);
        });
        
        const lines: string[] = [];
        Object.entries(groups).forEach(([dept, tasks]) => {
          lines.push(`${dept}:-`);
          tasks.forEach(t => lines.push(`• ${t}`));
        });
        return lines.join("\n");
      };

      // Helper to extract dynamic blockages from overdue deliverables
      const getDynamicBlockage = (projId: string, defaultText: string) => {
        const overdue = deliverables.filter(d => {
          if (d.projectId !== projId) return false;
          if (d.status === "Approved") return false;
          if (!d.deadline) return false;
          return new Date(d.deadline) < new Date();
        });
        if (overdue.length === 0) return defaultText;
        
        return overdue.map(d => `• Overdue drawing ${d.drawingNo}: ${d.description} (Deadline: ${d.deadline})`).join("\n");
      };

      // Loop through all database projects that have drawings or are seed projects
      projects.forEach((proj) => {
        const isSeedProject = ["1002", "1007", "1006", "1008"].includes(proj.projectId);
        const projD = deliverables.filter(d => d.projectId === proj.projectId);
        if (projD.length === 0 && !isSeedProject) return; // Skip projects with no data and not a seed project

        const slide = pptx.addSlide();
        addHeaderDecorations(slide, "3");
        slide.addText("Project progress", { x: 2.0, y: 0.4, w: 6.0, h: 0.5, fontFace: "Outfit", fontSize: 24, color: "010073", bold: true, align: "center" });

        // Calculate department stats dynamically
        const getDeptStats = (deptName: string) => {
          let filterDepts = [deptName];
          if (deptName === "Mechanical") {
            filterDepts = ["Mechanical", "PHE&FF"];
          }
          const totalD = deliverables.filter(d => d.projectId === proj.projectId && filterDepts.includes(d.department));
          const totalCount = totalD.length;
          const completedCount = totalD.filter(d => d.status === "Approved").length;
          return { total: totalCount, completed: completedCount };
        };

        const arch = getDeptStats("Architecture");
        const struct = getDeptStats("Structural");
        const mech = getDeptStats("Mechanical");
        const elec = getDeptStats("Electrical");

        // Use either 100% database values or 100% template fallbacks, never mix the two.
        const hasDbData = (arch.total + struct.total + mech.total + elec.total) > 0;

        let dArchTotal = 0;
        let dArchDone = 0;
        let dStructTotal = 0;
        let dStructDone = 0;
        let dMechTotal = 0;
        let dMechDone = 0;
        let dElecTotal = 0;
        let dElecDone = 0;

        if (hasDbData) {
          dArchTotal = arch.total;
          dArchDone = arch.completed;
          dStructTotal = struct.total;
          dStructDone = struct.completed;
          dMechTotal = mech.total;
          dMechDone = mech.completed;
          dElecTotal = elec.total;
          dElecDone = elec.completed;
        } else if (isSeedProject) {
          if (proj.projectId === "1002") { // CEAT Nagpur
            dArchTotal = 51; dArchDone = 51;
            dStructTotal = 174; dStructDone = 151;
            dMechTotal = 138; dMechDone = 117;
            dElecTotal = 74; dElecDone = 61;
          } else if (proj.projectId === "1007") { // M&M Nagpur
            dArchTotal = 20; dArchDone = 5;
            dStructTotal = 40; dStructDone = 12;
            dMechTotal = 30; dMechDone = 8;
            dElecTotal = 25; dElecDone = 7;
          } else if (proj.projectId === "1006") { // M&M Chakan
            dArchTotal = 15; dArchDone = 3;
            dStructTotal = 30; dStructDone = 6;
            dMechTotal = 25; dMechDone = 5;
            dElecTotal = 20; dElecDone = 4;
          } else if (proj.projectId === "1008") { // Prologis KV
            dArchTotal = 10; dArchDone = 1;
            dStructTotal = 20; dStructDone = 1;
            dMechTotal = 15; dMechDone = 0;
            dElecTotal = 10; dElecDone = 0;
          }
        }

        const archPct = dArchTotal > 0 ? Math.round((dArchDone / dArchTotal) * 100) : 100;
        const structPct = dStructTotal > 0 ? Math.round((dStructDone / dStructTotal) * 100) : 86;
        const mechPct = dMechTotal > 0 ? Math.round((dMechDone / dMechTotal) * 100) : 85;
        const elecPct = dElecTotal > 0 ? Math.round((dElecDone / dElecTotal) * 100) : 82;

        const totalD = dArchTotal + dStructTotal + dMechTotal + dElecTotal;
        const totalDone = dArchDone + dStructDone + dMechDone + dElecDone;
        const overallPct = totalD > 0 ? Math.round((totalDone / totalD) * 100) : 88;

        const detailRows = [
          [
            { text: proj.projectName, options: { bold: true, fill: "010073", color: "FFFFFF", colspan: 5, align: "center" } }
          ],
          [
            { text: "Description", options: { bold: true, fill: "010073", color: "FFFFFF" } },
            { text: "Architectural", options: { bold: true, fill: "010073", color: "FFFFFF", align: "center" } },
            { text: "Structural", options: { bold: true, fill: "010073", color: "FFFFFF", align: "center" } },
            { text: "Mechanical Instrumentation & ELVS", options: { bold: true, fill: "010073", color: "FFFFFF", align: "center" } },
            { text: "Electrical", options: { bold: true, fill: "010073", color: "FFFFFF", align: "center" } }
          ],
          ["Total deliverables", String(dArchTotal), String(dStructTotal), String(dMechTotal), String(dElecTotal)],
          ["Submitted", String(dArchDone), String(dStructDone), String(dMechDone), String(dElecDone)],
          ["% Progress", `${archPct}%`, `${structPct}%`, `${mechPct}%`, `${elecPct}%`],
          [
            { text: "Total Progress (%)", options: { bold: true } },
            { text: `${overallPct}%`, options: { bold: true, colspan: 4, align: "center" } }
          ]
        ];

        slide.addTable(detailRows as any, {
          x: 0.5,
          y: 1.1,
          w: 9.0,
          h: 2.2,
          colW: [2.5, 1.4, 1.4, 2.3, 1.4],
          border: { type: "solid", color: "CBD5E1", width: 1 },
          fontFace: "Outfit",
          fontSize: 10,
          valign: "middle"
        } as any);

        // Seed project base texts
        const baseStatus = proj.projectId === "1002" ? "CEAT Nagpur plan on Revit - In progress. BOQ of pipe and valve to be shared with client." :
                           proj.projectId === "1007" ? "Production Area layout finalized. Structural foundations layout approved and issued." :
                           proj.projectId === "1006" ? "Electrical substation SLD under review. Mechanical piping coordinates shared." :
                           "Engineering baseline setup in progress.";
        const baseUpcoming = proj.projectId === "1002" ? "Piping layout to be submitted and preparation of Isometric. Vendor document review." :
                             proj.projectId === "1007" ? "Civil footings casting inspection. Issue SLD for HOD approval." :
                             proj.projectId === "1006" ? "Conduct site clash-detection review." :
                             "Align on next week discipline deliverables schedule.";
        const baseBlockage = proj.projectId === "1002" ? "Final MEP GFC to be released - Delay in response from AiX. Chemical dosing and suppression system design need to be closed." :
                             proj.projectId === "1007" ? "Client approval on chiller locations pending." :
                             proj.projectId === "1006" ? "Space clash between chiller piping and main truss." :
                             "No critical blockages reported.";

        // Group and accumulate HOD updates for this project
        const projUpdates = weeklyUpdates.filter((u: any) => u.projectId === proj.projectId);
        let statusText = "";
        let upcomingText = "";

        if (projUpdates.length > 0) {
          const statusLines: string[] = [];
          const upcomingLines: string[] = [];
          const deptOrder = [
            { key: "Architecture", label: "Architectural" },
            { key: "Structural", label: "Structural" },
            { key: "Mechanical", label: "Mechanical" },
            { key: "Electrical", label: "Electrical" },
            { key: "PHE&FF", label: "PHE & FF" }
          ];

          deptOrder.forEach(dept => {
            const update = projUpdates.find((u: any) => u.department === dept.key);
            if (update && update.currentStatus && update.currentStatus.trim()) {
              statusLines.push(`${dept.label}:-`);
              update.currentStatus.split(/\r?\n/).forEach((line: string) => {
                if (line.trim()) {
                  const cleanedLine = line.trim().startsWith("•") || line.trim().startsWith("-") || line.trim().startsWith("*")
                    ? line.trim().substring(1).trim()
                    : line.trim();
                  statusLines.push(`• ${cleanedLine}`);
                }
              });
            }

            if (update && update.upcomingPlan && update.upcomingPlan.trim()) {
              upcomingLines.push(`${dept.label}:-`);
              update.upcomingPlan.split(/\r?\n/).forEach((line: string) => {
                if (line.trim()) {
                  const cleanedLine = line.trim().startsWith("•") || line.trim().startsWith("-") || line.trim().startsWith("*")
                    ? line.trim().substring(1).trim()
                    : line.trim();
                  upcomingLines.push(`• ${cleanedLine}`);
                }
              });
            }
          });

          statusText = statusLines.join("\n");
          upcomingText = upcomingLines.join("\n");
        }

        if (!statusText) {
          statusText = getDynamicCurrentStatus(proj.projectId, baseStatus);
        }
        if (!upcomingText) {
          upcomingText = getDynamicUpcoming(proj.projectId, baseUpcoming);
        }
        const blockageText = getDynamicBlockage(proj.projectId, baseBlockage);

        // Bottom text columns layout
        slide.addText("Current Status:", { x: 0.5, y: 3.45, w: 4.2, h: 0.25, fontFace: "Outfit", fontSize: 12, color: "010073", bold: true });
        const statusObjects = formatMultiLineText(statusText, 10, "334155", false);
        slide.addText(statusObjects, { x: 0.5, y: 3.75, w: 4.2, h: 0.7 });

        slide.addText("Upcoming week:", { x: 0.5, y: 4.5, w: 4.2, h: 0.25, fontFace: "Outfit", fontSize: 12, color: "010073", bold: true });
        const upcomingObjects = formatMultiLineText(upcomingText, 10, "334155", false);
        slide.addText(upcomingObjects, { x: 0.5, y: 4.8, w: 4.2, h: 0.6 });

        slide.addText("Blockage:", { x: 5.0, y: 3.45, w: 4.5, h: 0.25, fontFace: "Outfit", fontSize: 12, color: "010073", bold: true });
        const formattedBlockageText = blockageText.split("\n").map(line => line.trim().startsWith("•") ? line : `• ${line}`).join("\n");
        const blockageObjects = formatMultiLineText(formattedBlockageText, 10, "334155", false);
        slide.addText(blockageObjects, { x: 5.0, y: 3.75, w: 4.5, h: 1.6 });
      });

      pptx.writeFile({ fileName: `COMPANY_Weekly_Project_Progress_${new Date().toISOString().split("T")[0]}.pptx` });
    } catch (err) {
      console.error("Error generating presentation:", err);
      alert("Error generating PPT presentation. Check console for details.");
    }
  };

  const filteredScrumTasks = useMemo(() => {
    return scrumTasks.filter((t) => selectedScrumProject === "All" || t.projectName === selectedScrumProject);
  }, [scrumTasks, selectedScrumProject]);

  return (
    <div className="min-h-screen bg-muted flex flex-col font-sans selection:bg-primary selection:text-primary-foreground">
      {/* ── PMG PROJECT WAR ROOM HEADER ── */}
      <header className="sticky top-0 z-40 bg-card border-b border-border px-6 py-4 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 bg-primary/5 rounded-field flex items-center justify-center border border-primary/15">
            <Building2 className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h1 className="text-page-title text-foreground">PMG Project War Room</h1>
            <p className="text-caption text-muted-foreground mt-0.5">Project management &amp; governance</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={generatePresentation}
            title="Generate Weekly PPT Presentation of Project Status"
          >
            <Presentation className="w-4 h-4" />
            <span className="hidden sm:inline">Generate PPT</span>
          </Button>
          <Button size="sm" onClick={() => setIsCreateModalOpen(true)}>
            <Plus className="w-4 h-4" />
            <span>New project</span>
          </Button>
        </div>
      </header>

      {/* ── WAR ROOM NAVIGATION SUB-BAR ── */}
      <div className="bg-card border-b border-border sticky top-[72px] z-30 overflow-x-auto">
        <div className="max-w-[1600px] mx-auto px-6 flex items-center gap-1">
          {[
            { id: "overview", label: "Project Overview", icon: Layers },
            { id: "planning", label: "Delivery Plan", icon: Calendar },
            { id: "scrum", label: "Weekly Scrum", icon: Kanban },
            { id: "www", label: "WWW Sheet", icon: FileCheck },
            { id: "billing-collection", label: "Billing & Collection", icon: BarChart3 },
            { id: "premortem", label: "Backlog & Premortem", icon: AlertTriangle },
            { id: "vendor-master", label: "Vendor Master Data", icon: UserCheck },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as WarRoomTab)}
                className={`flex items-center gap-2 px-3 py-3.5 text-label border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? "border-primary text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? "text-primary" : "text-muted-foreground/70"}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ── WAR ROOM MAIN CONTENT AREA ── */}
      <main className="flex-1 overflow-x-hidden px-4 sm:px-6 lg:px-8 py-8">
        <div className="max-w-[1600px] mx-auto space-y-6">

          {/* PMG Tasks Overview Section */}
          <div className="grid grid-cols-3 gap-4 mb-6">
            <div className="bg-card rounded-xl border border-border p-5 flex items-center gap-4 hover:border-orange-500/30 transition-colors">
              <div className="w-12 h-12 rounded-xl bg-orange-500/10 flex items-center justify-center shrink-0">
                <Users className="w-6 h-6 text-orange-500" />
              </div>
              <div>
                <div className="text-sm text-muted-foreground font-medium">Unassigned</div>
                <div className="text-3xl font-bold text-foreground leading-tight">{unassignedCount}</div>
                <div className="text-xs text-muted-foreground mt-0.5">tasks</div>
              </div>
            </div>
            <div className="bg-card rounded-xl border border-border p-5 flex items-center gap-4 hover:border-blue-500/30 transition-colors">
              <div className="w-12 h-12 rounded-xl bg-blue-500/10 flex items-center justify-center shrink-0">
                <Clock8 className="w-6 h-6 text-blue-500" />
              </div>
              <div>
                <div className="text-sm text-muted-foreground font-medium">In Progress</div>
                <div className="text-3xl font-bold text-foreground leading-tight">{inProgressCount}</div>
                <div className="text-xs text-muted-foreground mt-0.5">tasks</div>
              </div>
            </div>
            <div className="bg-card rounded-xl border border-border p-5 flex items-center gap-4 hover:border-emerald-500/30 transition-colors">
              <div className="w-12 h-12 rounded-xl bg-emerald-500/10 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-6 h-6 text-emerald-500" />
              </div>
              <div>
                <div className="text-sm text-muted-foreground font-medium">Completed</div>
                <div className="text-3xl font-bold text-foreground leading-tight">{completedCount}</div>
                <div className="text-xs text-muted-foreground mt-0.5">tasks</div>
              </div>
            </div>
          </div>

          <div className="flex flex-col lg:flex-row gap-6 mb-8">
            <div className="lg:w-[70%]">
              <Card className="p-5 h-full flex flex-col">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-semibold text-lg flex items-center gap-2">
                    <Clock className="w-5 h-5 text-muted-foreground" />
                    Tasks Due This Week or Overdue
                  </h3>
                  <Badge variant="secondary">{dueTasksList.length} Tasks</Badge>
                </div>
                <div className="flex-1 overflow-y-auto min-h-[300px] pr-2 space-y-3">
                  {dueTasksList.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-full text-muted-foreground py-10">
                      <CheckCircle2 className="w-10 h-10 mb-2 opacity-20" />
                      <p>All caught up!</p>
                    </div>
                  ) : (
                    dueTasksList.map(task => {
                      const overdue = task.dueDate ? isOverdue(task) : false;
                      const statusMeta = STATUS_META[task.status] || STATUS_META.TO_DO;
                      const StatusIcon = statusMeta.icon;
                      return (
                        <div key={task.id} className="flex items-center gap-4 p-3 rounded-lg border border-border bg-background hover:border-primary/30 transition-colors">
                          <div className="flex-shrink-0 w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center border border-primary/20 text-primary font-medium">
                            {(task.assignees && task.assignees[0]?.employeeId) ? initials((task.assignees && task.assignees[0]?.employeeId)) : '?'}
                          </div>
                          <div className="flex-1 min-w-0">
                            <h4 className="text-sm font-medium text-foreground truncate">{task.title}</h4>
                            <div className="flex items-center gap-3 mt-1 text-xs">
                              {task.dueDate && (
                                <span className={`flex items-center gap-1 ${overdue ? 'text-destructive font-medium' : 'text-muted-foreground'}`}>
                                  <Calendar className="w-3 h-3" />
                                  {relativeDue(task.dueDate)?.label}
                                </span>
                              )}
                              {task.priority && (
                                <span className={`flex items-center gap-1 ${PRIORITY_META[task.priority]?.flagColor || ''}`}>
                                  <AlertTriangle className="w-3 h-3" />
                                  {PRIORITY_META[task.priority]?.label || task.priority}
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="flex-shrink-0">
                            <Badge variant="outline" className={`${statusMeta.bg} bg-background`}>
                              <StatusIcon className="w-3 h-3 mr-1" />
                              {statusMeta.label}
                            </Badge>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </Card>
            </div>

            <div className="lg:w-[30%]">
              <Card className="p-5 h-full flex flex-col">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-semibold text-lg flex items-center gap-2">
                    <Radio className="w-5 h-5 text-muted-foreground" />
                    Latest Activity
                  </h3>
                </div>
                <div className="flex-1 overflow-y-auto min-h-[300px] pr-2 space-y-4">
                  {latestActivity.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-full text-muted-foreground py-10">
                      <p>No activity yet</p>
                    </div>
                  ) : (
                    latestActivity.map(task => {
                      const statusMeta = STATUS_META[task.status] || STATUS_META.TO_DO;
                      const StatusIcon = statusMeta.icon;
                      return (
                        <div key={task.id} className="relative pl-6 pb-4 border-l border-border last:border-0 last:pb-0">
                          <div className="absolute -left-1.5 top-0 w-3 h-3 rounded-full border-2 border-background bg-primary"></div>
                          <div className="text-xs text-muted-foreground mb-1">
                            {new Date(task.updated_at).toLocaleDateString()}
                          </div>
                          <div className="text-sm font-medium text-foreground line-clamp-2">
                            {task.title}
                          </div>
                          <div className="flex items-center gap-2 mt-2">
                            <StatusIcon className={`w-3.5 h-3.5 ${statusMeta.bg}`} />
                            <span className="text-xs text-muted-foreground">{statusMeta.label}</span>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </Card>
            </div>
          </div>

          {/* 1. PROJECT OVERVIEW */}
          {activeTab === "master-deliverables" && (
              <MasterDeliverablesList />
            )}

            {activeTab === "overview" && (
            <div className="space-y-5">
              {/* KPI row */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-card border border-border rounded-card p-4">
                  <div className="text-overline text-muted-foreground">Active projects</div>
                  <div className="text-metric mt-1.5 tabular">{overviewBoard.kpi.activeProjects}</div>
                  <div className="text-caption text-muted-foreground mt-1.5">
                    {overviewBoard.kpi.delayed} delayed, {overviewBoard.kpi.atRisk} at risk
                  </div>
                </div>
                <div className="bg-card border border-border rounded-card p-4">
                  <div className="text-overline text-muted-foreground">Drawings issued</div>
                  <div className="text-metric mt-1.5 tabular">
                    {overviewBoard.kpi.issued}
                    <span className="text-body text-muted-foreground font-normal"> / {overviewBoard.kpi.planned}</span>
                  </div>
                  <div className="mt-1.5">
                    <Badge variant="success">
                      {overviewBoard.kpi.planned > 0 ? Math.round((overviewBoard.kpi.issued / overviewBoard.kpi.planned) * 100) : 0}% complete
                    </Badge>
                  </div>
                </div>
                <div className="bg-card border border-border rounded-card p-4">
                  <div className="text-overline text-muted-foreground">Overdue drawings</div>
                  <div className="text-metric mt-1.5 tabular">{overviewBoard.kpi.overdue}</div>
                  <div className="mt-1.5">
                    {overviewBoard.kpi.overdue > 0
                      ? <Badge variant="critical">needs PMG push</Badge>
                      : <Badge variant="secondary">all clear</Badge>}
                  </div>
                </div>
                <div className="bg-card border border-border rounded-card p-4">
                  <div className="text-overline text-muted-foreground">Open risks</div>
                  <div className="text-metric mt-1.5 tabular">{overviewBoard.kpi.openRisks}</div>
                  <div className="mt-1.5">
                    {overviewBoard.kpi.highRisk > 0
                      ? <Badge variant="warning">{overviewBoard.kpi.highRisk} high severity</Badge>
                      : <Badge variant="secondary">none high</Badge>}
                  </div>
                </div>
              </div>

              {/* Needs PMG attention */}
              {overviewBoard.attention.length > 0 && (
                <div className="bg-card border border-border rounded-card overflow-hidden">
                  <div className="px-4 py-3 border-b border-border flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 text-primary" />
                    <span className="text-label font-semibold text-foreground">Needs PMG attention</span>
                    <span className="text-caption text-muted-foreground">{overviewBoard.attention.length} open</span>
                  </div>
                  <div className="divide-y divide-border">
                    {overviewBoard.attention.slice(0, 8).map((a, i) => {
                      const Icon = a.kind === "overdue" ? Clock : a.kind === "risk" ? AlertTriangle : ListTodo;
                      return (
                        <div key={i} className="px-4 py-2.5 flex items-center gap-3">
                          <Icon className={`w-4 h-4 shrink-0 ${a.kind === "overdue" ? "text-crit" : "text-warn"}`} />
                          <div className="min-w-0 flex-1">
                            <div className="text-caption text-foreground truncate">{a.title}</div>
                            <div className="text-caption text-muted-foreground truncate">{a.who}</div>
                          </div>
                          <span className="text-caption text-muted-foreground whitespace-nowrap">{a.meta}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Project delivery board */}
              <div className="space-y-3">
                <div className="flex items-baseline justify-between">
                  <span className="text-label font-semibold text-foreground">Project delivery board</span>
                  <span className="text-caption text-muted-foreground">planned vs issued, live from the register</span>
                </div>
                {overviewBoard.rows.map((r) => {
                  const shades = ["bg-primary", "bg-primary/70", "bg-primary/50", "bg-primary/30", "bg-primary/20"];
                  return (
                    <div key={r.projectId} className="bg-card border border-border rounded-card p-4">
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-caption text-primary bg-primary/10 rounded-field px-2 py-0.5">{r.projectId}</span>
                        <span className="text-section text-foreground">{r.projectName}</span>
                        <span className="flex-1" />
                        <button
                          type="button"
                          onClick={() => openScopeEditor(r.projectId, r.projectName)}
                          className="flex items-center gap-1 text-caption text-muted-foreground hover:text-primary transition-fast"
                          title="Edit which departments see this project"
                        >
                          <Shield className="w-3.5 h-3.5" /> Scope
                        </button>
                        {r.health === "delayed"
                          ? <Badge variant="critical">Delayed</Badge>
                          : r.health === "risk"
                            ? <Badge variant="warning">At risk</Badge>
                            : <Badge variant="success">On track</Badge>}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 mt-3 text-caption text-muted-foreground">
                        <span><span className="text-foreground font-semibold tabular">{r.issuedTotal}</span> / {r.plannedTotal} issued</span>
                        <span><span className="text-foreground font-semibold tabular">{r.pct}%</span> complete</span>
                        <span className={r.overdueTotal > 0 ? "text-crit font-semibold" : ""}>{r.overdueTotal} overdue</span>
                        {r.nextDl && <span>next target <span className="text-foreground font-semibold">{r.nextDl}</span></span>}
                      </div>
                      <div className="mt-3 h-2 rounded-full overflow-hidden flex bg-muted">
                        {r.disciplines.map((d, idx) => (
                          <span
                            key={d.key}
                            className={d.inScope ? shades[idx] : "bg-transparent"}
                            style={{ width: `${r.plannedTotal > 0 && d.inScope ? (d.issued / r.plannedTotal) * 100 : 0}%` }}
                          />
                        ))}
                      </div>
                      <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1">
                        {r.disciplines.map((d, idx) =>
                          d.inScope ? (
                            <button
                              key={d.key}
                              type="button"
                              onClick={() => setViewingDeliverables({ projectId: r.projectId, projectName: r.projectName, department: d.key, filterType: "all" })}
                              className="flex items-center gap-1.5 text-caption text-muted-foreground hover:text-primary transition-fast"
                              title={`View ${d.label} deliverables`}
                            >
                              <span className={`inline-block w-2 h-2 rounded-full ${shades[idx]}`} />
                              {d.label} <span className="tabular text-foreground">{d.issued}/{d.planned}</span>
                              {d.overdue > 0 && <span className="text-crit">({d.overdue})</span>}
                            </button>
                          ) : (
                            <span
                              key={d.key}
                              className="flex items-center gap-1.5 text-caption text-muted-foreground/40 line-through"
                              title={`${d.label} is not in scope for this project`}
                            >
                              <span className="inline-block w-2 h-2 rounded-full bg-muted-foreground/20" />
                              {d.label}
                            </span>
                          ),
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 2. DELIVERY PLAN (90 / 30 / week, one matrix) */}
          {activeTab === "planning" && (() => {
            const within = (dl: string | undefined | null) =>
              planHorizon === "weekly" ? isWithinCurrentWeek(dl) : isWithinDays(dl, planHorizon === "90day" ? 90 : 30);
            const horizonLabel =
              planHorizon === "90day" ? "next 90 days" : planHorizon === "30day" ? "next 30 days" : "this week";
            const DEPTS = ["Architecture", "Structural", "Mechanical", "Electrical", "PHE&FF"];
            return (
              <div className="space-y-6">
                <div className="bg-card rounded-card border border-border p-6 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-4">
                    <div>
                      <h2 className="text-section text-foreground flex items-center gap-2">
                        <Calendar className="w-5 h-5 text-primary" /> Delivery Plan
                      </h2>
                      <p className="text-caption text-muted-foreground mt-0.5">
                        Drawings with a target date in the {horizonLabel}, by discipline. Click a number to open the list.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-label text-muted-foreground">Horizon</span>
                      <Select value={planHorizon} onValueChange={(v) => setPlanHorizon(v as "90day" | "30day" | "weekly")}>
                        <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="90day">Next 90 days</SelectItem>
                          <SelectItem value="30day">Next 30 days</SelectItem>
                          <SelectItem value="weekly">This week</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="overflow-x-auto min-w-0">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Sr No</TableHead>
                          <TableHead>Project ID</TableHead>
                          <TableHead>Project Name</TableHead>
                          <TableHead>Architecture</TableHead>
                          <TableHead>Structural</TableHead>
                          <TableHead>Mechanical</TableHead>
                          <TableHead>Electrical</TableHead>
                          <TableHead>PHE & FF</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {projects.map((row, idx) => (
                          <TableRow key={row.projectId} className="hover:bg-muted/50 transition-colors">
                            <TableCell className="py-3 px-4 font-bold text-muted-foreground">{idx + 1}</TableCell>
                            <TableCell className="py-3 px-4 font-mono font-bold text-primary">{row.projectId}</TableCell>
                            <TableCell className="py-3 px-4 font-bold text-foreground">
                              <div className="flex items-center gap-2">
                                {row.projectName}
                                <ReminderButton entityType="Project" entityId={row.projectId} title={`Project: ${row.projectName}`} />
                              </div>
                            </TableCell>
                            {DEPTS.map((dep) => {
                              const n = deliverables.filter((d) => d.projectId === row.projectId && d.department === dep && within(d.deadline)).length;
                              return (
                                <TableCell key={dep} className="py-3 px-4">
                                  <button
                                    type="button"
                                    onClick={() => setViewingDeliverables({ projectId: row.projectId, projectName: row.projectName, department: dep, filterType: planHorizon })}
                                    className="flex items-center gap-1.5 hover:bg-muted/50 p-1 px-2 rounded-field font-bold text-primary group transition-fast"
                                    title={`View ${dep} deliverables`}
                                  >
                                    <span className="tabular">{n}</span>
                                    <Eye className="w-3.5 h-3.5 opacity-40 group-hover:opacity-100 transition-opacity" />
                                  </button>
                                </TableCell>
                              );
                            })}
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* 4. WEEKLY SCRUM */}
          {activeTab === "scrum" && (
            <div className="space-y-6">
              <div className="bg-card rounded-card border border-border p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <Kanban className="w-5 h-5 text-primary" />
                  <div>
                    <h2 className="text-section text-foreground">Weekly Scrum</h2>
                    <p className="text-caption text-muted-foreground">Add, edit and move sprint tasks. Synced to the backend.</p>
                  </div>
                </div>

                <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end">
                  <div className="flex items-center gap-2">
                    <span className="text-label text-muted-foreground">Filter:</span>
                    <Select value={selectedScrumProject} onValueChange={setSelectedScrumProject}>
                      <SelectTrigger className="w-56"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="All">All War Room Projects</SelectItem>
                        {projects.map((p) => (
                          <SelectItem key={p.projectId} value={p.projectName}>
                            {p.projectName} ({p.projectId})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-label text-muted-foreground">Dept:</span>
                    <Select value={scrumDeptFilter} onValueChange={setScrumDeptFilter}>
                      <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="All">All Departments</SelectItem>
                        <SelectItem value="Architecture">Architecture</SelectItem>
                        <SelectItem value="Structural">Structural</SelectItem>
                        <SelectItem value="Mechanical">Mechanical</SelectItem>
                        <SelectItem value="Electrical">Electrical</SelectItem>
                        <SelectItem value="PHE&FF">PHE & FF</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <Button onClick={openCreateTaskModal}>
                    <Plus className="w-4 h-4" />
                    <span>Add Scrum Task</span>
                  </Button>
                </div>
              </div>

              {/* Interactive Kanban Columns */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {/* TO DO */}
                <div className="bg-muted/80 border border-border rounded-card p-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between pb-2 border-b border-border">
                    <span className="text-overline text-muted-foreground flex items-center gap-2">
                      <ListTodo className="w-4 h-4 text-muted-foreground" /> TO DO
                    </span>
                    <span className="bg-secondary text-foreground text-caption font-bold px-2.5 py-0.5 rounded-full">
                      {filteredScrumTasks.filter((t) => t.status === "TO DO" && (scrumDeptFilter === "All" || t.department === scrumDeptFilter)).length}
                    </span>
                  </div>

                  {filteredScrumTasks.filter((t) => t.status === "TO DO" && (scrumDeptFilter === "All" || t.department === scrumDeptFilter)).map((t) => (
                    <div key={t.id} className="bg-card p-4 rounded-card border border-border transition-colors space-y-2.5">
                      <div className="flex items-center justify-between text-caption">
                        <span className="font-mono font-bold text-primary">{t.projectName} ({t.projectId})</span>
                        <span className="px-2 py-0.5 bg-muted text-foreground font-semibold rounded">{t.department}</span>
                      </div>
                      <p className="text-xs font-semibold text-foreground leading-snug">{t.task}</p>

                      <div className="flex items-center justify-between text-caption text-muted-foreground pt-2 border-t border-border">
                        <span>👤 {t.assignedTo}</span>
                        <span className="text-caption text-muted-foreground/70 font-semibold italic">Read-only</span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* DOING */}
                <div className="bg-primary/5 border border-primary/20 rounded-card p-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between pb-2 border-b border-primary/20">
                    <span className="text-overline text-primary flex items-center gap-2">
                      <Clock className="w-4 h-4 text-primary" /> DOING
                    </span>
                    <span className="bg-primary/20 text-primary text-caption font-bold px-2.5 py-0.5 rounded-full">
                      {filteredScrumTasks.filter(t => t.status === 'DOING' && (scrumDeptFilter === 'All' || t.department === scrumDeptFilter)).length}
                    </span>
                  </div>
                  {filteredScrumTasks.filter(t => t.status === 'DOING' && (scrumDeptFilter === 'All' || t.department === scrumDeptFilter)).map((t) => (
                    <div key={t.id} className="bg-card p-4 rounded-card border border-primary/20 space-y-2.5">
                      <div className="flex items-center justify-between text-caption">
                        <span className="font-mono font-bold text-primary">{t.projectName} ({t.projectId})</span>
                        <span className="px-2 py-0.5 bg-primary/10 text-primary font-semibold rounded">{t.department}</span>
                      </div>
                      <p className="text-xs font-semibold text-foreground leading-snug">{t.task}</p>
                      <div className="flex items-center justify-between text-caption text-muted-foreground pt-2 border-t border-border">
                        <span>👤 {t.assignedTo}</span>
                        <span className="text-caption text-primary font-semibold">Started by: {(t as any).movedBy || t.department + ' HOD'}</span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* DONE */}
                <div className="bg-good-soft border border-good/20 rounded-card p-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between pb-2 border-b border-good/20">
                    <span className="text-overline text-good flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-good" /> DONE
                    </span>
                    <span className="bg-good/20 text-good text-caption font-bold px-2.5 py-0.5 rounded-full">
                      {filteredScrumTasks.filter(t => t.status === 'DONE' && (scrumDeptFilter === 'All' || t.department === scrumDeptFilter)).length}
                    </span>
                  </div>
                  {filteredScrumTasks.filter(t => t.status === 'DONE' && (scrumDeptFilter === 'All' || t.department === scrumDeptFilter)).map((t) => (
                    <div key={t.id} className="bg-card p-4 rounded-card border border-good/20 space-y-2.5 opacity-90">
                      <div className="flex items-center justify-between text-caption">
                        <span className="font-mono font-bold text-primary">{t.projectName} ({t.projectId})</span>
                        <span className="px-2 py-0.5 bg-good-soft text-good font-semibold rounded">{t.department}</span>
                      </div>
                      <p className="text-xs font-semibold line-through text-muted-foreground leading-snug">{t.task}</p>
                      <div className="flex items-center justify-between text-caption text-good pt-2 border-t border-border font-medium">
                        <span>👤 {t.assignedTo}</span>
                        <span className="flex items-center gap-1 font-bold text-caption"><CheckCircle2 className="w-3 h-3 text-good" /> Completed by: {(t as any).movedBy || t.department + ' HOD'}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 5. WWW SHEET (FULL BACKEND CONNECTED & EDITABLE) */}
          {activeTab === "www" && (
            <div className="space-y-6">
              <div className="bg-card rounded-card border border-border p-6 space-y-4">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-border pb-4">
                  <div>
                    <h2 className="text-section text-foreground flex items-center gap-2">
                      <FileCheck className="w-5 h-5 text-primary" /> WWW Sheet
                    </h2>
                    <p className="text-caption text-muted-foreground mt-0.5">What, by when, by who. The project action tracker.</p>
                  </div>

                  <div className="flex items-center gap-3">
                    <Button size="sm" onClick={openCreateWwwModal}>
                      <Plus className="w-4 h-4" />
                      <span>Add item</span>
                    </Button>
                    <div className="relative w-full sm:w-64">
                      <Search className="w-4 h-4 text-muted-foreground/70 absolute left-3 top-1/2 -translate-y-1/2 z-10" />
                      <Input
                        type="text"
                        placeholder="Search tasks, who or when..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="pl-9"
                      />
                    </div>
                  </div>
                </div>

                <div className="overflow-x-auto min-w-0">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Sr No</TableHead>
                        <TableHead>Project ID</TableHead>
                        <TableHead>Project Name</TableHead>
                        <TableHead>WHAT (Deliverable / Action)</TableHead>
                        <TableHead>BY WHEN (Target Date)</TableHead>
                        <TableHead>BY WHO (Owner / Lead)</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {wwwItems
                        .filter(r => !searchQuery || r.projectName.toLowerCase().includes(searchQuery.toLowerCase()) || r.what.toLowerCase().includes(searchQuery.toLowerCase()) || r.byWho.toLowerCase().includes(searchQuery.toLowerCase()))
                        .map((row, idx) => (
                          <TableRow key={row.id || idx} className="hover:bg-muted/50 transition-colors">
                            <TableCell className="py-3.5 px-4 font-bold text-muted-foreground">{idx + 1}</TableCell>
                            <TableCell className="py-3.5 px-4 font-mono font-bold text-primary">{row.projectId}</TableCell>
                            <TableCell className="py-3.5 px-4 font-bold text-foreground">{row.projectName}</TableCell>
                            <TableCell className="py-3.5 px-4 font-semibold text-foreground">{row.what}</TableCell>
                            <TableCell className="py-3.5 px-4 font-mono text-primary font-bold">{row.byWhen}</TableCell>
                            <TableCell className="py-3.5 px-4">{row.byWho}</TableCell>
                            <TableCell className="py-3.5 px-4">
                              <span className={`px-2.5 py-1 rounded-full text-caption font-bold ${
                                row.status === "Completed" ? "bg-good-soft text-good" : row.status === "In Progress" ? "bg-primary/10 text-primary" : "bg-warn-soft text-warn"
                              }`}>
                                {row.status}
                              </span>
                            </TableCell>
                            <TableCell className="py-3.5 px-4 text-right">
                              <div className="flex items-center justify-end gap-2">
                                <button onClick={() => openEditWwwModal(row)} className="p-1 text-muted-foreground/70 hover:text-primary rounded transition-colors" title="Edit Action Item">
                                  <Pencil className="w-4 h-4" />
                                </button>
                                <button onClick={() => handleDeleteWww(row.id)} className="p-1 text-muted-foreground/70 hover:text-crit rounded transition-colors" title="Delete Action Item">
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            </div>
          )}

          {/* 6. BACKLOG & PREMORTEM */}
          {activeTab === "billing-collection" && (
            <div className="space-y-6">
              <PMGFinancialTracker />
            </div>
          )}

          {activeTab === "premortem" && (
            <div className="space-y-6">
              {/* ── AUTO-GENERATED OVERDUE DELIVERABLES BACKLOG ── */}
                            {(() => {
                              const today = new Date();
                              today.setHours(0, 0, 0, 0);
                              const overdueItems = deliverables.filter((d: any) => {
                                if (!d.deadline) return false;
                                const dl = new Date(d.deadline);
                                dl.setHours(0, 0, 0, 0);
                                return dl < today && d.status !== "Approved";
                              });
                              if (overdueItems.length === 0) return null;
                              return (
                                <div className="bg-card rounded-card border border-crit/20 p-6 space-y-4">
                                  <div className="flex items-center justify-between border-b border-crit/20 pb-4">
                                    <div>
                                      <h2 className="text-section text-crit flex items-center gap-2">
                                        <Clock className="w-5 h-5 text-crit" /> Overdue Deliverables Backlog
                                        <span className="ml-2 px-2.5 py-0.5 bg-crit-soft text-crit rounded-full text-caption font-bold">{overdueItems.length} Overdue</span>
                                      </h2>
                                      <p className="text-xs text-crit mt-0.5">Auto-generated from deliverables past deadline that are not yet Approved/Issued</p>
                                    </div>
                                  </div>
                                  <div className="overflow-x-auto min-w-0">
                                    <Table>
                                      <TableHeader>
                                        <TableRow>
                                          <TableHead>Sr</TableHead>
                                          <TableHead>Project</TableHead>
                                          <TableHead>Drawing No</TableHead>
                                          <TableHead>Description</TableHead>
                                          <TableHead>Department</TableHead>
                                          <TableHead>Status</TableHead>
                                          <TableHead>Deadline</TableHead>
                                          <TableHead>Days Overdue</TableHead>
                                        </TableRow>
                                      </TableHeader>
                                      <TableBody>
                                        {overdueItems.map((d: any, idx: number) => {
                                          const dl = new Date(d.deadline);
                                          const daysOver = Math.ceil((today.getTime() - dl.getTime()) / (1000 * 60 * 60 * 24));
                                          return (
                                            <TableRow key={d.id || idx} className="hover:bg-crit-soft/50 transition-colors">
                                              <TableCell className="py-3 px-4 font-bold text-muted-foreground">{idx + 1}</TableCell>
                                              <TableCell className="py-3 px-4">
                                                <span className="font-mono font-bold text-primary">{d.projectId}</span>
                                                <span className="block text-caption text-muted-foreground">{d.projectName}</span>
                                              </TableCell>
                                              <TableCell className="py-3 px-4 font-mono font-bold text-foreground text-caption">{d.drawingNo}</TableCell>
                                              <TableCell className="py-3 px-4 font-semibold text-foreground">{d.description}</TableCell>
                                              <TableCell className="py-3 px-4">
                                                <span className="px-2 py-0.5 bg-primary/10 text-primary rounded-full text-caption font-bold">{d.department}</span>
                                              </TableCell>
                                              <TableCell className="py-3 px-4">
                                                <span className={`px-2 py-0.5 rounded-full text-caption font-bold ${
                                                  d.status === "Pending" ? "bg-muted text-muted-foreground" : "bg-warn-soft text-warn"
                                                }`}>{d.status}</span>
                                              </TableCell>
                                              <TableCell className="py-3 px-4 font-mono text-crit font-bold">{dl.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}</TableCell>
                                              <TableCell className="py-3 px-4">
                                                <span className={`px-2.5 py-1 rounded-full text-caption font-semibold ${
                                                  daysOver >= 7 ? "bg-crit-soft text-crit" : daysOver >= 3 ? "bg-warn-soft text-warn" : "bg-warn-soft text-warn"
                                                }`}>{daysOver} day{daysOver !== 1 ? "s" : ""}</span>
                                              </TableCell>
                                            </TableRow>
                                          );
                                        })}
                                      </TableBody>
                                    </Table>
                                  </div>
                                </div>
                              );
                            })()}

                    <div className="bg-card rounded-card border border-border p-6 space-y-4">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-border pb-4">
                  <div>
                    <h2 className="text-section text-foreground flex items-center gap-2">
                      <AlertTriangle className="w-5 h-5 text-warn" /> Backlog & Premortem
                    </h2>
                    <p className="text-caption text-muted-foreground mt-0.5">Risks, failure modes and mitigation plans.</p>
                  </div>

                  <div className="flex items-center gap-3">
                    <Button size="sm" onClick={openCreatePremortemModal}>
                      <Plus className="w-4 h-4" />
                      <span>Add risk</span>
                    </Button>
                  </div>
                </div>

                <div className="overflow-x-auto min-w-0">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Sr No</TableHead>
                        <TableHead>Project ID</TableHead>
                        <TableHead>Project Name</TableHead>
                        <TableHead>Identified Risk</TableHead>
                        <TableHead>Potential Failure Mode</TableHead>
                        <TableHead>Severity</TableHead>
                        <TableHead>Mitigation Plan</TableHead>
                        <TableHead>Risk Owner</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {premortems.map((row, idx) => (
                        <TableRow key={row.id || idx} className="hover:bg-muted/50 transition-colors">
                          <TableCell className="py-3.5 px-4 font-bold text-muted-foreground">{idx + 1}</TableCell>
                          <TableCell className="py-3.5 px-4 font-mono font-bold text-primary">{row.projectId}</TableCell>
                          <TableCell className="py-3.5 px-4 font-bold text-foreground">{row.projectName}</TableCell>
                          <TableCell className="py-3.5 px-4 font-semibold text-foreground">{row.riskDescription}</TableCell>
                          <TableCell className="py-3.5 px-4 text-crit font-medium">{row.potentialFailureMode}</TableCell>
                          <TableCell className="py-3.5 px-4">
                            <span className={`px-2.5 py-1 rounded-full text-caption font-bold ${
                              row.severity === "High" ? "bg-crit-soft text-crit" : row.severity === "Medium" ? "bg-warn-soft text-warn" : "bg-primary/10 text-primary"
                            }`}>
                              {row.severity}
                            </span>
                          </TableCell>
                          <TableCell className="py-3.5 px-4 text-foreground">{row.mitigationPlan}</TableCell>
                          <TableCell className="py-3.5 px-4 font-semibold">{row.owner}</TableCell>
                          <TableCell className="py-3.5 px-4 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <button onClick={() => openEditPremortemModal(row)} className="p-1 text-muted-foreground/70 hover:text-primary rounded transition-colors" title="Edit Risk Item">
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button onClick={() => handleDeletePremortem(row.id)} className="p-1 text-muted-foreground/70 hover:text-crit rounded transition-colors" title="Delete Risk Item">
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            </div>
          )}

          {/* 7. VENDOR MASTER DATA */}
          {activeTab === "vendor-master" && (
            <div className="bg-card rounded-card border border-border p-6">
              <MasterVendorsTable renderActions={renderActions} />
            </div>
          )}

        </div>
      </main>

      {/* ── CREATE PROJECT MODAL ── */}
      <Dialog open={isCreateModalOpen} onOpenChange={setIsCreateModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-primary" /> Create New War Room Project
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleCreateProject} className="space-y-4">
            <div className="space-y-1">
              <Label>Auto-Generated Project ID</Label>
              <div className="flex items-center gap-2 bg-primary/5 border border-primary/20 px-3.5 py-2.5 rounded-card text-caption font-mono font-semibold text-primary">
                <Lock className="w-4 h-4 text-primary" />
                <span>{autoGeneratedProjectId}</span>
                <span className="ml-auto text-overline text-primary font-sans">4-Digit Auto Initial</span>
              </div>
            </div>

            <div className="space-y-1">
              <Label>Project Name <span className="text-crit">*</span></Label>
              <Input
                type="text"
                required
                placeholder="e.g. M&M Chakan Phase 2"
                value={newProjectName}
                onChange={(e) => setNewProjectName(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <Label>Project ORG Code (4 Chars) <span className="text-crit">*</span></Label>
              <Input
                type="text"
                required
                maxLength={4}
                placeholder="e.g. MNMP"
                value={newProjectOrgCode}
                onChange={(e) => setNewProjectOrgCode(e.target.value.toUpperCase().slice(0, 4))}
                className="uppercase"
              />
            </div>

            <div className="space-y-1.5">
              <Label>Design departments in scope</Label>
              <p className="text-caption text-muted-foreground">Only checked departments will see this project. You can change this later.</p>
              <ScopeChecklist value={newProjectScope} onChange={setNewProjectScope} />
            </div>

            <div className="p-3.5 bg-muted border border-border rounded-card text-caption text-muted-foreground">
              <strong>War Room Governance:</strong> Creating this project initializes row <code>{autoGeneratedProjectId}</code> across the War Room Master Baseline and reflects instantly in all HOD dashboards.
            </div>

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setIsCreateModalOpen(false)}>Cancel</Button>
              <Button type="submit">
                <Plus className="w-4 h-4" />
                <span>Create Project</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ── EDIT PROJECT SCOPE MODAL ── */}
      <Dialog open={!!scopeEditor} onOpenChange={(o) => { if (!o) setScopeEditor(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Shield className="w-5 h-5 text-primary" /> Departments in scope
            </DialogTitle>
          </DialogHeader>
          {scopeEditor && (
            <div className="space-y-4">
              <p className="text-caption text-muted-foreground">
                <span className="font-mono text-primary">{scopeEditor.projectId}</span> · {scopeEditor.projectName}
              </p>
              <p className="text-caption text-muted-foreground">
                Unchecking a department removes its access to this project and greys its column below.
              </p>
              <ScopeChecklist
                value={scopeEditor.state}
                onChange={(s) => setScopeEditor((cur) => (cur ? { ...cur, state: s } : cur))}
              />
              <DialogFooter>
                <Button type="button" variant="ghost" onClick={() => setScopeEditor(null)}>Cancel</Button>
                <Button type="button" onClick={saveScopeEditor} disabled={savingScope}>
                  <Save className="w-4 h-4" />
                  <span>{savingScope ? "Saving..." : "Save scope"}</span>
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* ── SCRUM TASK MODAL ── */}
      <Dialog open={isTaskModalOpen} onOpenChange={setIsTaskModalOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Kanban className="w-5 h-5 text-primary" />
              {editingTask ? "Edit War Room Scrum Task" : "Add New Scrum Task"}
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSaveScrumTask} className="space-y-4">
            <div className="space-y-1">
              <Label>Task Title / Description <span className="text-crit">*</span></Label>
              <Input
                type="text"
                required
                placeholder="e.g. Main Substation Single Line Diagram (SLD)"
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <Label>Project</Label>
                <Select value={taskProjectId} onValueChange={setTaskProjectId}>
                  <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {projects.map((p) => (
                      <SelectItem key={p.projectId} value={p.projectId}>{p.projectName} ({p.projectId})</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label>Department</Label>
                <Select value={taskDepartment} onValueChange={(v) => setTaskDepartment(v as ScrumKanbanTask["department"])}>
                  <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Architecture">Architecture</SelectItem>
                    <SelectItem value="Structural">Structural</SelectItem>
                    <SelectItem value="Mechanical">Mechanical</SelectItem>
                    <SelectItem value="Electrical">Electrical</SelectItem>
                    <SelectItem value="PHE&FF">PHE & FF</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <Label>Assigned To (Person)</Label>
                <Input
                  type="text"
                  placeholder="e.g. Rohan Patel"
                  value={taskAssignedTo}
                  onChange={(e) => setTaskAssignedTo(e.target.value)}
                />
              </div>

              <div className="space-y-1">
                <Label>Due Date</Label>
                <Input
                  type="date"
                  value={taskDueDate}
                  onChange={(e) => setTaskDueDate(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label>Status Column</Label>
              <Select value={taskStatus} onValueChange={(v) => setTaskStatus(v as ScrumKanbanTask["status"])}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="TO DO">TO DO</SelectItem>
                  <SelectItem value="DOING">DOING</SelectItem>
                  <SelectItem value="DONE">DONE</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setIsTaskModalOpen(false)}>Cancel</Button>
              <Button type="submit">
                <Save className="w-4 h-4" />
                <span>{editingTask ? "Update Task" : "Create Task"}</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ── PREMORTEM MODAL ── */}
      <Dialog open={isPremortemModalOpen} onOpenChange={setIsPremortemModalOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-warn" />
              {editingPremortem ? "Edit Premortem Risk Item" : "Add New Premortem Risk Item"}
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSavePremortem} className="space-y-4">
            <div className="space-y-1">
              <Label>Project</Label>
              <Select value={riskProjectId} onValueChange={setRiskProjectId}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {projects.map((p) => (
                    <SelectItem key={p.projectId} value={p.projectId}>{p.projectName} ({p.projectId})</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label>Identified Risk <span className="text-crit">*</span></Label>
              <Input
                type="text"
                required
                placeholder="e.g. Delay in Heavy Machine Anchor Bolt Delivery"
                value={riskDescription}
                onChange={(e) => setRiskDescription(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <Label>Potential Failure Mode</Label>
                <Input
                  type="text"
                  placeholder="e.g. Foundation civil work halt"
                  value={potentialFailureMode}
                  onChange={(e) => setPotentialFailureMode(e.target.value)}
                />
              </div>

              <div className="space-y-1">
                <Label>Risk Severity</Label>
                <Select value={riskSeverity} onValueChange={(v) => setRiskSeverity(v as "High" | "Medium" | "Low")}>
                  <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="High">High</SelectItem>
                    <SelectItem value="Medium">Medium</SelectItem>
                    <SelectItem value="Low">Low</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1">
              <Label>Mitigation Plan</Label>
              <Textarea
                rows={2}
                placeholder="e.g. Advance procurement from approved secondary vendor"
                value={mitigationPlan}
                onChange={(e) => setMitigationPlan(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <Label>Risk Owner</Label>
              <Combobox
                value={riskOwner}
                onChange={setRiskOwner}
                options={ownerOptions}
                allowCreate
                placeholder="e.g. Procurement / PMG"
                aria-label="Risk owner"
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setIsPremortemModalOpen(false)}>Cancel</Button>
              <Button type="submit">
                <Save className="w-4 h-4" />
                <span>{editingPremortem ? "Update Risk Item" : "Create Risk Item"}</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ── WWW SHEET ACTION ITEM MODAL (Connected to Backend API) ── */}
      <Dialog open={isWwwModalOpen} onOpenChange={setIsWwwModalOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileCheck className="w-5 h-5 text-primary" />
              {editingWww ? "Edit WWW Action Item" : "Add New WWW Action Item"}
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSaveWww} className="space-y-4">
            <div className="space-y-1">
              <Label>Project</Label>
              <Select value={wwwProjectId} onValueChange={setWwwProjectId}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {projects.map((p) => (
                    <SelectItem key={p.projectId} value={p.projectId}>{p.projectName} ({p.projectId})</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label>WHAT (Deliverable / Action) <span className="text-crit">*</span></Label>
              <Input
                type="text"
                required
                placeholder="e.g. Machine Foundation Bolt Drawing Issuance"
                value={wwwWhat}
                onChange={(e) => setWwwWhat(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <Label>BY WHEN (Target Date)</Label>
                <Input
                  type="date"
                  value={wwwByWhen}
                  onChange={(e) => setWwwByWhen(e.target.value)}
                />
              </div>

              <div className="space-y-1">
                <Label>Status</Label>
                <Select value={wwwStatus} onValueChange={(v) => setWwwStatus(v as "Pending" | "In Progress" | "Completed")}>
                  <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Pending">Pending</SelectItem>
                    <SelectItem value="In Progress">In Progress</SelectItem>
                    <SelectItem value="Completed">Completed</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1">
              <Label>BY WHO (Owner / Lead)</Label>
              <Combobox
                value={wwwByWho}
                onChange={setWwwByWho}
                options={ownerOptions}
                allowCreate
                placeholder="e.g. Arjun Mehta (Structural)"
                aria-label="Owner or lead"
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setIsWwwModalOpen(false)}>Cancel</Button>
              <Button type="submit">
                <Save className="w-4 h-4" />
                <span>{editingWww ? "Update Action Item" : "Create Action Item"}</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Master Vendor Detail View Modal */}
      {masterDetailVendor && masterDetailMeta && (
        <MasterVendorDetailScreen
          vendor={masterDetailVendor}
          masterVendor={masterDetailMeta as any}
          onClose={closeMasterVendorView}
        />
      )}

      {/* ── VIEW DELIVERABLES MODAL ── */}
      <Dialog open={!!viewingDeliverables} onOpenChange={(o) => { if (!o) setViewingDeliverables(null); }}>
        <DialogContent className="max-w-4xl">
      {viewingDeliverables && (() => {
        const filtered = deliverables.filter((d) => {
          if (d.projectId !== viewingDeliverables.projectId || d.department !== viewingDeliverables.department) {
            return false;
          }
          if (viewingDeliverables.filterType === "30day") {
            return isWithinDays(d.deadline, 30);
          }
          if (viewingDeliverables.filterType === "90day") {
            return isWithinDays(d.deadline, 90);
          }
          if (viewingDeliverables.filterType === "weekly") {
            return isWithinCurrentWeek(d.deadline);
          }
          return true; // "all"
        });

        const horizonLabel = {
          all: "All Baseline",
          "30day": "30-Day Target Horizon",
          "90day": "90-Day Target Horizon",
          weekly: "Weekly Sprint Horizon"
        }[viewingDeliverables.filterType];

        return (
          <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <FileText className="w-5 h-5 text-warn" />
                  <span>{viewingDeliverables.department} Deliverables ({horizonLabel})</span>
                </DialogTitle>
                <p className="text-caption text-muted-foreground">
                  Project: {viewingDeliverables.projectName} ({viewingDeliverables.projectId})
                </p>
              </DialogHeader>

              <div className="max-h-[60vh] overflow-y-auto">
                {filtered.length === 0 ? (
                  <div className="text-center py-12 text-sm text-muted-foreground font-medium">
                    No deliverables found for this department on this project.
                  </div>
                ) : (
                  <div className="overflow-x-auto border border-border rounded-card">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Drawing No</TableHead>
                          <TableHead>Description</TableHead>
                          <TableHead>Deadline</TableHead>
                          <TableHead>Set By</TableHead>
                          <TableHead>Status</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {filtered.map((d) => (
                          <TableRow key={d.id} className="hover:bg-muted/40 transition-colors">
                            <TableCell className="py-3 px-4 font-mono font-bold text-primary">{d.drawingNo}</TableCell>
                            <TableCell className="py-3 px-4">{d.description}</TableCell>
                            <TableCell className="py-3 px-4 text-muted-foreground">
                              {d.deadline ? (
                                <span className="flex items-center gap-1">
                                  <Clock className="w-3.5 h-3.5 text-muted-foreground/70" />
                                  {d.deadline}
                                </span>
                              ) : (
                                <span className="text-muted-foreground/70 italic">Not set</span>
                              )}
                            </TableCell>
                            <TableCell className="py-3 px-4 text-muted-foreground">{d.deadlineSetBy || "-"}</TableCell>
                            <TableCell className="py-3 px-4">
                              <span className={`px-2 py-0.5 rounded text-caption font-bold ${
                                d.status === "Approved"
                                  ? "bg-good-soft text-good"
                                  : d.status === "Under Review"
                                  ? "bg-warn-soft text-warn"
                                  : "bg-secondary text-secondary-foreground"
                              }`}>
                                {d.status}
                              </span>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </div>

              <DialogFooter className="items-center justify-between sm:justify-between">
                <span className="text-caption text-muted-foreground">Total count: {filtered.length} deliverables</span>
                <Button variant="outline" onClick={() => setViewingDeliverables(null)}>Close</Button>
              </DialogFooter>
          </>
        );
      })()}
        </DialogContent>
      </Dialog>
    </div>
  );
}
