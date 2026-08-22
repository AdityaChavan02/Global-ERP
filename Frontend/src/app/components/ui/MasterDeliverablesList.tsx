import React, { useEffect, useState } from "react";
import { Folder, ChevronRight, ChevronDown, Flag, User, Clock, CheckCircle } from "lucide-react";

interface Deliverable {
  id: string;
  projectId: string;
  taskId: string;
  title: string;
  status: string;
  progress: number;
  startDate: string;
  endDate: string;
  assignedTo?: string;
  department: string;
}

interface Project {
  projectId: string;
  projectName: string;
  department_id: string;
}

export function MasterDeliverablesList() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [deliverables, setDeliverables] = useState<Deliverable[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedProjects, setExpandedProjects] = useState<Set<string>>(new Set());

  useEffect(() => {
    async function fetchData() {
      try {
        setLoading(true);
        // In a real app, this would hit the backend. For now, fetch from local storage as the app does elsewhere.
        const projData = localStorage.getItem("pmg_projects_v3");
        const parsedProjects: Project[] = projData ? JSON.parse(projData) : [];
        setProjects(parsedProjects);

        const delivData = localStorage.getItem("pmg_deliverables");
        const parsedDeliverables: Deliverable[] = delivData ? JSON.parse(delivData) : [];
        setDeliverables(parsedDeliverables);
      } catch (err) {
        console.error("Failed to load deliverables:", err);
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, []);

  const toggleProject = (projectId: string) => {
    const newSet = new Set(expandedProjects);
    if (newSet.has(projectId)) newSet.delete(projectId);
    else newSet.add(projectId);
    setExpandedProjects(newSet);
  };

  const getStatusColor = (status: string) => {
    switch (status?.toLowerCase()) {
      case 'completed': return 'bg-emerald-100 text-emerald-700 border-emerald-200';
      case 'in progress': return 'bg-blue-100 text-blue-700 border-blue-200';
      case 'blocked': return 'bg-rose-100 text-rose-700 border-rose-200';
      default: return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-slate-500">Loading master deliverable list...</div>;
  }

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
      <div className="bg-slate-50 border-b border-slate-200 px-6 py-4 flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-slate-800">Master Deliverable List</h2>
          <p className="text-xs text-slate-500 mt-1">Cross-departmental view of all active deliverables.</p>
        </div>
      </div>
      
      <div className="p-4">
        {projects.length === 0 ? (
          <div className="text-center py-10 text-slate-500 text-sm">No projects found.</div>
        ) : (
          <div className="flex flex-col gap-3">
            {projects.map((project) => {
              const projectDeliverables = deliverables.filter(d => d.projectId === project.projectId);
              const isExpanded = expandedProjects.has(project.projectId);

              return (
                <div key={project.projectId} className="border border-slate-200 rounded-xl overflow-hidden">
                  {/* Project Header (Collapsible) */}
                  <div 
                    onClick={() => toggleProject(project.projectId)}
                    className="flex items-center gap-3 px-4 py-3 bg-slate-50 hover:bg-slate-100 cursor-pointer transition-colors"
                  >
                    {isExpanded ? <ChevronDown className="w-5 h-5 text-slate-400" /> : <ChevronRight className="w-5 h-5 text-slate-400" />}
                    <div className="flex-1 flex items-center gap-3">
                      <div className="p-1.5 bg-blue-100 text-blue-700 rounded-lg">
                        <Folder className="w-4 h-4" />
                      </div>
                      <span className="font-bold text-sm text-slate-800">{project.projectId} - {project.projectName}</span>
                      <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-600 text-[10px] font-bold">
                        {projectDeliverables.length} Deliverables
                      </span>
                    </div>
                  </div>

                  {/* Deliverables List (Subtasks) */}
                  {isExpanded && (
                    <div className="border-t border-slate-200 divide-y divide-slate-100">
                      {projectDeliverables.length === 0 ? (
                        <div className="px-12 py-4 text-xs text-slate-400 italic">No deliverables assigned yet.</div>
                      ) : (
                        projectDeliverables.map(deliv => (
                          <div key={deliv.id} className="flex items-center gap-4 px-12 py-3 hover:bg-slate-50/50 transition-colors group">
                            <div className="flex-1 flex flex-col gap-1">
                              <span className="text-sm font-medium text-slate-700">{deliv.title}</span>
                              <div className="flex items-center gap-3 text-[10px] font-medium text-slate-400">
                                <span className="flex items-center gap-1"><Flag className="w-3 h-3" /> {deliv.department}</span>
                                {deliv.assignedTo && <span className="flex items-center gap-1"><User className="w-3 h-3" /> {deliv.assignedTo}</span>}
                                <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {deliv.endDate}</span>
                              </div>
                            </div>
                            
                            <div className="flex items-center gap-4">
                              <div className="w-24 bg-slate-100 rounded-full h-1.5 overflow-hidden">
                                <div className="bg-blue-600 h-full rounded-full" style={{ width: \`\${deliv.progress}%\` }} />
                              </div>
                              <span className="text-xs font-bold text-slate-500 w-8">{deliv.progress}%</span>
                              <span className={\`px-2.5 py-1 rounded-full text-[10px] font-bold border \${getStatusColor(deliv.status)}\`}>
                                {deliv.status}
                              </span>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
