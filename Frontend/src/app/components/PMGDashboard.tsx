import { MasterDeliverablesList } from "./ui/MasterDeliverablesList";
import { useState, useMemo, useEffect } from "react";
import {
  Building2,
  ChevronRight,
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
  Activity,
  Target,
  Flame,
  Radio,
  BarChart3,
  Crosshair,
  TrendingUp,
  CheckSquare,
  Pencil,
  Trash2,
  RotateCcw,
  FileText,
  Presentation
} from "lucide-react";
import pptxgen from "pptxgenjs";
import PMGFinancialTracker from "./PMGFinancialTracker";
import coverSlideImage from "../../imports/image-19.png";
import companyLogoImage from "../../imports/image-1.png";
import MasterVendorsTable, { MasterVendor } from "./MasterVendorsTable";
import { MasterVendorDetailScreen } from "./VendorManagementDashboard";

// ─── Data Types ───────────────────────────────────────────────────────────────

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
  | "plan90"
  | "plan30"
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

  // Create Project Action (PM Only)
  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjectName.trim()) return;

    try {
      const res = await fetch("/api/pmg/projects", { credentials: "same-origin",
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectName: newProjectName.trim() }),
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
    setIsCreateModalOpen(false);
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
          className="p-1.5 text-blue-600 hover:bg-blue-50 rounded transition-colors"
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
        const overallProgress = getProgressStats(proj.projectId, proj.projectId === "1002" ? "88%" : proj.projectId === "1007" ? "28%" : proj.projectId === "1006" ? "20%" : proj.projectId === "1008" ? "6%" : "—");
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
        const baseStatus = proj.projectId === "1002" ? "CEAT Nagpur plan on Revit – In progress. BOQ of pipe and valve to be shared with client." :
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
      <header className="sticky top-0 z-40 bg-card border-b border-border shadow-sm px-6 py-4 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-blue-50 rounded-lg flex items-center justify-center border border-primary/15">
              <Building2 className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h1 className="text-base font-bold text-foreground tracking-wide">PMG Project War Room</h1>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className="text-muted-foreground text-caption font-medium uppercase tracking-wider">Project Management & Governance</span>
                <ChevronRight className="w-3 h-3 text-muted-foreground/70" />
                <span className="text-primary text-caption font-medium tracking-wide">Control & Execution Hub</span>
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setIsCreateModalOpen(true)}
            className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-primary-foreground font-bold text-xs rounded-xl shadow-md transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Create Project</span>
          </button>

          <button
            onClick={generatePresentation}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-750 text-primary-foreground font-bold text-xs rounded-xl shadow-md transition-all cursor-pointer"
            title="Generate Weekly PPT Presentation of Project Status"
          >
            <Presentation className="w-4 h-4 text-blue-100" />
            <span>Generate PPT</span>
          </button>
        </div>
      </header>

      {/* ── WAR ROOM NAVIGATION SUB-BAR ── */}
      <div className="bg-card border-b border-border shadow-sm sticky top-[72px] z-30 overflow-x-auto">
        <div className="max-w-[1600px] mx-auto px-6 flex items-center gap-1">
          {[
            { id: "overview", label: "Project Overview", icon: Layers, badge: "Master Baseline" },
            { id: "plan90", label: "90 Days Plan", icon: Calendar, badge: "Quarterly Target" },
            { id: "plan30", label: "30 Days Plan", icon: Clock, badge: "Monthly Critical" },
            { id: "scrum", label: "Weekly Scrum", icon: Kanban, badge: "Sprint Execution" },
            { id: "www", label: "WWW Sheet", icon: FileCheck, badge: "Action Tracker" },
            { id: "billing-collection", label: "Billing & Collection", icon: BarChart3, badge: "Financials" },
            { id: "premortem", label: "Backlog & Premortem", icon: AlertTriangle, badge: "Risk Mitigation" },
            { id: "vendor-master", label: "Vendor Master Data", icon: UserCheck, badge: "Procurement Registry" },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as WarRoomTab)}
                className={`flex items-center gap-2 px-4 py-3.5 text-xs font-semibold border-b-2 transition-all whitespace-nowrap cursor-pointer ${
                  isActive
                    ? "border-primary text-primary bg-blue-50/60 font-bold"
                    : "border-transparent text-muted-foreground hover:text-foreground hover:border-border"
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? "text-primary" : "text-muted-foreground/70"}`} />
                <span>{tab.label}</span>
                {isActive && (
                  <span className="text-caption font-extrabold bg-primary text-primary-foreground px-2 py-0.5 rounded-full ml-1 uppercase tracking-wider">
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* ── WAR ROOM MAIN CONTENT AREA ── */}
      <main className="flex-1 overflow-x-hidden p-6 lg:p-8">
        <div className="max-w-[1600px] mx-auto space-y-6">

          {/* 1. PROJECT OVERVIEW */}
          {activeTab === "master-deliverables" && (
              <MasterDeliverablesList />
            )}

            {activeTab === "overview" && (
            <div className="space-y-6">


              <div className="bg-card rounded-2xl border border-border shadow-sm p-6 space-y-4">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-border pb-4">
                  <div>
                    <h2 className="text-base font-black text-foreground tracking-wide uppercase flex items-center gap-2">
                      <Layers className="w-5 h-5 text-primary" /> War Room Project Master Overview
                    </h2>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Cross-discipline baseline tracking. Click <strong>'+ Create Project'</strong> to initialize auto-generated 4-digit project IDs.
                    </p>
                  </div>

                  <div className="flex items-center gap-2 bg-blue-50 px-3 py-1.5 rounded-xl border border-blue-100 text-xs font-bold text-primary">
                    <Activity className="w-4 h-4 text-blue-600" />
                    <span>Governance Status: 100% Operational</span>
                  </div>
                </div>

                {/* Project Table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border border-border rounded-xl">
                    <thead className="bg-muted text-muted-foreground font-bold uppercase tracking-wider border-b border-border">
                      <tr>
                        <th className="py-3.5 px-4 border-b border-border">Sr No</th>
                        <th className="py-3.5 px-4 border-b border-border">Project ID</th>
                        <th className="py-3.5 px-4 border-b border-border">Project Name</th>
                        <th className="py-3.5 px-4 border-b border-border">Architecture</th>
                        <th className="py-3.5 px-4 border-b border-border">Structural</th>
                        <th className="py-3.5 px-4 border-b border-border">Mechanical</th>
                        <th className="py-3.5 px-4 border-b border-border">Electrical</th>
                        <th className="py-3.5 px-4 border-b border-border">PHE & FF</th>
                        <th className="py-3.5 px-4 border-b border-border text-right">Total Drawings</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border text-foreground font-medium">
                      {projects.map((row, idx) => {
                        const archCount = deliverables.filter(d => d.projectId === row.projectId && d.department === "Architecture").length;
                        const structCount = deliverables.filter(d => d.projectId === row.projectId && d.department === "Structural").length;
                        const mechCount = deliverables.filter(d => d.projectId === row.projectId && d.department === "Mechanical").length;
                        const elecCount = deliverables.filter(d => d.projectId === row.projectId && d.department === "Electrical").length;
                        const pheFfCount = deliverables.filter(d => d.projectId === row.projectId && d.department === "PHE&FF").length;
                        const totalCount = archCount + structCount + mechCount + elecCount + pheFfCount;
                        // Completed = Scrum task is DONE
                        const isCompleted = (d: any) => {
                          const task = scrumTasks.find(t => t.deliverableId === d.id);
                          return task ? task.status === "DONE" : false;
                        };
                        const archDone = deliverables.filter(d => d.projectId === row.projectId && d.department === "Architecture" && isCompleted(d)).length;
                        const structDone = deliverables.filter(d => d.projectId === row.projectId && d.department === "Structural" && isCompleted(d)).length;
                        const mechDone = deliverables.filter(d => d.projectId === row.projectId && d.department === "Mechanical" && isCompleted(d)).length;
                        const elecDone = deliverables.filter(d => d.projectId === row.projectId && d.department === "Electrical" && isCompleted(d)).length;
                        const pheFfDone = deliverables.filter(d => d.projectId === row.projectId && d.department === "PHE&FF" && isCompleted(d)).length;
                        const totalDone = archDone + structDone + mechDone + elecDone + pheFfDone;
                        return (
                        <tr key={row.projectId} className="hover:bg-blue-50/40 transition-colors">
                          <td className="py-3.5 px-4 font-bold text-muted-foreground">{idx + 1}</td>
                          <td className="py-3.5 px-4 font-mono font-bold text-primary">{row.projectId}</td>
                          <td className="py-3.5 px-4 font-bold text-foreground">{row.projectName}</td>

                          {/* Architecture */}
                          <td className="py-3.5 px-4">
                            <div
                              onClick={() => setViewingDeliverables({ projectId: row.projectId, projectName: row.projectName, department: "Architecture", filterType: "all" })}
                              className="flex items-center gap-1.5 cursor-pointer hover:bg-blue-50/50 p-1 px-2 rounded font-bold text-primary group"
                              title="Click to view Architecture deliverables"
                            >
                              <span className="font-mono"><span className={archDone === archCount && archCount > 0 ? "text-emerald-600" : ""}>{archDone}</span>/{archCount}</span>
                              <Eye className="w-3.5 h-3.5 text-primary opacity-40 group-hover:opacity-100 transition-opacity" />
                            </div>
                          </td>

                          {/* Structural */}
                          <td className="py-3.5 px-4">
                            <div
                              onClick={() => setViewingDeliverables({ projectId: row.projectId, projectName: row.projectName, department: "Structural", filterType: "all" })}
                              className="flex items-center gap-1.5 cursor-pointer hover:bg-blue-50/50 p-1 px-2 rounded font-bold text-primary group"
                              title="Click to view Structural deliverables"
                            >
                              <span className="font-mono"><span className={structDone === structCount && structCount > 0 ? "text-emerald-600" : ""}>{structDone}</span>/{structCount}</span>
                              <Eye className="w-3.5 h-3.5 text-primary opacity-40 group-hover:opacity-100 transition-opacity" />
                            </div>
                          </td>

                          {/* Mechanical */}
                          <td className="py-3.5 px-4">
                            <div
                              onClick={() => setViewingDeliverables({ projectId: row.projectId, projectName: row.projectName, department: "Mechanical", filterType: "all" })}
                              className="flex items-center gap-1.5 cursor-pointer hover:bg-blue-50/50 p-1 px-2 rounded font-bold text-primary group"
                              title="Click to view Mechanical deliverables"
                            >
                              <span className="font-mono"><span className={mechDone === mechCount && mechCount > 0 ? "text-emerald-600" : ""}>{mechDone}</span>/{mechCount}</span>
                              <Eye className="w-3.5 h-3.5 text-primary opacity-40 group-hover:opacity-100 transition-opacity" />
                            </div>
                          </td>

                          {/* Electrical */}
                          <td className="py-3.5 px-4">
                            <div
                              onClick={() => setViewingDeliverables({ projectId: row.projectId, projectName: row.projectName, department: "Electrical", filterType: "all" })}
                              className="flex items-center gap-1.5 cursor-pointer hover:bg-blue-50/50 p-1 px-2 rounded font-bold text-primary group"
                              title="Click to view Electrical deliverables"
                            >
                              <span className="font-mono"><span className={elecDone === elecCount && elecCount > 0 ? "text-emerald-600" : ""}>{elecDone}</span>/{elecCount}</span>
                              <Eye className="w-3.5 h-3.5 text-primary opacity-40 group-hover:opacity-100 transition-opacity" />
                            </div>
                          </td>

                          {/* PHE & FF */}
                          <td className="py-3.5 px-4">
                            <div
                              onClick={() => setViewingDeliverables({ projectId: row.projectId, projectName: row.projectName, department: "PHE&FF", filterType: "all" })}
                              className="flex items-center gap-1.5 cursor-pointer hover:bg-blue-50/50 p-1 px-2 rounded font-bold text-primary group"
                              title="Click to view PHE & FF deliverables"
                            >
                              <span className="font-mono"><span className={pheFfDone === pheFfCount && pheFfCount > 0 ? "text-emerald-600" : ""}>{pheFfDone}</span>/{pheFfCount}</span>
                              <Eye className="w-3.5 h-3.5 text-primary opacity-40 group-hover:opacity-100 transition-opacity" />
                            </div>
                          </td>

                          <td className="py-3.5 px-4 font-mono font-bold text-primary text-right"><span className={totalDone === totalCount && totalCount > 0 ? "text-emerald-600" : ""}>{totalDone}</span>/{totalCount}</td>
                        </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 2. 90 DAYS PLAN */}
          {activeTab === "plan90" && (
            <div className="space-y-6">
              <div className="bg-card rounded-2xl border border-border shadow-sm p-6 space-y-4">
                <div className="flex items-center justify-between border-b border-border pb-4">
                  <div>
                    <h2 className="text-base font-black text-foreground tracking-wide uppercase flex items-center gap-2">
                      <Calendar className="w-5 h-5 text-indigo-600" /> War Room 90-Day Strategic Plan
                    </h2>
                    <p className="text-xs text-muted-foreground mt-0.5">Quarterly engineering drawing issuance targets per discipline</p>
                  </div>
                  <div className="flex items-center gap-2 bg-indigo-50 px-3 py-1.5 rounded-xl border border-indigo-100 text-xs font-bold text-indigo-900">
                    <Target className="w-4 h-4 text-indigo-600" />
                    <span>Quarterly Target Horizon</span>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border border-border rounded-xl">
                    <thead className="bg-muted text-muted-foreground font-bold uppercase tracking-wider border-b border-border">
                      <tr>
                        <th className="py-3.5 px-4 border-b border-border">Sr No</th>
                        <th className="py-3.5 px-4 border-b border-border">Project ID</th>
                        <th className="py-3.5 px-4 border-b border-border">Project Name</th>
                        <th className="py-3.5 px-4 border-b border-border">Architecture</th>
                        <th className="py-3.5 px-4 border-b border-border">Structural</th>
                        <th className="py-3.5 px-4 border-b border-border">Mechanical</th>
                        <th className="py-3.5 px-4 border-b border-border">Electrical</th>
                        <th className="py-3.5 px-4 border-b border-border">PHE & FF</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border text-foreground font-medium">
                      {projects.map((row, idx) => {
                        const archCount = deliverables.filter(d => d.projectId === row.projectId && d.department === "Architecture" && isWithinDays(d.deadline, 90)).length;
                        const structCount = deliverables.filter(d => d.projectId === row.projectId && d.department === "Structural" && isWithinDays(d.deadline, 90)).length;
                        const mechCount = deliverables.filter(d => d.projectId === row.projectId && d.department === "Mechanical" && isWithinDays(d.deadline, 90)).length;
                        const elecCount = deliverables.filter(d => d.projectId === row.projectId && d.department === "Electrical" && isWithinDays(d.deadline, 90)).length;
                        const pheFfCount = deliverables.filter(d => d.projectId === row.projectId && d.department === "PHE&FF" && isWithinDays(d.deadline, 90)).length;
                        return (
                          <tr key={row.projectId} className="hover:bg-blue-50/40 transition-colors">
                            <td className="py-3.5 px-4 font-bold text-muted-foreground">{idx + 1}</td>
                            <td className="py-3.5 px-4 font-mono font-bold text-primary">{row.projectId}</td>
                            <td className="py-3.5 px-4 font-bold text-foreground">{row.projectName}</td>
                            <td className="py-3.5 px-4 font-mono">
                              <div
                                onClick={() => setViewingDeliverables({ projectId: row.projectId, projectName: row.projectName, department: "Architecture", filterType: "90day" })}
                                className="flex items-center gap-1.5 cursor-pointer hover:bg-blue-50/50 p-1 px-2 rounded font-bold text-primary group w-fit"
                                title="Click to view Architecture deliverables"
                              >
                                <span>{archCount}</span>
                                <Eye className="w-3.5 h-3.5 text-primary opacity-40 group-hover:opacity-100 transition-opacity" />
                              </div>
                            </td>
                            <td className="py-3.5 px-4 font-mono font-bold text-blue-700">
                              <div
                                onClick={() => setViewingDeliverables({ projectId: row.projectId, projectName: row.projectName, department: "Structural", filterType: "90day" })}
                                className="flex items-center gap-1.5 cursor-pointer hover:bg-blue-50/50 p-1 px-2 rounded font-bold text-blue-700 group w-fit"
                                title="Click to view Structural deliverables"
                              >
                                <span>{structCount}</span>
                                <Eye className="w-3.5 h-3.5 text-blue-700 opacity-40 group-hover:opacity-100 transition-opacity" />
                              </div>
                            </td>
                            <td className="py-3.5 px-4 font-mono">
                              <div
                                onClick={() => setViewingDeliverables({ projectId: row.projectId, projectName: row.projectName, department: "Mechanical", filterType: "90day" })}
                                className="flex items-center gap-1.5 cursor-pointer hover:bg-blue-50/50 p-1 px-2 rounded font-bold text-primary group w-fit"
                                title="Click to view Mechanical deliverables"
                              >
                                <span>{mechCount}</span>
                                <Eye className="w-3.5 h-3.5 text-primary opacity-40 group-hover:opacity-100 transition-opacity" />
                              </div>
                            </td>
                            <td className="py-3.5 px-4 font-mono font-bold text-amber-700">
                              <div
                                onClick={() => setViewingDeliverables({ projectId: row.projectId, projectName: row.projectName, department: "Electrical", filterType: "90day" })}
                                className="flex items-center gap-1.5 cursor-pointer hover:bg-blue-50/50 p-1 px-2 rounded font-bold text-amber-700 group w-fit"
                                title="Click to view Electrical deliverables"
                              >
                                <span>{elecCount}</span>
                                <Eye className="w-3.5 h-3.5 text-amber-700 opacity-40 group-hover:opacity-100 transition-opacity" />
                              </div>
                            </td>
                            <td className="py-3.5 px-4 font-mono">
                              <div
                                onClick={() => setViewingDeliverables({ projectId: row.projectId, projectName: row.projectName, department: "PHE&FF", filterType: "90day" })}
                                className="flex items-center gap-1.5 cursor-pointer hover:bg-blue-50/50 p-1 px-2 rounded font-bold text-primary group w-fit"
                                title="Click to view PHE & FF deliverables"
                              >
                                <span>{pheFfCount}</span>
                                <Eye className="w-3.5 h-3.5 text-primary opacity-40 group-hover:opacity-100 transition-opacity" />
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 3. 30 DAYS PLAN */}
          {activeTab === "plan30" && (
            <div className="space-y-6">
              <div className="bg-card rounded-2xl border border-border shadow-sm p-6 space-y-4">
                <div className="flex items-center justify-between border-b border-border pb-4">
                  <div>
                    <h2 className="text-base font-black text-foreground tracking-wide uppercase flex items-center gap-2">
                      <Clock className="w-5 h-5 text-emerald-600" /> War Room 30-Day Critical Path
                    </h2>
                    <p className="text-xs text-muted-foreground mt-0.5">High-priority monthly drawing deliverables and sign-offs</p>
                  </div>
                  <div className="flex items-center gap-2 bg-emerald-50 px-3 py-1.5 rounded-xl border border-emerald-100 text-xs font-bold text-emerald-900">
                    <Flame className="w-4 h-4 text-emerald-600 animate-pulse" />
                    <span>Monthly Critical Path</span>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border border-border rounded-xl">
                    <thead className="bg-muted text-muted-foreground font-bold uppercase tracking-wider border-b border-border">
                      <tr>
                        <th className="py-3.5 px-4 border-b border-border">Sr No</th>
                        <th className="py-3.5 px-4 border-b border-border">Project ID</th>
                        <th className="py-3.5 px-4 border-b border-border">Project Name</th>
                        <th className="py-3.5 px-4 border-b border-border">Architecture</th>
                        <th className="py-3.5 px-4 border-b border-border">Structural</th>
                        <th className="py-3.5 px-4 border-b border-border">Mechanical</th>
                        <th className="py-3.5 px-4 border-b border-border">Electrical</th>
                        <th className="py-3.5 px-4 border-b border-border">PHE & FF</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border text-foreground font-medium">
                      {projects.map((row, idx) => {
                        const archCount = deliverables.filter(d => d.projectId === row.projectId && d.department === "Architecture" && isWithinDays(d.deadline, 30)).length;
                        const structCount = deliverables.filter(d => d.projectId === row.projectId && d.department === "Structural" && isWithinDays(d.deadline, 30)).length;
                        const mechCount = deliverables.filter(d => d.projectId === row.projectId && d.department === "Mechanical" && isWithinDays(d.deadline, 30)).length;
                        const elecCount = deliverables.filter(d => d.projectId === row.projectId && d.department === "Electrical" && isWithinDays(d.deadline, 30)).length;
                        const pheFfCount = deliverables.filter(d => d.projectId === row.projectId && d.department === "PHE&FF" && isWithinDays(d.deadline, 30)).length;
                        return (
                          <tr key={row.projectId} className="hover:bg-blue-50/40 transition-colors">
                            <td className="py-3.5 px-4 font-bold text-muted-foreground">{idx + 1}</td>
                            <td className="py-3.5 px-4 font-mono font-bold text-primary">{row.projectId}</td>
                            <td className="py-3.5 px-4 font-bold text-foreground">{row.projectName}</td>
                            <td className="py-3.5 px-4 font-mono">
                              <div
                                onClick={() => setViewingDeliverables({ projectId: row.projectId, projectName: row.projectName, department: "Architecture", filterType: "30day" })}
                                className="flex items-center gap-1.5 cursor-pointer hover:bg-blue-50/50 p-1 px-2 rounded font-bold text-primary group w-fit"
                                title="Click to view Architecture deliverables"
                              >
                                <span>{archCount}</span>
                                <Eye className="w-3.5 h-3.5 text-primary opacity-40 group-hover:opacity-100 transition-opacity" />
                              </div>
                            </td>
                            <td className="py-3.5 px-4 font-mono font-bold text-blue-700">
                              <div
                                onClick={() => setViewingDeliverables({ projectId: row.projectId, projectName: row.projectName, department: "Structural", filterType: "30day" })}
                                className="flex items-center gap-1.5 cursor-pointer hover:bg-blue-50/50 p-1 px-2 rounded font-bold text-blue-700 group w-fit"
                                title="Click to view Structural deliverables"
                              >
                                <span>{structCount}</span>
                                <Eye className="w-3.5 h-3.5 text-blue-700 opacity-40 group-hover:opacity-100 transition-opacity" />
                              </div>
                            </td>
                            <td className="py-3.5 px-4 font-mono">
                              <div
                                onClick={() => setViewingDeliverables({ projectId: row.projectId, projectName: row.projectName, department: "Mechanical", filterType: "30day" })}
                                className="flex items-center gap-1.5 cursor-pointer hover:bg-blue-50/50 p-1 px-2 rounded font-bold text-primary group w-fit"
                                title="Click to view Mechanical deliverables"
                              >
                                <span>{mechCount}</span>
                                <Eye className="w-3.5 h-3.5 text-primary opacity-40 group-hover:opacity-100 transition-opacity" />
                              </div>
                            </td>
                            <td className="py-3.5 px-4 font-mono font-bold text-amber-700">
                              <div
                                onClick={() => setViewingDeliverables({ projectId: row.projectId, projectName: row.projectName, department: "Electrical", filterType: "30day" })}
                                className="flex items-center gap-1.5 cursor-pointer hover:bg-blue-50/50 p-1 px-2 rounded font-bold text-amber-700 group w-fit"
                                title="Click to view Electrical deliverables"
                              >
                                <span>{elecCount}</span>
                                <Eye className="w-3.5 h-3.5 text-amber-700 opacity-40 group-hover:opacity-100 transition-opacity" />
                              </div>
                            </td>
                            <td className="py-3.5 px-4 font-mono">
                              <div
                                onClick={() => setViewingDeliverables({ projectId: row.projectId, projectName: row.projectName, department: "PHE&FF", filterType: "30day" })}
                                className="flex items-center gap-1.5 cursor-pointer hover:bg-blue-50/50 p-1 px-2 rounded font-bold text-primary group w-fit"
                                title="Click to view PHE & FF deliverables"
                              >
                                <span>{pheFfCount}</span>
                                <Eye className="w-3.5 h-3.5 text-primary opacity-40 group-hover:opacity-100 transition-opacity" />
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 4. WEEKLY SCRUM */}
          {activeTab === "scrum" && (
            <div className="space-y-6">
              <div className="bg-card rounded-2xl border border-border shadow-sm p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <Kanban className="w-5 h-5 text-primary" />
                  <div>
                    <h2 className="text-sm font-black text-foreground uppercase">War Room Weekly Scrum & Interactive Kanban Board</h2>
                    <p className="text-caption text-muted-foreground">Live PostgreSQL Backend Synchronization • Add, Edit & Move Sprint Tasks</p>
                  </div>
                </div>

                <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-muted-foreground">Filter:</span>
                    <select
                      value={selectedScrumProject}
                      onChange={(e) => setSelectedScrumProject(e.target.value)}
                      className="bg-muted border border-border rounded-xl px-3 py-1.5 text-xs font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                    >
                      <option value="All">All War Room Projects</option>
                      {projects.map((p) => (
                        <option key={p.projectId} value={p.projectName}>
                          {p.projectName} ({p.projectId})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-muted-foreground">Dept:</span>
                    <select
                      value={scrumDeptFilter}
                      onChange={(e) => setScrumDeptFilter(e.target.value)}
                      className="bg-muted border border-border rounded-xl px-3 py-1.5 text-xs font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                    >
                      <option value="All">All Departments</option>
                      <option value="Architecture">Architecture</option>
                      <option value="Structural">Structural</option>
                      <option value="Mechanical">Mechanical</option>
                      <option value="Electrical">Electrical</option>
                      <option value="PHE&FF">PHE & FF</option>
                    </select>
                  </div>

                  <button
                    onClick={openCreateTaskModal}
                    className="flex items-center gap-1.5 px-3.5 py-1.5 bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold rounded-xl shadow-sm transition-all"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add Scrum Task</span>
                  </button>
                </div>
              </div>

              {/* Weekly Plan Matrix */}
              <div className="bg-card rounded-2xl border border-border shadow-sm p-6 space-y-3">
                <h3 className="text-xs font-black text-muted-foreground uppercase tracking-wider">Weekly Sprint Plan Matrix</h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border border-border rounded-xl">
                    <thead className="bg-muted text-muted-foreground font-bold uppercase tracking-wider border-b border-border">
                      <tr>
                        <th className="py-2.5 px-4">Sr No</th>
                        <th className="py-2.5 px-4">Project ID</th>
                        <th className="py-2.5 px-4">Project Name</th>
                        <th className="py-2.5 px-4">Architecture</th>
                        <th className="py-2.5 px-4">Structural</th>
                        <th className="py-2.5 px-4">Mechanical</th>
                        <th className="py-2.5 px-4">Electrical</th>
                        <th className="py-2.5 px-4">PHE & FF</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border text-foreground font-medium">
                      {projects.map((row, idx) => {
                        const archCount = deliverables.filter(d => d.projectId === row.projectId && d.department === "Architecture" && isWithinCurrentWeek(d.deadline)).length;
                        const structCount = deliverables.filter(d => d.projectId === row.projectId && d.department === "Structural" && isWithinCurrentWeek(d.deadline)).length;
                        const mechCount = deliverables.filter(d => d.projectId === row.projectId && d.department === "Mechanical" && isWithinCurrentWeek(d.deadline)).length;
                        const elecCount = deliverables.filter(d => d.projectId === row.projectId && d.department === "Electrical" && isWithinCurrentWeek(d.deadline)).length;
                        const pheFfCount = deliverables.filter(d => d.projectId === row.projectId && d.department === "PHE&FF" && isWithinCurrentWeek(d.deadline)).length;
                        return (
                          <tr key={row.projectId} className="hover:bg-blue-50/40 transition-colors">
                            <td className="py-2.5 px-4 font-bold text-muted-foreground">{idx + 1}</td>
                            <td className="py-2.5 px-4 font-mono font-bold text-primary">{row.projectId}</td>
                            <td className="py-2.5 px-4 font-bold text-foreground">{row.projectName}</td>
                            <td className="py-2.5 px-4 font-mono">
                              <div
                                onClick={() => setViewingDeliverables({ projectId: row.projectId, projectName: row.projectName, department: "Architecture", filterType: "weekly" })}
                                className="flex items-center gap-1.5 cursor-pointer hover:bg-blue-50/50 p-1 px-2 rounded font-bold text-primary group w-fit"
                                title="Click to view Architecture deliverables"
                              >
                                <span>{archCount}</span>
                                <Eye className="w-3.5 h-3.5 text-primary opacity-40 group-hover:opacity-100 transition-opacity" />
                              </div>
                            </td>
                            <td className="py-2.5 px-4 font-mono font-bold text-blue-700">
                              <div
                                onClick={() => setViewingDeliverables({ projectId: row.projectId, projectName: row.projectName, department: "Structural", filterType: "weekly" })}
                                className="flex items-center gap-1.5 cursor-pointer hover:bg-blue-50/50 p-1 px-2 rounded font-bold text-blue-700 group w-fit"
                                title="Click to view Structural deliverables"
                              >
                                <span>{structCount}</span>
                                <Eye className="w-3.5 h-3.5 text-blue-700 opacity-40 group-hover:opacity-100 transition-opacity" />
                              </div>
                            </td>
                            <td className="py-2.5 px-4 font-mono">
                              <div
                                onClick={() => setViewingDeliverables({ projectId: row.projectId, projectName: row.projectName, department: "Mechanical", filterType: "weekly" })}
                                className="flex items-center gap-1.5 cursor-pointer hover:bg-blue-50/50 p-1 px-2 rounded font-bold text-primary group w-fit"
                                title="Click to view Mechanical deliverables"
                              >
                                <span>{mechCount}</span>
                                <Eye className="w-3.5 h-3.5 text-primary opacity-40 group-hover:opacity-100 transition-opacity" />
                              </div>
                            </td>
                            <td className="py-2.5 px-4 font-mono font-bold text-amber-700">
                              <div
                                onClick={() => setViewingDeliverables({ projectId: row.projectId, projectName: row.projectName, department: "Electrical", filterType: "weekly" })}
                                className="flex items-center gap-1.5 cursor-pointer hover:bg-blue-50/50 p-1 px-2 rounded font-bold text-amber-700 group w-fit"
                                title="Click to view Electrical deliverables"
                              >
                                <span>{elecCount}</span>
                                <Eye className="w-3.5 h-3.5 text-amber-700 opacity-40 group-hover:opacity-100 transition-opacity" />
                              </div>
                            </td>
                            <td className="py-2.5 px-4 font-mono">
                              <div
                                onClick={() => setViewingDeliverables({ projectId: row.projectId, projectName: row.projectName, department: "PHE&FF", filterType: "weekly" })}
                                className="flex items-center gap-1.5 cursor-pointer hover:bg-blue-50/50 p-1 px-2 rounded font-bold text-primary group w-fit"
                                title="Click to view PHE & FF deliverables"
                              >
                                <span>{pheFfCount}</span>
                                <Eye className="w-3.5 h-3.5 text-primary opacity-40 group-hover:opacity-100 transition-opacity" />
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Interactive Kanban Columns */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {/* TO DO */}
                <div className="bg-muted/80 border border-border rounded-2xl p-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between pb-2 border-b border-border">
                    <span className="text-xs font-black text-foreground uppercase tracking-wider flex items-center gap-2">
                      <ListTodo className="w-4 h-4 text-muted-foreground" /> TO DO
                    </span>
                    <span className="bg-secondary text-foreground text-caption font-bold px-2.5 py-0.5 rounded-full">
                      {filteredScrumTasks.filter((t) => t.status === "TO DO" && (scrumDeptFilter === "All" || t.department === scrumDeptFilter)).length}
                    </span>
                  </div>

                  {filteredScrumTasks.filter((t) => t.status === "TO DO" && (scrumDeptFilter === "All" || t.department === scrumDeptFilter)).map((t) => (
                    <div key={t.id} className="bg-card p-4 rounded-xl border border-border shadow-sm hover:shadow-md transition-all space-y-2.5">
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
                <div className="bg-blue-50/80 border border-blue-200 rounded-2xl p-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between pb-2 border-b border-blue-200">
                    <span className="text-xs font-black text-blue-900 uppercase tracking-wider flex items-center gap-2">
                      <Clock className="w-4 h-4 text-blue-600" /> DOING
                    </span>
                    <span className="bg-blue-200 text-blue-900 text-caption font-bold px-2.5 py-0.5 rounded-full">
                      {filteredScrumTasks.filter(t => t.status === 'DOING' && (scrumDeptFilter === 'All' || t.department === scrumDeptFilter)).length}
                    </span>
                  </div>
                  {filteredScrumTasks.filter(t => t.status === 'DOING' && (scrumDeptFilter === 'All' || t.department === scrumDeptFilter)).map((t) => (
                    <div key={t.id} className="bg-card p-4 rounded-xl border border-blue-200 shadow-sm space-y-2.5">
                      <div className="flex items-center justify-between text-caption">
                        <span className="font-mono font-bold text-primary">{t.projectName} ({t.projectId})</span>
                        <span className="px-2 py-0.5 bg-blue-100 text-blue-800 font-semibold rounded">{t.department}</span>
                      </div>
                      <p className="text-xs font-semibold text-foreground leading-snug">{t.task}</p>
                      <div className="flex items-center justify-between text-caption text-muted-foreground pt-2 border-t border-border">
                        <span>👤 {t.assignedTo}</span>
                        <span className="text-caption text-blue-600 font-semibold">Started by: {(t as any).movedBy || t.department + ' HOD'}</span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* DONE */}
                <div className="bg-emerald-50/80 border border-emerald-200 rounded-2xl p-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between pb-2 border-b border-emerald-200">
                    <span className="text-xs font-black text-emerald-900 uppercase tracking-wider flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" /> DONE
                    </span>
                    <span className="bg-emerald-200 text-emerald-900 text-caption font-bold px-2.5 py-0.5 rounded-full">
                      {filteredScrumTasks.filter(t => t.status === 'DONE' && (scrumDeptFilter === 'All' || t.department === scrumDeptFilter)).length}
                    </span>
                  </div>
                  {filteredScrumTasks.filter(t => t.status === 'DONE' && (scrumDeptFilter === 'All' || t.department === scrumDeptFilter)).map((t) => (
                    <div key={t.id} className="bg-card p-4 rounded-xl border border-emerald-200 shadow-sm space-y-2.5 opacity-90">
                      <div className="flex items-center justify-between text-caption">
                        <span className="font-mono font-bold text-primary">{t.projectName} ({t.projectId})</span>
                        <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 font-semibold rounded">{t.department}</span>
                      </div>
                      <p className="text-xs font-semibold line-through text-muted-foreground leading-snug">{t.task}</p>
                      <div className="flex items-center justify-between text-caption text-emerald-700 pt-2 border-t border-border font-medium">
                        <span>👤 {t.assignedTo}</span>
                        <span className="flex items-center gap-1 font-bold text-caption"><CheckCircle2 className="w-3 h-3 text-emerald-600" /> Completed by: {(t as any).movedBy || t.department + ' HOD'}</span>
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
              <div className="bg-card rounded-2xl border border-border shadow-sm p-6 space-y-4">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-border pb-4">
                  <div>
                    <h2 className="text-base font-black text-foreground tracking-wide uppercase flex items-center gap-2">
                      <FileCheck className="w-5 h-5 text-primary" /> War Room Project WWW Sheet
                    </h2>
                    <p className="text-xs text-muted-foreground mt-0.5">Live PostgreSQL Backend Synchronization • <strong>W</strong>hat, <strong>B</strong>y <strong>W</strong>hen, <strong>B</strong>y <strong>W</strong>ho Action Tracker</p>
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      onClick={openCreateWwwModal}
                      className="flex items-center gap-1.5 px-3.5 py-2 bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold rounded-xl shadow-sm transition-all cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Add Action Item</span>
                    </button>
                    <div className="relative w-full sm:w-64">
                      <Search className="w-4 h-4 text-muted-foreground/70 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        placeholder="Search tasks, who or when..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full pl-9 pr-4 py-2 bg-muted border border-border rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-primary/20"
                      />
                    </div>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border border-border rounded-xl">
                    <thead className="bg-muted text-muted-foreground font-bold uppercase tracking-wider border-b border-border">
                      <tr>
                        <th className="py-3.5 px-4 border-b border-border">Sr No</th>
                        <th className="py-3.5 px-4 border-b border-border">Project ID</th>
                        <th className="py-3.5 px-4 border-b border-border">Project Name</th>
                        <th className="py-3.5 px-4 border-b border-border">WHAT (Deliverable / Action)</th>
                        <th className="py-3.5 px-4 border-b border-border">BY WHEN (Target Date)</th>
                        <th className="py-3.5 px-4 border-b border-border">BY WHO (Owner / Lead)</th>
                        <th className="py-3.5 px-4 border-b border-border">Status</th>
                        <th className="py-3.5 px-4 border-b border-border text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border text-foreground font-medium">
                      {wwwItems
                        .filter(r => !searchQuery || r.projectName.toLowerCase().includes(searchQuery.toLowerCase()) || r.what.toLowerCase().includes(searchQuery.toLowerCase()) || r.byWho.toLowerCase().includes(searchQuery.toLowerCase()))
                        .map((row, idx) => (
                          <tr key={row.id || idx} className="hover:bg-blue-50/40 transition-colors">
                            <td className="py-3.5 px-4 font-bold text-muted-foreground">{idx + 1}</td>
                            <td className="py-3.5 px-4 font-mono font-bold text-primary">{row.projectId}</td>
                            <td className="py-3.5 px-4 font-bold text-foreground">{row.projectName}</td>
                            <td className="py-3.5 px-4 font-semibold text-foreground">{row.what}</td>
                            <td className="py-3.5 px-4 font-mono text-blue-800 font-bold">{row.byWhen}</td>
                            <td className="py-3.5 px-4">{row.byWho}</td>
                            <td className="py-3.5 px-4">
                              <span className={`px-2.5 py-1 rounded-full text-caption font-bold ${
                                row.status === "Completed" ? "bg-emerald-100 text-emerald-700" : row.status === "In Progress" ? "bg-blue-100 text-blue-700" : "bg-amber-100 text-amber-700"
                              }`}>
                                {row.status}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-right">
                              <div className="flex items-center justify-end gap-2">
                                <button onClick={() => openEditWwwModal(row)} className="p-1 text-muted-foreground/70 hover:text-blue-600 rounded transition-colors" title="Edit Action Item">
                                  <Pencil className="w-4 h-4" />
                                </button>
                                <button onClick={() => handleDeleteWww(row.id)} className="p-1 text-muted-foreground/70 hover:text-rose-600 rounded transition-colors" title="Delete Action Item">
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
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
                                <div className="bg-card rounded-2xl border border-rose-200 shadow-sm p-6 space-y-4">
                                  <div className="flex items-center justify-between border-b border-rose-100 pb-4">
                                    <div>
                                      <h2 className="text-base font-black text-rose-800 tracking-wide uppercase flex items-center gap-2">
                                        <Clock className="w-5 h-5 text-rose-600" /> Overdue Deliverables Backlog
                                        <span className="ml-2 px-2.5 py-0.5 bg-rose-100 text-rose-700 rounded-full text-caption font-bold">{overdueItems.length} Overdue</span>
                                      </h2>
                                      <p className="text-xs text-rose-500 mt-0.5">Auto-generated from deliverables past deadline that are not yet Approved/Issued</p>
                                    </div>
                                  </div>
                                  <div className="overflow-x-auto">
                                    <table className="w-full text-left text-xs border border-rose-200 rounded-xl">
                                      <thead className="bg-rose-700 text-primary-foreground font-bold uppercase tracking-wider">
                                        <tr>
                                          <th className="py-3 px-4 border-b border-rose-700">Sr</th>
                                          <th className="py-3 px-4 border-b border-rose-700">Project</th>
                                          <th className="py-3 px-4 border-b border-rose-700">Drawing No</th>
                                          <th className="py-3 px-4 border-b border-rose-700">Description</th>
                                          <th className="py-3 px-4 border-b border-rose-700">Department</th>
                                          <th className="py-3 px-4 border-b border-rose-700">Status</th>
                                          <th className="py-3 px-4 border-b border-rose-700">Deadline</th>
                                          <th className="py-3 px-4 border-b border-rose-700">Days Overdue</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-rose-100 text-foreground font-medium">
                                        {overdueItems.map((d: any, idx: number) => {
                                          const dl = new Date(d.deadline);
                                          const daysOver = Math.ceil((today.getTime() - dl.getTime()) / (1000 * 60 * 60 * 24));
                                          return (
                                            <tr key={d.id || idx} className="hover:bg-rose-50/40 transition-colors">
                                              <td className="py-3 px-4 font-bold text-muted-foreground">{idx + 1}</td>
                                              <td className="py-3 px-4">
                                                <span className="font-mono font-bold text-primary">{d.projectId}</span>
                                                <span className="block text-caption text-muted-foreground">{d.projectName}</span>
                                              </td>
                                              <td className="py-3 px-4 font-mono font-bold text-foreground text-caption">{d.drawingNo}</td>
                                              <td className="py-3 px-4 font-semibold text-foreground">{d.description}</td>
                                              <td className="py-3 px-4">
                                                <span className="px-2 py-0.5 bg-indigo-100 text-indigo-800 rounded-full text-caption font-bold">{d.department}</span>
                                              </td>
                                              <td className="py-3 px-4">
                                                <span className={`px-2 py-0.5 rounded-full text-caption font-bold ${
                                                  d.status === "Pending" ? "bg-muted text-muted-foreground" : "bg-amber-100 text-amber-700"
                                                }`}>{d.status}</span>
                                              </td>
                                              <td className="py-3 px-4 font-mono text-rose-700 font-bold">{dl.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}</td>
                                              <td className="py-3 px-4">
                                                <span className={`px-2.5 py-1 rounded-full text-caption font-black ${
                                                  daysOver >= 7 ? "bg-rose-100 text-rose-700" : daysOver >= 3 ? "bg-amber-100 text-amber-700" : "bg-yellow-100 text-yellow-700"
                                                }`}>{daysOver} day{daysOver !== 1 ? "s" : ""}</span>
                                              </td>
                                            </tr>
                                          );
                                        })}
                                      </tbody>
                                    </table>
                                  </div>
                                </div>
                              );
                            })()}

                    <div className="bg-card rounded-2xl border border-border shadow-sm p-6 space-y-4">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-border pb-4">
                  <div>
                    <h2 className="text-base font-black text-foreground tracking-wide uppercase flex items-center gap-2">
                      <AlertTriangle className="w-5 h-5 text-amber-600" /> War Room Backlog & Premortem Analysis
                    </h2>
                    <p className="text-xs text-muted-foreground mt-0.5">Live PostgreSQL Backend Synchronization • Add, Edit & Manage Risk Mitigation Plans</p>
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      onClick={openCreatePremortemModal}
                      className="flex items-center gap-1.5 px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-primary-foreground text-xs font-bold rounded-xl shadow-sm transition-all cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Add Risk Item</span>
                    </button>
                    <div className="flex items-center gap-2 bg-amber-50 px-3 py-2 rounded-xl border border-amber-200 text-xs font-bold text-amber-900">
                      <ShieldAlert className="w-4 h-4 text-amber-600" />
                      <span>Risk Mitigation Hub</span>
                    </div>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border border-border rounded-xl">
                    <thead className="bg-muted text-muted-foreground font-bold uppercase tracking-wider border-b border-border">
                      <tr>
                        <th className="py-3.5 px-4 border-b border-border">Sr No</th>
                        <th className="py-3.5 px-4 border-b border-border">Project ID</th>
                        <th className="py-3.5 px-4 border-b border-border">Project Name</th>
                        <th className="py-3.5 px-4 border-b border-border">Identified Risk</th>
                        <th className="py-3.5 px-4 border-b border-border">Potential Failure Mode</th>
                        <th className="py-3.5 px-4 border-b border-border">Severity</th>
                        <th className="py-3.5 px-4 border-b border-border">Mitigation Plan</th>
                        <th className="py-3.5 px-4 border-b border-border">Risk Owner</th>
                        <th className="py-3.5 px-4 border-b border-border text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border text-foreground font-medium">
                      {premortems.map((row, idx) => (
                        <tr key={row.id || idx} className="hover:bg-blue-50/40 transition-colors">
                          <td className="py-3.5 px-4 font-bold text-muted-foreground">{idx + 1}</td>
                          <td className="py-3.5 px-4 font-mono font-bold text-primary">{row.projectId}</td>
                          <td className="py-3.5 px-4 font-bold text-foreground">{row.projectName}</td>
                          <td className="py-3.5 px-4 font-semibold text-foreground">{row.riskDescription}</td>
                          <td className="py-3.5 px-4 text-rose-700 font-medium">{row.potentialFailureMode}</td>
                          <td className="py-3.5 px-4">
                            <span className={`px-2.5 py-1 rounded-full text-caption font-bold ${
                              row.severity === "High" ? "bg-rose-100 text-rose-700" : row.severity === "Medium" ? "bg-amber-100 text-amber-700" : "bg-blue-100 text-blue-700"
                            }`}>
                              {row.severity}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-foreground">{row.mitigationPlan}</td>
                          <td className="py-3.5 px-4 font-semibold">{row.owner}</td>
                          <td className="py-3.5 px-4 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <button onClick={() => openEditPremortemModal(row)} className="p-1 text-muted-foreground/70 hover:text-blue-600 rounded transition-colors" title="Edit Risk Item">
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button onClick={() => handleDeletePremortem(row.id)} className="p-1 text-muted-foreground/70 hover:text-rose-600 rounded transition-colors" title="Delete Risk Item">
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 7. VENDOR MASTER DATA */}
          {activeTab === "vendor-master" && (
            <div className="bg-card rounded-2xl border border-border shadow-sm p-6">
              <MasterVendorsTable renderActions={renderActions} />
            </div>
          )}

        </div>
      </main>

      {/* ── CREATE PROJECT MODAL ── */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-card rounded-3xl border border-border shadow-2xl max-w-md w-full p-6 space-y-5 animate-in fade-in zoom-in duration-200">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-primary" />
                <h3 className="text-base font-extrabold text-foreground uppercase tracking-wide">Create New War Room Project</h3>
              </div>
              <button
                onClick={() => setIsCreateModalOpen(false)}
                className="p-1 text-muted-foreground/70 hover:text-foreground rounded-lg transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateProject} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-foreground uppercase tracking-wider mb-1">
                  Auto-Generated Project ID
                </label>
                <div className="flex items-center gap-2 bg-blue-50/70 border border-blue-200 px-3.5 py-2.5 rounded-xl text-xs font-mono font-bold text-primary">
                  <Lock className="w-4 h-4 text-blue-600" />
                  <span>{autoGeneratedProjectId}</span>
                  <span className="ml-auto text-caption text-blue-600 uppercase font-sans font-extrabold">4-Digit Auto Initial</span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground uppercase tracking-wider mb-1">
                  Project Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. M&M Chakan Phase 2"
                  value={newProjectName}
                  onChange={(e) => setNewProjectName(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-border rounded-xl text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 mb-4"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground uppercase tracking-wider mb-1">
                  Project ORG Code (4 Chars) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  maxLength={4}
                  placeholder="e.g. MNMP"
                  value={newProjectOrgCode}
                  onChange={(e) => setNewProjectOrgCode(e.target.value.toUpperCase().slice(0, 4))}
                  className="w-full px-3.5 py-2.5 border border-border rounded-xl text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 uppercase"
                />
              </div>

              <div className="p-3.5 bg-muted border border-border rounded-xl text-caption text-muted-foreground">
                💡 <strong>War Room Governance:</strong> Creating this project initializes row <code>{autoGeneratedProjectId}</code> across the War Room Master Baseline and reflects instantly in all HOD dashboards.
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-muted-foreground hover:bg-muted rounded-xl transition-all"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-primary text-primary-foreground text-xs font-bold rounded-xl shadow-md hover:bg-primary/90 transition-all flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>Create Project</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── SCRUM TASK MODAL ── */}
      {isTaskModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-card rounded-3xl border border-border shadow-2xl max-w-lg w-full p-6 space-y-5 animate-in fade-in zoom-in duration-200">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <Kanban className="w-5 h-5 text-primary" />
                <h3 className="text-base font-extrabold text-foreground uppercase tracking-wide">
                  {editingTask ? "Edit War Room Scrum Task" : "Add New Scrum Task"}
                </h3>
              </div>
              <button
                onClick={() => setIsTaskModalOpen(false)}
                className="p-1 text-muted-foreground/70 hover:text-foreground rounded-lg transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveScrumTask} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-foreground uppercase tracking-wider mb-1">
                  Task Title / Description <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Main Substation Single Line Diagram (SLD)"
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-border rounded-xl text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-foreground uppercase tracking-wider mb-1">
                    Project
                  </label>
                  <select
                    value={taskProjectId}
                    onChange={(e) => setTaskProjectId(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-border rounded-xl text-xs font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                  >
                    {projects.map((p) => (
                      <option key={p.projectId} value={p.projectId}>
                        {p.projectName} ({p.projectId})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-foreground uppercase tracking-wider mb-1">
                    Department
                  </label>
                  <select
                    value={taskDepartment}
                    onChange={(e) => setTaskDepartment(e.target.value as any)}
                    className="w-full px-3.5 py-2.5 border border-border rounded-xl text-xs font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                  >
                    <option value="Architecture">Architecture</option>
                    <option value="Structural">Structural</option>
                    <option value="Mechanical">Mechanical</option>
                    <option value="Electrical">Electrical</option>
                    <option value="PHE&FF">PHE & FF</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-foreground uppercase tracking-wider mb-1">
                    Assigned To (Person)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Rohan Patel"
                    value={taskAssignedTo}
                    onChange={(e) => setTaskAssignedTo(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-border rounded-xl text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-foreground uppercase tracking-wider mb-1">
                    Due Date
                  </label>
                  <input
                    type="date"
                    value={taskDueDate}
                    onChange={(e) => setTaskDueDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-border rounded-xl text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground uppercase tracking-wider mb-1">
                  Status Column
                </label>
                <select
                  value={taskStatus}
                  onChange={(e) => setTaskStatus(e.target.value as any)}
                  className="w-full px-3.5 py-2.5 border border-border rounded-xl text-xs font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                >
                  <option value="TO DO">TO DO</option>
                  <option value="DOING">DOING</option>
                  <option value="DONE">DONE</option>
                </select>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setIsTaskModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-muted-foreground hover:bg-muted rounded-xl transition-all"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-primary text-primary-foreground text-xs font-bold rounded-xl shadow-md hover:bg-primary/90 transition-all flex items-center gap-1.5"
                >
                  <Save className="w-4 h-4" />
                  <span>{editingTask ? "Update Task" : "Create Task"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── PREMORTEM MODAL ── */}
      {isPremortemModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-card rounded-3xl border border-border shadow-2xl max-w-lg w-full p-6 space-y-5 animate-in fade-in zoom-in duration-200">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-amber-600" />
                <h3 className="text-base font-extrabold text-foreground uppercase tracking-wide">
                  {editingPremortem ? "Edit Premortem Risk Item" : "Add New Premortem Risk Item"}
                </h3>
              </div>
              <button
                onClick={() => setIsPremortemModalOpen(false)}
                className="p-1 text-muted-foreground/70 hover:text-foreground rounded-lg transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSavePremortem} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-foreground uppercase tracking-wider mb-1">
                  Project
                </label>
                <select
                  value={riskProjectId}
                  onChange={(e) => setRiskProjectId(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-border rounded-xl text-xs font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                >
                  {projects.map((p) => (
                    <option key={p.projectId} value={p.projectId}>
                      {p.projectName} ({p.projectId})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground uppercase tracking-wider mb-1">
                  Identified Risk <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Delay in Heavy Machine Anchor Bolt Delivery"
                  value={riskDescription}
                  onChange={(e) => setRiskDescription(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-border rounded-xl text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-foreground uppercase tracking-wider mb-1">
                    Potential Failure Mode
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Foundation civil work halt"
                    value={potentialFailureMode}
                    onChange={(e) => setPotentialFailureMode(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-border rounded-xl text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-foreground uppercase tracking-wider mb-1">
                    Risk Severity
                  </label>
                  <select
                    value={riskSeverity}
                    onChange={(e) => setRiskSeverity(e.target.value as any)}
                    className="w-full px-3.5 py-2.5 border border-border rounded-xl text-xs font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                  >
                    <option value="High">High</option>
                    <option value="Medium">Medium</option>
                    <option value="Low">Low</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground uppercase tracking-wider mb-1">
                  Mitigation Plan
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Advance procurement from approved secondary vendor"
                  value={mitigationPlan}
                  onChange={(e) => setMitigationPlan(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-border rounded-xl text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground uppercase tracking-wider mb-1">
                  Risk Owner
                </label>
                <input
                  type="text"
                  placeholder="e.g. Procurement / PMG"
                  value={riskOwner}
                  onChange={(e) => setRiskOwner(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-border rounded-xl text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setIsPremortemModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-muted-foreground hover:bg-muted rounded-xl transition-all"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-amber-600 hover:bg-amber-700 text-primary-foreground text-xs font-bold rounded-xl shadow-md transition-all flex items-center gap-1.5"
                >
                  <Save className="w-4 h-4" />
                  <span>{editingPremortem ? "Update Risk Item" : "Create Risk Item"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── WWW SHEET ACTION ITEM MODAL (Connected to Backend API) ── */}
      {isWwwModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-card rounded-3xl border border-border shadow-2xl max-w-lg w-full p-6 space-y-5 animate-in fade-in zoom-in duration-200">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <FileCheck className="w-5 h-5 text-primary" />
                <h3 className="text-base font-extrabold text-foreground uppercase tracking-wide">
                  {editingWww ? "Edit WWW Action Item" : "Add New WWW Action Item"}
                </h3>
              </div>
              <button
                onClick={() => setIsWwwModalOpen(false)}
                className="p-1 text-muted-foreground/70 hover:text-foreground rounded-lg transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveWww} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-foreground uppercase tracking-wider mb-1">
                  Project
                </label>
                <select
                  value={wwwProjectId}
                  onChange={(e) => setWwwProjectId(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-border rounded-xl text-xs font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                >
                  {projects.map((p) => (
                    <option key={p.projectId} value={p.projectId}>
                      {p.projectName} ({p.projectId})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground uppercase tracking-wider mb-1">
                  WHAT (Deliverable / Action) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Machine Foundation Bolt Drawing Issuance"
                  value={wwwWhat}
                  onChange={(e) => setWwwWhat(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-border rounded-xl text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-foreground uppercase tracking-wider mb-1">
                    BY WHEN (Target Date)
                  </label>
                  <input
                    type="date"
                    value={wwwByWhen}
                    onChange={(e) => setWwwByWhen(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-border rounded-xl text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-foreground uppercase tracking-wider mb-1">
                    Status
                  </label>
                  <select
                    value={wwwStatus}
                    onChange={(e) => setWwwStatus(e.target.value as any)}
                    className="w-full px-3.5 py-2.5 border border-border rounded-xl text-xs font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                  >
                    <option value="Pending">Pending</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Completed">Completed</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground uppercase tracking-wider mb-1">
                  BY WHO (Owner / Lead)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Arjun Mehta (Structural)"
                  value={wwwByWho}
                  onChange={(e) => setWwwByWho(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-border rounded-xl text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setIsWwwModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-muted-foreground hover:bg-muted rounded-xl transition-all"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-primary text-primary-foreground text-xs font-bold rounded-xl shadow-md hover:bg-primary/90 transition-all flex items-center gap-1.5"
                >
                  <Save className="w-4 h-4" />
                  <span>{editingWww ? "Update Action Item" : "Create Action Item"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Master Vendor Detail View Modal */}
      {masterDetailVendor && masterDetailMeta && (
        <MasterVendorDetailScreen
          vendor={masterDetailVendor}
          masterVendor={masterDetailMeta as any}
          onClose={closeMasterVendorView}
        />
      )}

      {/* ── VIEW DELIVERABLES MODAL ── */}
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
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-card rounded-2xl shadow-2xl border border-border w-full max-w-4xl overflow-hidden animate-in fade-in zoom-in duration-200">
              <div className="bg-card border-b border-border p-5 flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold flex items-center gap-2 text-foreground">
                    <FileText className="w-5 h-5 text-amber-500" />
                    <span>{viewingDeliverables.department} Deliverables ({horizonLabel})</span>
                  </h3>
                  <p className="text-xs text-muted-foreground mt-1 font-medium">
                    Project: {viewingDeliverables.projectName} ({viewingDeliverables.projectId})
                  </p>
                </div>
                <button
                  onClick={() => setViewingDeliverables(null)}
                  className="text-muted-foreground/70 hover:text-foreground hover:bg-muted p-1.5 rounded-lg transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 max-h-[60vh] overflow-y-auto">
                {filtered.length === 0 ? (
                  <div className="text-center py-12 text-sm text-muted-foreground font-medium">
                    No deliverables found for this department on this project.
                  </div>
                ) : (
                  <div className="overflow-x-auto border border-border rounded-xl">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-muted text-muted-foreground font-semibold uppercase tracking-wider border-b border-border">
                        <tr>
                          <th className="py-3 px-4">Drawing No</th>
                          <th className="py-3 px-4">Description</th>
                          <th className="py-3 px-4">Deadline</th>
                          <th className="py-3 px-4">Set By</th>
                          <th className="py-3 px-4">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border font-medium text-foreground">
                        {filtered.map((d) => (
                          <tr key={d.id} className="hover:bg-blue-50/20 transition-colors">
                            <td className="py-3 px-4 font-mono font-bold text-primary">{d.drawingNo}</td>
                            <td className="py-3 px-4">{d.description}</td>
                            <td className="py-3 px-4 text-muted-foreground">
                              {d.deadline ? (
                                <span className="flex items-center gap-1">
                                  <Clock className="w-3.5 h-3.5 text-muted-foreground/70" />
                                  {d.deadline}
                                </span>
                              ) : (
                                <span className="text-muted-foreground/70 italic">Not set</span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-muted-foreground">{d.deadlineSetBy || "-"}</td>
                            <td className="py-3 px-4">
                              <span className={`px-2 py-0.5 rounded text-caption font-bold ${
                                d.status === "Approved"
                                  ? "bg-emerald-100 text-emerald-700"
                                  : d.status === "Under Review"
                                  ? "bg-amber-100 text-amber-700"
                                  : "bg-purple-100 text-purple-700"
                              }`}>
                                {d.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="bg-muted/75 border-t border-border px-6 py-4 flex items-center justify-between text-caption text-muted-foreground">
                <span>Total count: {filtered.length} deliverables</span>
                <button
                  onClick={() => setViewingDeliverables(null)}
                  className="px-4 py-2 bg-secondary hover:bg-secondary text-foreground font-bold rounded-lg transition-colors cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
