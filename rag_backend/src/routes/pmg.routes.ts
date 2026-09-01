import { Router, Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { authMiddleware, AuthRequest } from '../middleware/authMiddleware';
import { requireAuth, loadEmployeeContext, HrmsRequest } from '../middleware/rbac';
import { attachRlsDb } from '../middleware/rlsContext';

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
 * GET /api/pmg/projects
 * Returns all PMG Projects stored in PostgreSQL database
 */
router.get('/projects', async (req: Request, res: Response) => {
  try {
    const projects = await req.db!.pmgProject.findMany({
      orderBy: { projectId: 'asc' }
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

    return res.status(201).json({ success: true, project: newProject });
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

    const deliverables = await req.db!.pmgDeliverable.findMany({
      where: whereClause,
      orderBy: { srNo: 'asc' }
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
    const { drawingNo, description, department, projectId, projectName, deadline, status, deadlineSetBy } = req.body;

    if (!drawingNo || !drawingNo.trim() || !description || !description.trim()) {
      return res.status(400).json({ success: false, error: 'Drawing number and description are required' });
    }

    const count = await req.db!.pmgDeliverable.count();

    const newDeliverable = await req.db!.pmgDeliverable.create({
      data: {
        srNo: count + 1,
        drawingNo: drawingNo.trim(),
        description: description.trim(),
        department: department || 'Architecture',
        projectId: projectId || '1007',
        projectName: projectName || 'M&M Nagpur',
        deadline: deadline || '',
        status: status || 'Pending',
        deadlineSetBy: deadlineSetBy || null,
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
    const { drawingNo, description, department, projectId, projectName, deadline, status, deadlineSetBy } = req.body;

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

export default router;




