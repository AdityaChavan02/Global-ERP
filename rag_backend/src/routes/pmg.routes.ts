import { Router, Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { authMiddleware, AuthRequest } from '../middleware/authMiddleware';
import { requireAuth, loadEmployeeContext, HrmsRequest } from '../middleware/rbac';
import { attachRlsDb } from '../middleware/rlsContext';
import { NotificationService } from '../services/notification.service';
import { AuditService } from '../services/audit.service';

const router = Router();

// RBAC rollout: the whole PMG dashboard now requires authentication and
// runs its queries through the RLS-bound `req.db` client (Postgres
// row-level security enforces project visibility per pmg_project_access).
// A few system side-effects (the auto-sync of scrum tasks from
// deliverables, the one-time seed route) must ignore RLS and use
// `bypassPrisma` explicitly.
router.use(authMiddleware, requireAuth, attachRlsDb);

const isWithinCurrentWeek = (dateStr: string | undefined | null): boolean => {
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

const bypassPrisma = new PrismaClient();

/**
 * Fan a PMG event out to every PMG-department user (and skip the actor).
 * Best-effort - a notification failure must never fail the PMG write.
 */
async function notifyPmg(params: {
  type: string;
  title: string;
  body: string;
  relatedEntityType: string;
  relatedEntityId: string;
  dedupeKey: string;
  actorEmpno?: string | null;
  requiresAction?: boolean;
  severity?: 'info' | 'warning' | 'critical';
}) {
  try {
    const users = await bypassPrisma.user.findMany({ where: { department_id: 'dept-pmg' }, select: { employee_id: true } });
    const recipients = Array.from(new Set(users.map((u) => u.employee_id).filter(Boolean)))
      .filter((e) => e && e !== params.actorEmpno) as string[];
    await Promise.all(recipients.map((recipientEmployeeId) =>
      NotificationService.send({
        recipientEmployeeId,
        type: params.type,
        title: params.title,
        body: params.body,
        relatedEntityType: params.relatedEntityType,
        relatedEntityId: params.relatedEntityId,
        severity: params.severity ?? 'info',
        requiresAction: params.requiresAction ?? false,
        dedupeKey: params.dedupeKey,
      }),
    ));
  } catch (err) {
    console.error('[PMG Routes] notifyPmg failed:', err);
  }
}

// The five design drawing-register departments (values match
// pmg_deliverables.department) and Mechanical's sub-discipline bands.
// Kept in sync with Frontend/src/app/constants/designDepartment.ts.
const DESIGN_DEPARTMENTS = ['Architecture', 'Structural', 'Mechanical', 'Electrical', 'PHE&FF'] as const;
const MECHANICAL_BANDS = ['General', 'ELV', 'FireFighting', 'Instrumentation', 'Utility'] as const;

type ScopeInput = Record<string, boolean | { enabled?: boolean; bands?: string[] }>;

/**
 * Normalise a create/patch `scope` payload into the rows to write. A missing
 * payload means "every department in scope" (the historical default). Returns
 * `null` for departments left out.
 */
function scopeRowsFor(projectId: string, scope: ScopeInput | undefined, createdBy: string) {
  const rows: { projectId: string; department: string; subDisciplines: string[]; createdBy: string }[] = [];
  for (const dept of DESIGN_DEPARTMENTS) {
    const raw = scope ? scope[dept] : true; // no payload -> all in scope
    if (raw === undefined || raw === false) continue;
    let subDisciplines: string[] = [];
    if (dept === 'Mechanical' && typeof raw === 'object') {
      if (raw.enabled === false) continue;
      subDisciplines = Array.isArray(raw.bands)
        ? raw.bands.filter((b) => (MECHANICAL_BANDS as readonly string[]).includes(b))
        : [];
      // all bands checked (or none specified) collapses to "every band"
      if (subDisciplines.length === MECHANICAL_BANDS.length) subDisciplines = [];
    } else if (typeof raw === 'object') {
      if (raw.enabled === false) continue;
    }
    rows.push({ projectId, department: dept, subDisciplines, createdBy });
  }
  return rows;
}

/**
 * GET /api/pmg/projects
 * Returns all PMG Projects stored in PostgreSQL database
 */
router.get('/projects', async (req: Request, res: Response) => {
  try {
    const projects = await req.db!.pmgProject.findMany({
      orderBy: { projectId: 'asc' },
      include: { departmentScopes: { select: { department: true, subDisciplines: true } } },
    });
    return res.json({ success: true, projects });
  } catch (error: any) {
    console.error('[PMG Routes] Error fetching projects:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/pmg/my-projects
 * The dashboard home's "my projects" cards: every project the requesting
 * employee is staffed on (pmg_project_assignments), joined with the
 * project's own record and its latest billing/collection summary if one
 * exists. Authenticated per-route (not a blanket router.use) since every
 * other route in this file is intentionally unauthenticated today and this
 * one specifically needs to know which employee is asking.
 */
router.get('/my-projects', loadEmployeeContext, async (req: HrmsRequest, res: Response) => {
  try {
    if (!req.employee?.EMPNO) {
      return res.json({ success: true, projects: [] });
    }
    const db = req.db!;
    const assignments = await db.pmgProjectAssignment.findMany({ where: { employeeId: req.employee.EMPNO } });
    if (assignments.length === 0) {
      return res.json({ success: true, projects: [] });
    }
    const projectIds = assignments.map((a) => a.projectId);
    const [projects, billingEntries] = await Promise.all([
      db.pmgProject.findMany({ where: { projectId: { in: projectIds } } }),
      db.pmgBillingCollectionEntry.findMany({ where: { projectId: { in: projectIds } } }),
    ]);

    const roleByProjectId = new Map(assignments.map((a) => [a.projectId, a.role]));
    const billingByProjectId = new Map(billingEntries.map((b) => [b.projectId as string, b]));

    const result = projects.map((project) => {
      const billing = billingByProjectId.get(project.projectId);
      return {
        projectId: project.projectId,
        projectName: project.projectName,
        myRole: roleByProjectId.get(project.projectId) ?? null,
        totalDrawings: project.totalDrawings,
        status: billing?.status ?? null,
        currentOpenOrder: billing?.currentOpenOrder ?? null,
        location: billing?.location ?? null,
      };
    });

    return res.json({ success: true, projects: result });
  } catch (error: any) {
    console.error('[PMG Routes] Error fetching my-projects:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/pmg/projects
 * Auto-generates a 4-digit project ID starting from 1001 (or max+1) and creates a project
 */
router.post('/projects', async (req: Request, res: Response) => {
  try {
    const { projectName } = req.body;
    if (!projectName || !projectName.trim()) {
      return res.status(400).json({ success: false, error: 'Project name is required' });
    }

    // Auto-generate 4-digit numeric Project ID
    const allProjects = await req.db!.pmgProject.findMany({ select: { projectId: true } });
    let maxId = 1000;
    allProjects.forEach((p: { projectId: string }) => {
      const num = parseInt(p.projectId, 10);
      if (!isNaN(num) && num > maxId) {
        maxId = num;
      }
    });


    const newProjectId = String(maxId + 1);
    const count = await req.db!.pmgProject.count();

    const newProject = await req.db!.pmgProject.create({
      data: {
        srNo: count + 1,
        projectId: newProjectId,
        projectName: projectName.trim(),
        architecture: 0,
        structural: 0,
        mechanical: 0,
        electrical: 0,
        pheFf: 0,
        totalDrawings: 0,
      }
    });

    const newBillingEntry = await req.db!.pmgBillingCollectionEntry.create({
      data: {
        srNo: count + 1,
        projectId: newProjectId,
        projectName: projectName.trim(),
        portfolio: "Design",
        openingOrder: 0,
        currentOpenOrder: 0,
        status: "On Track"
      }
    });

    // Design department scope: PMG's checkbox selection from the create
    // dialog. No `scope` in the body means every department is in scope
    // (the historical default).
    const createdBy = (req as AuthRequest).user?.employee_id ?? 'pmg';
    const scopeRows = scopeRowsFor(newProjectId, req.body.scope, createdBy);
    if (scopeRows.length > 0) {
      await req.db!.pmgProjectDepartmentScope.createMany({ data: scopeRows });
    }

    const created = await req.db!.pmgProject.findUnique({
      where: { projectId: newProjectId },
      include: { departmentScopes: { select: { department: true, subDisciplines: true } } },
    });

    await AuditService.logAction({
      action: 'Created PMG Project',
      moduleName: 'PMG.Projects',
      recordId: newProjectId,
      newValue: { projectId: newProjectId, projectName: projectName.trim(), createdBy },
    });

    await notifyPmg({
      type: 'pmg_project_created',
      title: `New PMG project: ${newProjectId} ${projectName.trim()}`,
      body: `Created by ${createdBy}. Set the drawing register scope and deadlines.`,
      relatedEntityType: 'PmgProject',
      relatedEntityId: newProjectId,
      dedupeKey: `pmg-project-created:${newProjectId}`,
      actorEmpno: createdBy,
      requiresAction: true,
    });

    return res.status(201).json({ success: true, project: created ?? newProject });
  } catch (error: any) {
    console.error('[PMG Routes] Error creating project:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * PATCH /api/pmg/projects/:projectId
 * Updates department drawing count for a specific project
 */
router.patch('/projects/:projectId', async (req: Request, res: Response) => {
  try {
    const projectIdStr = Array.isArray(req.params.projectId) ? req.params.projectId[0] : req.params.projectId;
    const { 
      architecture, 
      structural, 
      mechanical, 
      electrical, 
      pheFf,
      leadArchitecture,
      leadStructural,
      leadMechanical,
      leadElectrical,
      leadPheFf
    } = req.body;

    const existing = await req.db!.pmgProject.findUnique({
      where: { projectId: projectIdStr }
    });

    if (!existing) {
      return res.status(404).json({ success: false, error: `Project ${projectIdStr} not found` });
    }

    const newArch = architecture !== undefined ? parseInt(architecture, 10) : existing.architecture;
    const newStruct = structural !== undefined ? parseInt(structural, 10) : existing.structural;
    const newMech = mechanical !== undefined ? parseInt(mechanical, 10) : existing.mechanical;
    const newElec = electrical !== undefined ? parseInt(electrical, 10) : existing.electrical;
    const newPhe = pheFf !== undefined ? parseInt(pheFf, 10) : existing.pheFf;

    const totalDrawings = newArch + newStruct + newMech + newElec + newPhe;

    const updated = await req.db!.pmgProject.update({
      where: { projectId: projectIdStr },
      data: {
        architecture: newArch,
        structural: newStruct,
        mechanical: newMech,
        electrical: newElec,
        pheFf: newPhe,
        totalDrawings,
        leadArchitecture: leadArchitecture !== undefined ? leadArchitecture : existing.leadArchitecture,
        leadStructural: leadStructural !== undefined ? leadStructural : existing.leadStructural,
        leadMechanical: leadMechanical !== undefined ? leadMechanical : existing.leadMechanical,
        leadElectrical: leadElectrical !== undefined ? leadElectrical : existing.leadElectrical,
        leadPheFf: leadPheFf !== undefined ? leadPheFf : existing.leadPheFf,
      }
    });

    return res.json({ success: true, project: updated });
  } catch (error: any) {
    console.error('[PMG Routes] Error updating project deliverables:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/pmg/projects/:projectId/scope
 * The design departments (and Mechanical bands) a project is in scope for.
 * RLS: PMG / admin / delivery, or a design caller for their own department.
 */
router.get('/projects/:projectId/scope', async (req: Request, res: Response) => {
  try {
    const projectId = Array.isArray(req.params.projectId) ? req.params.projectId[0] : req.params.projectId;
    const rows = await req.db!.pmgProjectDepartmentScope.findMany({
      where: { projectId },
      select: { department: true, subDisciplines: true },
    });
    return res.json({ success: true, scope: rows });
  } catch (error: any) {
    console.error('[PMG Routes] Error fetching project scope:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * PATCH /api/pmg/projects/:projectId/scope
 * PMG edits which design departments (and Mechanical bands) see a project.
 * Body: { scope: { Architecture: bool, Structural: bool,
 *                  Mechanical: { enabled: bool, bands: string[] },
 *                  Electrical: bool, "PHE&FF": bool } }
 * Replaces the project's scope wholesale. RLS enforces PMG/admin only.
 */
router.patch('/projects/:projectId/scope', async (req: Request, res: Response) => {
  try {
    const projectId = Array.isArray(req.params.projectId) ? req.params.projectId[0] : req.params.projectId;
    const project = await req.db!.pmgProject.findUnique({ where: { projectId } });
    if (!project) {
      return res.status(404).json({ success: false, error: `Project ${projectId} not found` });
    }
    if (!req.body || typeof req.body.scope !== 'object' || req.body.scope === null) {
      return res.status(400).json({ success: false, error: 'scope object is required' });
    }

    const createdBy = (req as AuthRequest).user?.employee_id ?? 'pmg';
    const wanted = scopeRowsFor(projectId, req.body.scope, createdBy);
    const wantedByDept = new Map(wanted.map((r) => [r.department, r]));

    const existing = await req.db!.pmgProjectDepartmentScope.findMany({ where: { projectId } });
    const existingByDept = new Map(existing.map((r) => [r.department, r]));

    // Remove departments no longer in scope.
    const toRemove = existing.filter((r) => !wantedByDept.has(r.department)).map((r) => r.id);
    if (toRemove.length > 0) {
      await req.db!.pmgProjectDepartmentScope.deleteMany({ where: { id: { in: toRemove } } });
    }
    // Upsert the rest (band list may have changed).
    for (const row of wanted) {
      const prior = existingByDept.get(row.department);
      if (prior) {
        await req.db!.pmgProjectDepartmentScope.update({
          where: { id: prior.id },
          data: { subDisciplines: row.subDisciplines },
        });
      } else {
        await req.db!.pmgProjectDepartmentScope.create({ data: row });
      }
    }

    const scope = await req.db!.pmgProjectDepartmentScope.findMany({
      where: { projectId },
      select: { department: true, subDisciplines: true },
    });

    await AuditService.logAction({
      action: 'Updated PMG Project Scope',
      moduleName: 'PMG.Projects',
      recordId: projectId,
      previousValue: { scope: existing.map((r) => r.department) },
      newValue: { scope: scope.map((r) => r.department) },
    });

    return res.json({ success: true, scope });
  } catch (error: any) {
    console.error('[PMG Routes] Error updating project scope:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/pmg/scrum-tasks
 * Retrieves all scrum tasks from database
 */
router.get('/scrum-tasks', async (req: Request, res: Response) => {
  try {
    const { department } = req.query;

    // Steps 1-4 keep the auto_deadline scrum tasks in sync with
    // deliverables. This is a system housekeeping job, not user data
    // entry, so it runs on the bypass client regardless of the caller's
    // project grants. The user only ever *sees* the subset RLS allows
    // (step 5, on req.db).
    const deliverableWhere: any = {};
    if (department && typeof department === 'string') {
      deliverableWhere.department = department;
    }
    const deliverables = await bypassPrisma.pmgDeliverable.findMany({
      where: deliverableWhere
    });

    const weeklyDeliverables = deliverables.filter(d => isWithinCurrentWeek(d.deadline));

    for (const del of weeklyDeliverables) {
      const existing = await bypassPrisma.pmgScrumTask.findFirst({
        where: { deliverableId: del.id }
      });
      const expectedTaskText = `${del.drawingNo}: ${del.description}`;

      if (!existing) {
        await bypassPrisma.pmgScrumTask.create({
          data: {
            projectId: del.projectId,
            projectName: del.projectName,
            task: expectedTaskText,
            department: del.department,
            assignedTo: 'Unassigned',
            dueDate: del.deadline || '',
            status: 'TO DO',
            source: 'auto_deadline',
            deliverableId: del.id,
            movedBy: ''
          }
        });
      } else {
        if (existing.task !== expectedTaskText || existing.dueDate !== del.deadline) {
          await bypassPrisma.pmgScrumTask.update({
            where: { id: existing.id },
            data: {
              task: expectedTaskText,
              dueDate: del.deadline || ''
            }
          });
        }
      }
    }

    const autoTasks = await bypassPrisma.pmgScrumTask.findMany({
      where: { source: 'auto_deadline' }
    });
    for (const task of autoTasks) {
      if (task.deliverableId) {
        const del = await bypassPrisma.pmgDeliverable.findUnique({
          where: { id: task.deliverableId }
        });
        if (!del || !isWithinCurrentWeek(del.deadline)) {
          if (task.status === 'TO DO' && task.assignedTo === 'Unassigned') {
            await bypassPrisma.pmgScrumTask.delete({
              where: { id: task.id }
            });
          }
        }
      }
    }

    // 5. Return the tasks this caller is allowed to see.
    const whereClause: any = {};
    if (department && typeof department === 'string') {
      whereClause.department = department;
    }
    const tasks = await req.db!.pmgScrumTask.findMany({
      where: whereClause,
      orderBy: { created_at: 'desc' }
    });

    return res.json({ success: true, tasks });
  } catch (error: any) {
    console.error('[PMG Routes] Error fetching scrum tasks:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/pmg/scrum-tasks
 * Creates a new scrum task in database
 */
router.post('/scrum-tasks', async (req: Request, res: Response) => {
  try {
    const { projectId, projectName, task, department, assignedTo, dueDate, status, source, deliverableId, movedBy } = req.body;
    if (!task || !task.trim()) {
      return res.status(400).json({ success: false, error: 'Task description is required' });
    }

    const newTask = await req.db!.pmgScrumTask.create({
      data: {
        projectId: projectId || '1000',
        projectName: projectName || 'General Project',
        task: task.trim(),
        department: department || 'Structural',
        assignedTo: assignedTo || 'Unassigned',
        dueDate: dueDate || '',
        status: status || 'TO DO',
        source: source || 'manual',
        deliverableId: deliverableId || null,
        movedBy: movedBy || null,
      }
    });

    return res.status(201).json({ success: true, task: newTask });
  } catch (error: any) {
    console.error('[PMG Routes] Error creating scrum task:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * PATCH /api/pmg/scrum-tasks/:id
 * Updates an existing scrum task in database
 */
router.patch('/scrum-tasks/:id', async (req: Request, res: Response) => {
  try {
    const idStr = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const { task, department, assignedTo, dueDate, status, projectId, projectName, source, deliverableId, movedBy } = req.body;

    const existing = await req.db!.pmgScrumTask.findUnique({ where: { id: idStr } });
    if (!existing) {
      return res.status(404).json({ success: false, error: `Task ${idStr} not found` });
    }

    const updated = await req.db!.pmgScrumTask.update({
      where: { id: idStr },
      data: {
        task: task !== undefined ? task : existing.task,
        department: department !== undefined ? department : existing.department,
        assignedTo: assignedTo !== undefined ? assignedTo : existing.assignedTo,
        dueDate: dueDate !== undefined ? dueDate : existing.dueDate,
        status: status !== undefined ? status : existing.status,
        projectId: projectId !== undefined ? projectId : existing.projectId,
        projectName: projectName !== undefined ? projectName : existing.projectName,
        source: source !== undefined ? source : existing.source,
        deliverableId: deliverableId !== undefined ? deliverableId : existing.deliverableId,
        movedBy: movedBy !== undefined ? movedBy : existing.movedBy,
      }
    });

    return res.json({ success: true, task: updated });
  } catch (error: any) {
    console.error('[PMG Routes] Error updating scrum task:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * DELETE /api/pmg/scrum-tasks/:id
 * Deletes a scrum task from database
 */
router.delete('/scrum-tasks/:id', async (req: Request, res: Response) => {
  try {
    const idStr = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    await req.db!.pmgScrumTask.delete({ where: { id: idStr } });
    return res.json({ success: true, message: `Task ${idStr} deleted successfully` });
  } catch (error: any) {
    console.error('[PMG Routes] Error deleting scrum task:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/pmg/premortems
 * Retrieves all premortem risk items from database
 */
router.get('/premortems', async (req: Request, res: Response) => {
  try {
    const premortems = await req.db!.pmgPremortem.findMany({
      orderBy: { srNo: 'asc' }
    });
    return res.json({ success: true, premortems });
  } catch (error: any) {
    console.error('[PMG Routes] Error fetching premortems:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/pmg/premortems
 * Creates a new premortem risk item in database
 */
router.post('/premortems', async (req: Request, res: Response) => {
  try {
    const { projectId, projectName, riskDescription, potentialFailureMode, severity, mitigationPlan, owner, targetDate } = req.body;
    if (!riskDescription || !riskDescription.trim()) {
      return res.status(400).json({ success: false, error: 'Risk description is required' });
    }

    const count = await req.db!.pmgPremortem.count();

    const newPremortem = await req.db!.pmgPremortem.create({
      data: {
        srNo: count + 1,
        projectId: projectId || '1000',
        projectName: projectName || 'General Project',
        riskDescription: riskDescription.trim(),
        potentialFailureMode: potentialFailureMode || 'Potential Delay',
        severity: severity || 'Medium',
        mitigationPlan: mitigationPlan || 'Standard Monitoring',
        owner: owner || 'PMG Lead',
        targetDate: targetDate || '',
      }
    });

    await notifyPmg({
      type: 'pmg_risk_added',
      title: `Premortem risk: ${newPremortem.projectName}`,
      body: `${newPremortem.severity} - ${newPremortem.riskDescription.slice(0, 180)}`,
      relatedEntityType: 'PmgPremortem',
      relatedEntityId: newPremortem.id,
      dedupeKey: `pmg-risk-added:${newPremortem.id}`,
      actorEmpno: (req as AuthRequest).user?.employee_id ?? null,
      requiresAction: true,
      severity: newPremortem.severity === 'High' ? 'critical' : 'warning',
    });

    return res.status(201).json({ success: true, premortem: newPremortem });
  } catch (error: any) {
    console.error('[PMG Routes] Error creating premortem:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * PATCH /api/pmg/premortems/:id
 * Updates an existing premortem risk item in database
 */
router.patch('/premortems/:id', async (req: Request, res: Response) => {
  try {
    const idStr = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const { riskDescription, potentialFailureMode, severity, mitigationPlan, owner, targetDate, projectId, projectName } = req.body;

    const existing = await req.db!.pmgPremortem.findUnique({ where: { id: idStr } });
    if (!existing) {
      return res.status(404).json({ success: false, error: `Premortem ${idStr} not found` });
    }

    const updated = await req.db!.pmgPremortem.update({
      where: { id: idStr },
      data: {
        riskDescription: riskDescription !== undefined ? riskDescription : existing.riskDescription,
        potentialFailureMode: potentialFailureMode !== undefined ? potentialFailureMode : existing.potentialFailureMode,
        severity: severity !== undefined ? severity : existing.severity,
        mitigationPlan: mitigationPlan !== undefined ? mitigationPlan : existing.mitigationPlan,
        owner: owner !== undefined ? owner : existing.owner,
        targetDate: targetDate !== undefined ? targetDate : existing.targetDate,
        projectId: projectId !== undefined ? projectId : existing.projectId,
        projectName: projectName !== undefined ? projectName : existing.projectName,
      }
    });

    return res.json({ success: true, premortem: updated });
  } catch (error: any) {
    console.error('[PMG Routes] Error updating premortem:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * DELETE /api/pmg/premortems/:id
 * Deletes a premortem risk item from database
 */
router.delete('/premortems/:id', async (req: Request, res: Response) => {
  try {
    const idStr = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    await req.db!.pmgPremortem.delete({ where: { id: idStr } });
    return res.json({ success: true, message: `Premortem ${idStr} deleted successfully` });
  } catch (error: any) {
    console.error('[PMG Routes] Error deleting premortem:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/pmg/www-items
 * Retrieves all WWW action tracker items from database
 */
router.get('/www-items', async (req: Request, res: Response) => {
  try {
    const wwwItems = await req.db!.pmgWwwItem.findMany({
      orderBy: { srNo: 'asc' }
    });
    return res.json({ success: true, wwwItems });
  } catch (error: any) {
    console.error('[PMG Routes] Error fetching WWW items:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/pmg/www-items
 * Creates a new WWW action item in database
 */
router.post('/www-items', async (req: Request, res: Response) => {
  try {
    const { projectId, projectName, what, byWhen, byWho, status } = req.body;
    if (!what || !what.trim()) {
      return res.status(400).json({ success: false, error: 'WHAT deliverable/action is required' });
    }

    const count = await req.db!.pmgWwwItem.count();

    const newWwwItem = await req.db!.pmgWwwItem.create({
      data: {
        srNo: count + 1,
        projectId: projectId || '1000',
        projectName: projectName || 'General Project',
        what: what.trim(),
        byWhen: byWhen || '',
        byWho: byWho || 'Unassigned',
        status: status || 'Pending',
      }
    });

    return res.status(201).json({ success: true, wwwItem: newWwwItem });
  } catch (error: any) {
    console.error('[PMG Routes] Error creating WWW item:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * PATCH /api/pmg/www-items/:id
 * Updates an existing WWW action item in database
 */
router.patch('/www-items/:id', async (req: Request, res: Response) => {
  try {
    const idStr = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const { what, byWhen, byWho, status, projectId, projectName } = req.body;

    const existing = await req.db!.pmgWwwItem.findUnique({ where: { id: idStr } });
    if (!existing) {
      return res.status(404).json({ success: false, error: `WWW item ${idStr} not found` });
    }

    const updated = await req.db!.pmgWwwItem.update({
      where: { id: idStr },
      data: {
        what: what !== undefined ? what : existing.what,
        byWhen: byWhen !== undefined ? byWhen : existing.byWhen,
        byWho: byWho !== undefined ? byWho : existing.byWho,
        status: status !== undefined ? status : existing.status,
        projectId: projectId !== undefined ? projectId : existing.projectId,
        projectName: projectName !== undefined ? projectName : existing.projectName,
      }
    });

    return res.json({ success: true, wwwItem: updated });
  } catch (error: any) {
    console.error('[PMG Routes] Error updating WWW item:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * DELETE /api/pmg/www-items/:id
 * Deletes a WWW action item from database
 */
router.delete('/www-items/:id', async (req: Request, res: Response) => {
  try {
    const idStr = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    await req.db!.pmgWwwItem.delete({ where: { id: idStr } });
    return res.json({ success: true, message: `WWW item ${idStr} deleted successfully` });
  } catch (error: any) {
    console.error('[PMG Routes] Error deleting WWW item:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/pmg/deliverables/weekly
 */
router.get('/deliverables/weekly', async (req: Request, res: Response) => {
  try {
    const { department } = req.query;
    const now = new Date();
    const dayOfWeek = now.getDay();
    const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const monday = new Date(now);
    monday.setDate(now.getDate() + mondayOffset);
    monday.setHours(0, 0, 0, 0);
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    sunday.setHours(23, 59, 59, 999);

    const mondayStr = monday.toISOString().split('T')[0];
    const sundayStr = sunday.toISOString().split('T')[0];

    const whereClause: any = {
      deadline: { gte: mondayStr, lte: sundayStr }
    };
    if (department && typeof department === 'string') {
      whereClause.department = department;
    }

    const deliverables = await req.db!.pmgDeliverable.findMany({
      where: whereClause,
      orderBy: { deadline: 'asc' }
    });

    return res.json({ success: true, deliverables, weekRange: { start: mondayStr, end: sundayStr } });
  } catch (error: any) {
    console.error('[PMG Routes] Error fetching weekly deliverables:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/pmg/deliverables/30-day
 */
router.get('/deliverables/30-day', async (req: Request, res: Response) => {
  try {
    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];
    const future = new Date(now);
    future.setDate(now.getDate() + 30);
    const futureStr = future.toISOString().split('T')[0];

    const deliverables = await req.db!.pmgDeliverable.findMany({
      where: {
        deadline: { gte: todayStr, lte: futureStr }
      },
      orderBy: { deadline: 'asc' }
    });

    return res.json({ success: true, deliverables, range: { start: todayStr, end: futureStr } });
  } catch (error: any) {
    console.error('[PMG Routes] Error fetching 30-day deliverables:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/pmg/deliverables/90-day
 */
router.get('/deliverables/90-day', async (req: Request, res: Response) => {
  try {
    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];
    const future = new Date(now);
    future.setDate(now.getDate() + 90);
    const futureStr = future.toISOString().split('T')[0];

    const deliverables = await req.db!.pmgDeliverable.findMany({
      where: {
        deadline: { gte: todayStr, lte: futureStr }
      },
      orderBy: { deadline: 'asc' }
    });

    return res.json({ success: true, deliverables, range: { start: todayStr, end: futureStr } });
  } catch (error: any) {
    console.error('[PMG Routes] Error fetching 90-day deliverables:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/pmg/deliverables
 * Retrieves deliverables/drawings from database (optional filters: projectId, department)
 */
router.get('/deliverables', async (req: Request, res: Response) => {
  try {
    const { projectId, department } = req.query;
    const whereClause: any = {};

    if (projectId && typeof projectId === 'string') {
      whereClause.projectId = projectId;
    }
    if (department && typeof department === 'string') {
      whereClause.department = department;
    }

    const rows = await req.db!.pmgDeliverable.findMany({
      where: whereClause,
      orderBy: { srNo: 'asc' },
      include: { revisions: true },
    });

    // Derive the drawing's "current revision" from pmg_drawing_revisions
    // (PmgDeliverable has no revision column of its own): the most recently
    // issued revision code, falling back to the latest planned one.
    const deliverables = rows.map(({ revisions, ...d }) => {
      const issued = revisions
        .filter((r) => r.issuedDate || r.isActual)
        .sort((a, b) => (b.issuedDate ?? '').localeCompare(a.issuedDate ?? ''));
      const planned = [...revisions].sort((a, b) => (b.plannedDate ?? '').localeCompare(a.plannedDate ?? ''));
      const current = issued[0] ?? planned[0];
      return { ...d, revision: current?.code };
    });

    return res.json({ success: true, deliverables });
  } catch (error: any) {
    console.error('[PMG Routes] Error fetching deliverables:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/pmg/deliverables
 * Creates a new deliverable/drawing item in database
 */
router.post('/deliverables', async (req: Request, res: Response) => {
  try {
    const {
      drawingNo, description, department, projectId, projectName, deadline, status, deadlineSetBy,
      sectionGroup, subDiscipline, totalDeliverables, remarks, createdBy,
    } = req.body;

    const dept = department || 'Architecture';
    const isDesignRegister = ['Architecture', 'Structural', 'Mechanical', 'Electrical', 'PHE&FF'].includes(dept);

    // The drawing register is edited as a spreadsheet: a new row starts blank
    // and is filled in place. Only require drawingNo + description for the
    // legacy single-form add path (non-design callers).
    if (!isDesignRegister && (!drawingNo || !drawingNo.trim() || !description || !description.trim())) {
      return res.status(400).json({ success: false, error: 'Drawing number and description are required' });
    }

    // srNo: next within this project + department (falls back to global count).
    const scoped = projectId
      ? await req.db!.pmgDeliverable.aggregate({ where: { projectId, department: dept }, _max: { srNo: true } })
      : null;
    const nextSrNo = (scoped?._max.srNo ?? (await req.db!.pmgDeliverable.count())) + 1;

    const newDeliverable = await req.db!.pmgDeliverable.create({
      data: {
        srNo: nextSrNo,
        drawingNo: (drawingNo ?? '').trim(),
        description: (description ?? '').trim(),
        department: dept,
        projectId: projectId || '1007',
        projectName: projectName || 'M&M Nagpur',
        deadline: deadline || '',
        status: status || 'Pending',
        deadlineSetBy: deadlineSetBy || null,
        // Design Department drawing-register fields (all optional).
        sectionGroup: sectionGroup ?? null,
        subDiscipline: subDiscipline ?? null,
        registerLayout: dept === 'Architecture' ? 'ARCH' : 'GFC',
        totalDeliverables: totalDeliverables ?? null,
        remarks: remarks ?? null,
        createdBy: createdBy ?? null,
      }
    });

    return res.status(201).json({ success: true, deliverable: newDeliverable });
  } catch (error: any) {
    console.error('[PMG Routes] Error creating deliverable:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * PATCH /api/pmg/deliverables/:id
 * Updates an existing deliverable/drawing item in database (e.g. setting deadlines)
 */
router.patch('/deliverables/:id', async (req: Request, res: Response) => {
  try {
    const idStr = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const {
      drawingNo, description, department, projectId, projectName, deadline, status, deadlineSetBy,
      sectionGroup, subDiscipline, totalDeliverables, registerLayout, remarks,
    } = req.body;

    const existing = await req.db!.pmgDeliverable.findUnique({ where: { id: idStr } });
    if (!existing) {
      return res.status(404).json({ success: false, error: `Deliverable ${idStr} not found` });
    }

    const updated = await req.db!.pmgDeliverable.update({
      where: { id: idStr },
      data: {
        drawingNo: drawingNo !== undefined ? drawingNo : existing.drawingNo,
        description: description !== undefined ? description : existing.description,
        department: department !== undefined ? department : existing.department,
        projectId: projectId !== undefined ? projectId : existing.projectId,
        projectName: projectName !== undefined ? projectName : existing.projectName,
        deadline: deadline !== undefined ? deadline : existing.deadline,
        status: status !== undefined ? status : existing.status,
        deadlineSetBy: deadlineSetBy !== undefined ? deadlineSetBy : existing.deadlineSetBy,
        sectionGroup: sectionGroup !== undefined ? sectionGroup : existing.sectionGroup,
        subDiscipline: subDiscipline !== undefined ? subDiscipline : existing.subDiscipline,
        totalDeliverables: totalDeliverables !== undefined ? totalDeliverables : existing.totalDeliverables,
        registerLayout: registerLayout !== undefined ? registerLayout : existing.registerLayout,
        remarks: remarks !== undefined ? remarks : existing.remarks,
      }
    });

    return res.json({ success: true, deliverable: updated });
  } catch (error: any) {
    console.error('[PMG Routes] Error updating deliverable:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * PATCH /api/pmg/deliverables/:id/deadline
 * specifically for HODs to set deadlines with ownership tracking
 */
router.patch('/deliverables/:id/deadline', async (req: Request, res: Response) => {
  try {
    const idStr = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const { deadline, deadlineSetBy } = req.body;

    const existing = await req.db!.pmgDeliverable.findUnique({ where: { id: idStr } });
    if (!existing) {
      return res.status(404).json({ success: false, error: `Deliverable ${idStr} not found` });
    }

    const updated = await req.db!.pmgDeliverable.update({
      where: { id: idStr },
      data: {
        deadline: deadline !== undefined ? deadline : existing.deadline,
        deadlineSetBy: deadlineSetBy || existing.deadlineSetBy,
      }
    });

    return res.json({ success: true, deliverable: updated });
  } catch (error: any) {
    console.error('[PMG Routes] Error updating deliverable deadline:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * DELETE /api/pmg/deliverables/:id
 * Deletes a deliverable from database
 */
router.delete('/deliverables/:id', async (req: Request, res: Response) => {
  try {
    const idStr = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    await req.db!.pmgDeliverable.delete({ where: { id: idStr } });
    return res.json({ success: true, message: `Deliverable ${idStr} deleted successfully` });
  } catch (error: any) {
    console.error('[PMG Routes] Error deleting deliverable:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/pmg/deliverables/seed
 * Seeds initial deliverable drawings matching the user's photo if database is empty
 */
router.post('/deliverables/seed', async (req: AuthRequest, res: Response) => {
  try {
    // One-time bulk seed: bypass RLS but restrict to admins.
    if (req.user?.role !== 'ADMIN') {
      return res.status(403).json({ success: false, error: 'Seeding is admin only' });
    }
    const count = await bypassPrisma.pmgDeliverable.count();
    if (count > 0) {
      const all = await bypassPrisma.pmgDeliverable.findMany({ orderBy: { srNo: 'asc' } });
      return res.json({ success: true, message: 'Already seeded', deliverables: all });
    }

    const initialDrawings = [
      { srNo: 1, drawingNo: '1007-CLT-00-AR-001', description: 'MASTER PLAN', department: 'Architecture', projectId: '1007', projectName: 'M&M Nagpur', deadline: '2026-08-15', status: 'Approved' },
      { srNo: 2, drawingNo: '1007-CLT-00-AR-002', description: 'PARKING LAYOUT', department: 'Architecture', projectId: '1007', projectName: 'M&M Nagpur', deadline: '2026-08-18', status: 'In Progress' },
      { srNo: 3, drawingNo: '1007-CLT-00-AR-003', description: 'COMPOUND WALL & RETAINING WALL DETAIL', department: 'Architecture', projectId: '1007', projectName: 'M&M Nagpur', deadline: '2026-08-20', status: 'Pending' },
      { srNo: 4, drawingNo: '1007-CLT-10-AR-001', description: 'DIESEL YARD', department: 'Architecture', projectId: '1007', projectName: 'M&M Nagpur', deadline: '2026-08-22', status: 'Approved' },
      { srNo: 5, drawingNo: '1007-CLT-10-AR-002', description: 'OIL STORAGE YARD', department: 'Architecture', projectId: '1007', projectName: 'M&M Nagpur', deadline: '2026-08-25', status: 'Pending' },
      { srNo: 6, drawingNo: '1007-CLT-10-AR-003', description: 'ROAD LAYOUT & SECTION', department: 'Architecture', projectId: '1007', projectName: 'M&M Nagpur', deadline: '2026-08-28', status: 'Pending' },
      { srNo: 7, drawingNo: '1007-CLT-01-AR-001', description: 'CHCE _GROUND FLOOR PLAN', department: 'Architecture', projectId: '1007', projectName: 'M&M Nagpur', deadline: '2026-08-30', status: 'In Progress' },
      { srNo: 8, drawingNo: '1007-CLT-01-AR-002', description: 'CHCE _MEZZANINE FLOOR PLAN', department: 'Architecture', projectId: '1007', projectName: 'M&M Nagpur', deadline: '2026-09-02', status: 'Pending' },
      { srNo: 9, drawingNo: '1007-CLT-01-AR-003', description: 'CHCE _ROOF PLAN', department: 'Architecture', projectId: '1007', projectName: 'M&M Nagpur', deadline: '2026-09-05', status: 'Pending' },
      { srNo: 10, drawingNo: '1007-CLT-01-AR-004', description: 'CHCE _SECTIONS', department: 'Architecture', projectId: '1007', projectName: 'M&M Nagpur', deadline: '2026-09-08', status: 'Pending' },
      { srNo: 11, drawingNo: '1007-CLT-01-AR-005', description: 'CHCE _ELEVATIONS', department: 'Architecture', projectId: '1007', projectName: 'M&M Nagpur', deadline: '2026-09-10', status: 'Pending' },
      { srNo: 12, drawingNo: '1007-CLT-01-AR-006', description: 'CHCE _TOILET DETAILS', department: 'Architecture', projectId: '1007', projectName: 'M&M Nagpur', deadline: '2026-09-12', status: 'Pending' },
      { srNo: 13, drawingNo: '1006-CLT-00-AR-001', description: 'MASTER PLAN', department: 'Architecture', projectId: '1006', projectName: 'M&M Chakan', deadline: '2026-08-20', status: 'Approved' },
      { srNo: 14, drawingNo: '1006-CLT-00-AR-002', description: 'PARKING LAYOUT', department: 'Architecture', projectId: '1006', projectName: 'M&M Chakan', deadline: '2026-08-22', status: 'In Progress' },
      { srNo: 15, drawingNo: '1007-CLT-00-ST-001', description: 'FOUNDATION LAYOUT & BOLT DETAILS', department: 'Structural', projectId: '1007', projectName: 'M&M Nagpur', deadline: '2026-08-16', status: 'Approved' },
      { srNo: 16, drawingNo: '1007-CLT-00-ME-001', description: 'HVAC DUCT LAYOUT & CHILLER PIPE ROUTING', department: 'Mechanical', projectId: '1007', projectName: 'M&M Nagpur', deadline: '2026-08-24', status: 'Pending' },
      { srNo: 17, drawingNo: '1007-CLT-00-EL-001', description: 'TRANSFORMER & SUBSTATION SINGLE LINE DIAGRAM', department: 'Electrical', projectId: '1007', projectName: 'M&M Nagpur', deadline: '2026-08-26', status: 'Pending' },
      { srNo: 18, drawingNo: '1007-CLT-00-PH-001', description: 'RAINWATER HARVESTING & FIRE HYDRANT SCHEMATIC', department: 'PHE&FF', projectId: '1007', projectName: 'M&M Nagpur', deadline: '2026-08-29', status: 'Pending' },
    ];

    await bypassPrisma.pmgDeliverable.createMany({ data: initialDrawings });
    const created = await bypassPrisma.pmgDeliverable.findMany({ orderBy: { srNo: 'asc' } });
    return res.status(201).json({ success: true, deliverables: created });
  } catch (error: any) {
    console.error('[PMG Routes] Error seeding deliverables:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});


/**
 * GET /api/pmg/weekly-updates
 * Retrieves weekly updates for a project and department
 */
router.get('/weekly-updates', async (req: Request, res: Response) => {
  try {
    const { projectId, department, weekIdentifier } = req.query;
    const filter: any = {};
    if (projectId) filter.projectId = projectId as string;
    if (department) filter.department = department as string;
    if (weekIdentifier) filter.weekIdentifier = weekIdentifier as string;

    const updates = await req.db!.pmgHodWeeklyUpdate.findMany({
      where: filter,
      orderBy: { createdAt: 'desc' }
    });
    return res.json({ success: true, updates });
  } catch (error: any) {
    console.error('[PMG Routes] Error fetching weekly updates:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/pmg/weekly-updates
 * Upserts a weekly update for a project, department, and week range
 */
router.post('/weekly-updates', async (req: Request, res: Response) => {
  try {
    const { projectId, department, weekIdentifier, currentStatus, upcomingPlan } = req.body;
    if (!projectId || !department || !weekIdentifier) {
      return res.status(400).json({ success: false, error: 'Missing required fields: projectId, department, weekIdentifier' });
    }

    const newUpdate = await req.db!.pmgHodWeeklyUpdate.upsert({
      where: {
        projectId_department_weekIdentifier: {
          projectId,
          department,
          weekIdentifier
        }
      },
      update: {
        currentStatus: currentStatus ?? '',
        upcomingPlan: upcomingPlan ?? ''
      },
      create: {
        projectId,
        department,
        weekIdentifier,
        currentStatus: currentStatus ?? '',
        upcomingPlan: upcomingPlan ?? ''
      }
    });

    return res.json({ success: true, update: newUpdate });
  } catch (error: any) {
    console.error('[PMG Routes] Error saving weekly update:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/pmg/delivery-remarks
 * Retrieves delivery head remarks
 */
router.get('/delivery-remarks', async (req: Request, res: Response) => {
  try {
    const { projectId, weekIdentifier } = req.query;
    const filter: any = {};
    if (projectId) filter.projectId = projectId as string;
    if (weekIdentifier) filter.weekIdentifier = weekIdentifier as string;

    const remarks = await req.db!.pmgDeliveryHeadRemark.findMany({
      where: filter,
      orderBy: { createdAt: 'desc' }
    });
    return res.json({ success: true, remarks });
  } catch (error: any) {
    console.error('[PMG Routes] Error fetching delivery remarks:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/pmg/delivery-remarks
 * Upserts a delivery head remark for a project and week range
 */
router.post('/delivery-remarks', async (req: Request, res: Response) => {
  try {
    const { projectId, weekIdentifier, remark } = req.body;
    if (!projectId || !weekIdentifier) {
      return res.status(400).json({ success: false, error: 'Missing required fields: projectId, weekIdentifier' });
    }

    const newRemark = await req.db!.pmgDeliveryHeadRemark.upsert({
      where: {
        projectId_weekIdentifier: {
          projectId,
          weekIdentifier
        }
      },
      update: {
        remark: remark ?? ''
      },
      create: {
        projectId,
        weekIdentifier,
        remark: remark ?? ''
      }
    });

    return res.json({ success: true, remark: newRemark });
  } catch (error: any) {
    console.error('[PMG Routes] Error saving delivery remark:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/pmg/billing-collection
 * Retrieves all billing collection entries with their months
 */
router.get('/billing-collection', async (req: Request, res: Response) => {
  try {
    const entries = await req.db!.pmgBillingCollectionEntry.findMany({
      include: { months: true },
      orderBy: { srNo: 'asc' }
    });
    return res.json({ success: true, entries });
  } catch (error: any) {
    console.error('[PMG Routes] Error fetching billing collection:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/pmg/billing-collection
 * Creates a new billing collection entry
 */
router.post('/billing-collection', async (req: Request, res: Response) => {
  try {
    const { srNo, projectId, projectName, location, portfolio, openingOrder, currentOpenOrder, balanceAsOf, status } = req.body;
    const newEntry = await req.db!.pmgBillingCollectionEntry.create({
      data: { srNo, projectId, projectName, location, portfolio, openingOrder, currentOpenOrder, balanceAsOf, status }
    });
    return res.json({ success: true, entry: { ...newEntry, months: [] } });
  } catch (error: any) {
    console.error('[PMG Routes] Error creating billing collection:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * PUT /api/pmg/billing-collection/:id
 * Updates a billing collection entry
 */
router.put('/billing-collection/:id', async (req: Request, res: Response) => {
  try {
    const { srNo, projectId, projectName, location, portfolio, openingOrder, currentOpenOrder, balanceAsOf, status } = req.body;
    const updated = await req.db!.pmgBillingCollectionEntry.update({
      where: { id: req.params.id as string },
      data: { srNo, projectId, projectName, location, portfolio, openingOrder, currentOpenOrder, balanceAsOf, status },
      include: { months: true }
    });
    return res.json({ success: true, entry: updated });
  } catch (error: any) {
    console.error('[PMG Routes] Error updating billing collection:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * DELETE /api/pmg/billing-collection/:id
 * Deletes a billing collection entry
 */
router.delete('/billing-collection/:id', async (req: Request, res: Response) => {
  try {
    await req.db!.pmgBillingCollectionEntry.delete({ where: { id: req.params.id as string } });
    return res.json({ success: true, message: 'Deleted' });
  } catch (error: any) {
    console.error('[PMG Routes] Error deleting billing collection:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/pmg/billing-collection/:id/months
 * Upserts a month amount for a billing collection entry
 */
router.post('/billing-collection/:id/months', async (req: Request, res: Response) => {
  try {
    const { metric, month, amount, isActual } = req.body;
    if (!metric || !month || amount === undefined) {
      return res.status(400).json({ success: false, error: 'Missing fields' });
    }
    const monthRecord = await req.db!.pmgBillingCollectionMonth.upsert({
      where: { entryId_metric_month: { entryId: req.params.id as string, metric, month } },
      update: { amount, isActual: !!isActual },
      create: { entryId: req.params.id as string, metric, month, amount, isActual: !!isActual }
    });
    return res.json({ success: true, month: monthRecord });
  } catch (error: any) {
    console.error('[PMG Routes] Error updating month:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});


/**
 * GET /api/pmg/access
 * Gets all project access rules
 */
router.get('/access', loadEmployeeContext, async (req: HrmsRequest, res: Response) => {
  try {
    const rules = await req.db!.pmgProjectAccess.findMany();
    return res.json({ success: true, access: rules });
  } catch (error: any) {
    console.error('[PMG Routes] Error getting access:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/pmg/access
 * PMG creates/updates a project access grant
 */
router.post('/access', loadEmployeeContext, async (req: HrmsRequest, res: Response) => {
  try {
    if (req.user?.department_id !== 'dept-pmg') {
      return res.status(403).json({ success: false, error: 'Only PMG can grant access' });
    }
    const { projectId, employeeId, visibilityLevel, canEdit } = req.body;

    const upserted = await req.db!.pmgProjectAccess.upsert({
      where: { projectId_employeeId: { projectId, employeeId } },
      update: { visibilityLevel, canEdit, grantedBy: req.user?.id || 'unknown' },
      create: { projectId, employeeId, visibilityLevel, canEdit, grantedBy: req.user?.id || 'unknown', isActive: true }
    });
    return res.json({ success: true, access: upserted });
  } catch (error: any) {
    console.error('[PMG Routes] Error granting access:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * PATCH /api/pmg/access/:id/toggle
 * HOD toggles the active status of an access grant
 */
router.patch('/access/:id/toggle', loadEmployeeContext, async (req: HrmsRequest, res: Response) => {
  try {
    const { isActive } = req.body;
    const ruleId = String(req.params.id);

    const rule = await req.db!.pmgProjectAccess.findUnique({ where: { id: ruleId } });
    if (!rule) return res.status(404).json({ success: false, error: 'Rule not found' });

    if (req.user?.department_id !== 'dept-pmg') {
      // RLS already restricts the row set to grants the caller manages
      // (their direct reports); this keeps the explicit 403 message.
      const emp = await bypassPrisma.employee.findUnique({ where: { EMPNO: rule.employeeId } });
      if (emp?.reportingManagerId !== req.user?.employee_id) {
         return res.status(403).json({ success: false, error: 'Only HOD or PMG can toggle this access' });
      }
    }

    const updated = await req.db!.pmgProjectAccess.update({
      where: { id: ruleId },
      data: { isActive }
    });
    return res.json({ success: true, access: updated });
  } catch (error: any) {
    console.error('[PMG Routes] Error toggling access:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────
// Design Department - drawing register (revisions live in pmg_drawing_revisions)
// RLS on pmg_deliverables / pmg_drawing_revisions already scopes every read
// and write to the caller's design sub-department (and Mechanical band), so
// these routes stay thin and run on req.db like the rest of the file.
//
// PMG stays derived: instead of a separate view, each drawing's `deadline`
// column is kept as a denormalised cache of "the next target date" - the
// earliest planned-but-not-issued revision, else the latest issued one. PMG's
// existing /deliverables, /30-day, /90-day and /deliverables/weekly endpoints
// read that column unchanged, so every register edit reflects in the PMG tabs
// with no PMG-side data entry.
// ─────────────────────────────────────────────────────────────────────────

/** Recompute pmg_deliverables.deadline from the drawing's revisions. */
async function syncDrawingDeadline(db: NonNullable<Request['db']>, drawingId: string): Promise<void> {
  const revs = await db.pmgDrawingRevision.findMany({ where: { drawingId } });
  if (revs.length === 0) return;
  const pending = revs
    .filter((r) => !r.issuedDate && r.plannedDate)
    .map((r) => r.plannedDate as string)
    .sort();
  const issued = revs
    .filter((r) => r.issuedDate)
    .map((r) => r.issuedDate as string)
    .sort();
  const nextDeadline = pending[0] ?? issued[issued.length - 1] ?? null;
  const allIssued = revs.every((r) => !!r.issuedDate);
  await db.pmgDeliverable.update({
    where: { id: drawingId },
    data: {
      deadline: nextDeadline ?? undefined,
      ...(allIssued ? { status: 'Issued' } : {}),
    },
  });
}

/**
 * GET /api/pmg/design/projects?department=Mechanical
 * Every project the caller's design department can work on (RLS-scoped):
 * projects it already has drawings on, PLUS projects PMG has put the
 * department in scope for but that have no register started yet - otherwise
 * a freshly-created project is invisible to the department and nobody can
 * add the first drawing.
 */
router.get('/design/projects', async (req: Request, res: Response) => {
  try {
    const department = typeof req.query.department === 'string' ? req.query.department : undefined;
    const where: any = {};
    if (department) where.department = department;

    const [drawingRows, scopeRows] = await Promise.all([
      req.db!.pmgDeliverable.findMany({
        where,
        select: { projectId: true },
        distinct: ['projectId'],
      }),
      // RLS on pmg_project_department_scope already limits a design caller to
      // rows for their own department (rls.design_dept_name() = department).
      department
        ? req.db!.pmgProjectDepartmentScope.findMany({ where: { department }, select: { projectId: true } })
        : Promise.resolve([] as { projectId: string }[]),
    ]);

    const projectIds = Array.from(
      new Set([...drawingRows.map((r) => r.projectId), ...scopeRows.map((r) => r.projectId)]),
    );
    const projects = projectIds.length
      ? await req.db!.pmgProject.findMany({ where: { projectId: { in: projectIds } }, orderBy: { projectId: 'asc' } })
      : [];

    // include a per-project drawing count for the caller's scope
    const counts = await req.db!.pmgDeliverable.groupBy({
      by: ['projectId'],
      where,
      _count: { _all: true },
    });
    const countByProject = new Map(counts.map((c) => [c.projectId, c._count._all]));

    return res.json({
      success: true,
      projects: projects.map((p) => ({
        projectId: p.projectId,
        projectName: p.projectName,
        drawingCount: countByProject.get(p.projectId) ?? 0,
      })),
    });
  } catch (error: any) {
    console.error('[PMG Routes] Error fetching design projects:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/pmg/design/my-register?projectId=1007&department=Mechanical
 * The drawing register for one project + sub-department: every visible
 * drawing row with its revisions[], grouped client-side by sectionGroup
 * (and subDiscipline for Mechanical).
 */
router.get('/design/my-register', async (req: Request, res: Response) => {
  try {
    const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : undefined;
    const department = typeof req.query.department === 'string' ? req.query.department : undefined;
    if (!projectId || !department) {
      return res.status(400).json({ success: false, error: 'projectId and department are required' });
    }

    const drawings = await req.db!.pmgDeliverable.findMany({
      where: { projectId, department },
      orderBy: [{ sectionGroup: 'asc' }, { srNo: 'asc' }],
      include: { revisions: { orderBy: [{ family: 'asc' }, { code: 'asc' }] } },
    });

    return res.json({ success: true, drawings });
  } catch (error: any) {
    console.error('[PMG Routes] Error fetching design register:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/pmg/design/pending?department=Mechanical
 * The sub-department dashboard's "items pending" panel, across every project
 * the caller can see (RLS-scoped): overdue revisions, drawings with no
 * revision planned yet, and the next few upcoming target dates.
 */
router.get('/design/pending', async (req: Request, res: Response) => {
  try {
    const department = typeof req.query.department === 'string' ? req.query.department : undefined;
    const where: any = {};
    if (department) where.department = department;

    const drawings = await req.db!.pmgDeliverable.findMany({
      where,
      include: { revisions: true },
    });

    const today = new Date().toISOString().split('T')[0];
    const overdue: any[] = [];
    const noPlan: any[] = [];
    const upcoming: any[] = [];

    for (const d of drawings) {
      const base = { drawingId: d.id, drawingNo: d.drawingNo, description: d.description, projectId: d.projectId, sectionGroup: d.sectionGroup, subDiscipline: d.subDiscipline };
      const planned = d.revisions.filter((r) => r.plannedDate && !r.issuedDate);
      if (d.status !== 'Approved' && d.revisions.length === 0) {
        noPlan.push(base);
      }
      for (const r of planned) {
        const item = { ...base, code: r.code, family: r.family, plannedDate: r.plannedDate };
        if ((r.plannedDate as string) < today) overdue.push(item);
        else upcoming.push(item);
      }
    }
    overdue.sort((a, b) => (a.plannedDate < b.plannedDate ? -1 : 1));
    upcoming.sort((a, b) => (a.plannedDate < b.plannedDate ? -1 : 1));

    return res.json({
      success: true,
      counts: { overdue: overdue.length, noPlan: noPlan.length, upcoming: upcoming.length },
      overdue: overdue.slice(0, 20),
      noPlan: noPlan.slice(0, 20),
      upcoming: upcoming.slice(0, 8),
    });
  } catch (error: any) {
    console.error('[PMG Routes] Error fetching design pending items:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/pmg/deliverables/:id/revisions
 * Add a revision sub-column to a drawing: { family, code, plannedDate?, createdBy? }
 */
router.post('/deliverables/:id/revisions', async (req: Request, res: Response) => {
  try {
    const drawingId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const { family, code, plannedDate, issuedDate, isActual, createdBy } = req.body;
    if (!family || !code) {
      return res.status(400).json({ success: false, error: 'family and code are required' });
    }

    const drawing = await req.db!.pmgDeliverable.findUnique({ where: { id: drawingId } });
    if (!drawing) {
      return res.status(404).json({ success: false, error: `Drawing ${drawingId} not found` });
    }

    const revision = await req.db!.pmgDrawingRevision.create({
      data: {
        drawingId,
        family,
        code,
        plannedDate: plannedDate ?? null,
        issuedDate: issuedDate ?? null,
        isActual: Boolean(isActual) || Boolean(issuedDate),
        createdBy: createdBy ?? null,
      },
    });
    await syncDrawingDeadline(req.db!, drawingId);

    return res.status(201).json({ success: true, revision });
  } catch (error: any) {
    if (error?.code === 'P2002') {
      return res.status(409).json({ success: false, error: 'That revision code already exists for this drawing' });
    }
    console.error('[PMG Routes] Error adding revision:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * PATCH /api/pmg/deliverables/:id/revisions/:revId
 * Edit a revision: set/clear plannedDate, or mark it issued
 * ({ issuedDate, isActual }).
 */
router.patch('/deliverables/:id/revisions/:revId', async (req: Request, res: Response) => {
  try {
    const revId = Array.isArray(req.params.revId) ? req.params.revId[0] : req.params.revId;
    const { plannedDate, issuedDate, isActual, code } = req.body;

    const existing = await req.db!.pmgDrawingRevision.findUnique({ where: { id: revId } });
    if (!existing) {
      return res.status(404).json({ success: false, error: `Revision ${revId} not found` });
    }

    const updated = await req.db!.pmgDrawingRevision.update({
      where: { id: revId },
      data: {
        plannedDate: plannedDate !== undefined ? plannedDate : existing.plannedDate,
        issuedDate: issuedDate !== undefined ? issuedDate : existing.issuedDate,
        isActual:
          isActual !== undefined
            ? Boolean(isActual)
            : issuedDate !== undefined
              ? Boolean(issuedDate)
              : existing.isActual,
        code: code !== undefined ? code : existing.code,
      },
    });
    await syncDrawingDeadline(req.db!, existing.drawingId);

    return res.json({ success: true, revision: updated });
  } catch (error: any) {
    console.error('[PMG Routes] Error updating revision:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * DELETE /api/pmg/deliverables/:id/revisions/:revId
 */
router.delete('/deliverables/:id/revisions/:revId', async (req: Request, res: Response) => {
  try {
    const revId = Array.isArray(req.params.revId) ? req.params.revId[0] : req.params.revId;
    const rev = await req.db!.pmgDrawingRevision.findUnique({ where: { id: revId } });
    await req.db!.pmgDrawingRevision.delete({ where: { id: revId } });
    if (rev) await syncDrawingDeadline(req.db!, rev.drawingId);
    return res.json({ success: true, message: `Revision ${revId} deleted` });
  } catch (error: any) {
    console.error('[PMG Routes] Error deleting revision:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────
// Design Department - QA/QC inspection log + materials procurement pipeline
// (pmg_design_inspections / pmg_design_materials). RLS already scopes every
// read and write to the caller's design department (and Mechanical band);
// PMG / admin / delivery read across any project they can see, and
// Procurement may additionally read materials. These were the June-era
// StructuralDashboard "Inspections" and "Materials" tabs, restored onto real
// tables so the routes stay thin and run on req.db like the rest of the file.
// ─────────────────────────────────────────────────────────────────────────

const INSPECTION_RESULTS = ['Pass', 'Fail', 'Conditional'];
const MATERIAL_STATUSES = ['Delivered', 'In Transit', 'Ordered', 'Pending'];

/** GET /api/pmg/design/inspections?projectId=1007&department=Structural */
router.get('/design/inspections', async (req: Request, res: Response) => {
  try {
    const { projectId, department } = req.query as Record<string, string | undefined>;
    const where: any = {};
    if (projectId) where.projectId = projectId;
    if (department) where.department = department;
    const rows = await req.db!.pmgDesignInspection.findMany({ where, orderBy: { inspectedOn: 'desc' } });
    return res.json({ success: true, inspections: rows });
  } catch (error: any) {
    console.error('[PMG Routes] Error fetching design inspections:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/** POST /api/pmg/design/inspections */
router.post('/design/inspections', async (req: Request, res: Response) => {
  try {
    const { projectId, department, subDiscipline, drawingId, inspectionType, result, inspector, inspectedOn, notes } = req.body;
    if (!projectId || !department || !inspectionType || !result || !inspector || !inspectedOn) {
      return res.status(400).json({ success: false, error: 'projectId, department, inspectionType, result, inspector and inspectedOn are required' });
    }
    if (!INSPECTION_RESULTS.includes(result)) {
      return res.status(400).json({ success: false, error: `result must be one of ${INSPECTION_RESULTS.join(', ')}` });
    }
    const createdBy = (req as AuthRequest).user?.employee_id ?? null;
    const row = await req.db!.pmgDesignInspection.create({
      data: {
        projectId, department,
        subDiscipline: subDiscipline ?? null,
        drawingId: drawingId ?? null,
        inspectionType, result, inspector, inspectedOn,
        notes: notes ?? null,
        createdBy,
      },
    });
    return res.status(201).json({ success: true, inspection: row });
  } catch (error: any) {
    console.error('[PMG Routes] Error creating design inspection:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/** PATCH /api/pmg/design/inspections/:id */
router.patch('/design/inspections/:id', async (req: Request, res: Response) => {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const data: any = {};
    for (const f of ['subDiscipline', 'drawingId', 'inspectionType', 'result', 'inspector', 'inspectedOn', 'notes'] as const) {
      if (f in req.body) data[f] = req.body[f];
    }
    if (data.result !== undefined && !INSPECTION_RESULTS.includes(data.result)) {
      return res.status(400).json({ success: false, error: `result must be one of ${INSPECTION_RESULTS.join(', ')}` });
    }
    const row = await req.db!.pmgDesignInspection.update({ where: { id }, data });
    return res.json({ success: true, inspection: row });
  } catch (error: any) {
    console.error('[PMG Routes] Error updating design inspection:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/** DELETE /api/pmg/design/inspections/:id */
router.delete('/design/inspections/:id', async (req: Request, res: Response) => {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    await req.db!.pmgDesignInspection.delete({ where: { id } });
    return res.json({ success: true, message: `Inspection ${id} deleted` });
  } catch (error: any) {
    console.error('[PMG Routes] Error deleting design inspection:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/** GET /api/pmg/design/materials?projectId=1007&department=Structural */
router.get('/design/materials', async (req: Request, res: Response) => {
  try {
    const { projectId, department } = req.query as Record<string, string | undefined>;
    const where: any = {};
    if (projectId) where.projectId = projectId;
    if (department) where.department = department;
    const rows = await req.db!.pmgDesignMaterial.findMany({ where, orderBy: { created_at: 'desc' } });
    return res.json({ success: true, materials: rows });
  } catch (error: any) {
    console.error('[PMG Routes] Error fetching design materials:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/** POST /api/pmg/design/materials */
router.post('/design/materials', async (req: Request, res: Response) => {
  try {
    const { projectId, department, subDiscipline, materialName, grade, quantity, unit, supplier, vendorId, deliveryDate, status } = req.body;
    if (!projectId || !department || !materialName) {
      return res.status(400).json({ success: false, error: 'projectId, department and materialName are required' });
    }
    if (status !== undefined && !MATERIAL_STATUSES.includes(status)) {
      return res.status(400).json({ success: false, error: `status must be one of ${MATERIAL_STATUSES.join(', ')}` });
    }
    const createdBy = (req as AuthRequest).user?.employee_id ?? null;
    const row = await req.db!.pmgDesignMaterial.create({
      data: {
        projectId, department,
        subDiscipline: subDiscipline ?? null,
        materialName,
        grade: grade ?? null,
        quantity: quantity ?? null,
        unit: unit ?? null,
        supplier: supplier ?? null,
        vendorId: vendorId ?? null,
        deliveryDate: deliveryDate ?? null,
        status: status ?? 'Pending',
        createdBy,
      },
    });
    return res.status(201).json({ success: true, material: row });
  } catch (error: any) {
    console.error('[PMG Routes] Error creating design material:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/** PATCH /api/pmg/design/materials/:id */
router.patch('/design/materials/:id', async (req: Request, res: Response) => {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const data: any = {};
    for (const f of ['subDiscipline', 'materialName', 'grade', 'quantity', 'unit', 'supplier', 'vendorId', 'deliveryDate', 'status'] as const) {
      if (f in req.body) data[f] = req.body[f];
    }
    if (data.status !== undefined && !MATERIAL_STATUSES.includes(data.status)) {
      return res.status(400).json({ success: false, error: `status must be one of ${MATERIAL_STATUSES.join(', ')}` });
    }
    const row = await req.db!.pmgDesignMaterial.update({ where: { id }, data });
    return res.json({ success: true, material: row });
  } catch (error: any) {
    console.error('[PMG Routes] Error updating design material:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/** DELETE /api/pmg/design/materials/:id */
router.delete('/design/materials/:id', async (req: Request, res: Response) => {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    await req.db!.pmgDesignMaterial.delete({ where: { id } });
    return res.json({ success: true, message: `Material ${id} deleted` });
  } catch (error: any) {
    console.error('[PMG Routes] Error deleting design material:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

export default router;




