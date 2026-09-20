import { Router, Request, Response } from "express";
import { PrismaClient } from "@prisma/client";
import { authMiddleware, AuthRequest } from "../middleware/authMiddleware";
import { requireAuth } from "../middleware/rbac";
import { attachRlsDb } from "../middleware/rlsContext";
import { formatTaskText, determineTaskType } from "../controllers/tasksController";

const bypassPrisma = new PrismaClient();

// ── Task management (ClickUp-style) ───────────────────────────────────────
// A general task system: List / Board / Calendar / Gantt views, subtasks,
// checklists, comments and an activity feed. Every query runs through the
// RLS-bound `req.db` client, so visibility (creator / assignee / project /
// head) is enforced by Postgres, not here.

const router = Router();
router.use(authMiddleware, requireAuth, attachRlsDb);

/**
 * GET /api/tasks/directory
 * Lightweight { EMPNO, name } list of active employees, for the assignee
 * picker. Any authenticated user; names only. Uses the bypass client on
 * purpose -- Employee is RLS-locked to HR, but a task assignee list needs
 * to name anyone.
 */
router.get("/directory", async (_req: Request, res: Response) => {
  try {
    const rows = await bypassPrisma.employee.findMany({
      where: { status: "ACTIVE" },
      select: { EMPNO: true, name: true, department: true, photoDataUrl: true },
      orderBy: { name: "asc" },
    });
    return res.json({ success: true, employees: rows });
  } catch (error: any) {
    console.error("[Tasks] directory error:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

const empno = (req: Request) => (req as AuthRequest).user?.employee_id ?? (req as AuthRequest).user?.empno ?? "";

const TASK_INCLUDE = {
  assignees: { select: { employeeId: true, assignedAt: true } },
  checklist: { orderBy: { orderKey: "asc" as const } },
  timeEntries: { select: { durationSeconds: true } },
  _count: { select: { subtasks: true, comments: true } },
};

/** Append one row to the task's activity feed. Never throws into the caller. */
async function logActivity(
  db: NonNullable<Request["db"]>,
  taskId: string,
  actorEmpno: string,
  kind: string,
  fromValue?: string | null,
  toValue?: string | null,
) {
  try {
    await db.taskActivity.create({ data: { taskId, actorEmpno, kind, fromValue: fromValue ?? null, toValue: toValue ?? null } });
  } catch (e) {
    console.error("[Tasks] activity log failed:", e);
  }
}

/**
 * GET /api/tasks
 * ?projectId=1007      only that project's tasks
 * ?scope=mine          only tasks I created or am assigned to (default: everything RLS allows)
 * ?parentTaskId=<id>   subtasks of one task
 * ?includeArchived=1
 * Returns top-level tasks (parentTaskId = null) unless parentTaskId is given.
 */
router.get("/", async (req: Request, res: Response) => {
  try {
    const me = empno(req);
    const { projectId, scope, parentTaskId, includeArchived, assigneeIds } = req.query as Record<string, string>;
    const where: any = {};
    if (parentTaskId) where.parentTaskId = parentTaskId;
    else where.parentTaskId = null;
    if (projectId) where.projectId = projectId;
    if (!includeArchived) where.archivedAt = null;
    if (scope === "mine") {
      where.OR = [{ createdBy: me }, { assignees: { some: { employeeId: me } } }];
    } else if (assigneeIds) {
      const ids = assigneeIds.split(",");
      where.assignees = { some: { employeeId: { in: ids } } };
    }
    const tasks = await req.db!.task.findMany({
      where,
      include: TASK_INCLUDE,
      orderBy: [{ orderKey: "asc" }, { created_at: "asc" }],
    });
    return res.json({ success: true, tasks });
  } catch (error: any) {
    console.error("[Tasks] list error:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/** GET /api/tasks/:id - full detail incl. subtasks, checklist, comments, activity. */
router.get("/:id", async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const task = await req.db!.task.findUnique({
      where: { id },
      include: {
        ...TASK_INCLUDE,
        subtasks: { include: TASK_INCLUDE, orderBy: [{ orderKey: "asc" }, { created_at: "asc" }] },
        comments: { orderBy: { created_at: "asc" } },
        activity: { orderBy: { created_at: "desc" }, take: 100 },
        timeEntries: { orderBy: { startedAt: "desc" } },
        parent: { select: { id: true, title: true } },
      },
    });
    if (!task) return res.status(404).json({ success: false, error: "Task not found" });
    return res.json({ success: true, task });
  } catch (error: any) {
    console.error("[Tasks] detail error:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/** POST /api/tasks - create a task (or subtask if parentTaskId given). */
router.post("/", async (req: Request, res: Response) => {
  try {
    const me = empno(req);
    const b = req.body ?? {};
    if (!b.title || !String(b.title).trim()) {
      return res.status(400).json({ success: false, error: "title is required" });
    }
    let formattedTitle = formatTaskText(String(b.title));
    let formattedDescription = b.description ? formatTaskText(String(b.description)) : null;
    let finalTaskType = b.taskType ? String(b.taskType) : determineTaskType(formattedTitle, formattedDescription);

    const assigneeIds: string[] = Array.isArray(b.assigneeIds) ? b.assigneeIds.filter(Boolean) : [];
    // order_key: put new tasks at the end of their status column
    const last = await req.db!.task.findFirst({
      where: { parentTaskId: b.parentTaskId ?? null, projectId: b.projectId ?? undefined, status: b.status ?? "TO_DO" },
      orderBy: { orderKey: "desc" },
      select: { orderKey: true },
    });
    const task = await req.db!.task.create({
      data: {
        title: formattedTitle,
        description: formattedDescription,
        taskType: finalTaskType,
        status: b.status ?? "TO_DO",
        priority: b.priority ?? "NONE",
        projectId: b.projectId ?? null,
        parentTaskId: b.parentTaskId ?? null,
        startDate: b.startDate ?? null,
        dueDate: b.dueDate ?? null,
        timeEstimateMinutes: b.timeEstimateMinutes ?? null,
        tags: Array.isArray(b.tags) ? b.tags : [],
        orderKey: (last?.orderKey ?? 0) + 1000,
        createdBy: me,
        assignees: assigneeIds.length ? { create: assigneeIds.map((e) => ({ employeeId: e })) } : undefined,
      },
      include: TASK_INCLUDE,
    });
    await logActivity(req.db!, task.id, me, "created");
    return res.status(201).json({ success: true, task });
  } catch (error: any) {
    console.error("[Tasks] create error:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

const EDITABLE_FIELDS = ["title", "description", "status", "priority", "projectId", "startDate", "dueDate", "timeEstimateMinutes", "tags", "orderKey", "taskType"] as const;

/** PATCH /api/tasks/:id - partial update; logs status / priority / due-date / title changes. */
router.patch("/:id", async (req: Request, res: Response) => {
  try {
    const me = empno(req);
    const id = String(req.params.id);
    const existing = await req.db!.task.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ success: false, error: "Task not found" });

    const b = req.body ?? {};
    
    // Formatting
    if ("title" in b) b.title = formatTaskText(String(b.title));
    if ("description" in b && b.description) b.description = formatTaskText(String(b.description));
    
    // Auto taskType if title or description changes and no taskType provided
    if (("title" in b || "description" in b) && !("taskType" in b) && !existing.taskType) {
      b.taskType = determineTaskType(
        b.title !== undefined ? b.title : existing.title,
        b.description !== undefined ? b.description : existing.description
      );
    }

    const data: any = {};
    for (const f of EDITABLE_FIELDS) {
      if (f in b) data[f] = b[f];
    }
    if ("status" in data) {
      data.completedAt = data.status === "COMPLETE" ? new Date() : null;
    }
    if (Object.keys(data).length > 0 && existing.autoSource) {
      data.autoSource = null;
    }
    const task = await req.db!.task.update({ where: { id }, data, include: TASK_INCLUDE });

    if ("status" in data && data.status !== existing.status) await logActivity(req.db!, id, me, "status", existing.status, data.status);
    if ("priority" in data && data.priority !== existing.priority) await logActivity(req.db!, id, me, "priority", existing.priority, data.priority);
    if ("dueDate" in data && data.dueDate !== existing.dueDate) await logActivity(req.db!, id, me, "due_date", existing.dueDate, data.dueDate);
    if ("title" in data && data.title !== existing.title) await logActivity(req.db!, id, me, "title", existing.title, data.title);

    return res.json({ success: true, task });
  } catch (error: any) {
    console.error("[Tasks] update error:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/** DELETE /api/tasks/:id - hard delete (cascades subtasks/checklist/comments/activity). */
router.delete("/:id", async (req: Request, res: Response) => {
  try {
    await req.db!.task.delete({ where: { id: String(req.params.id) } });
    return res.json({ success: true });
  } catch (error: any) {
    console.error("[Tasks] delete error:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

// ── Assignees ────────────────────────────────────────────────────────────
router.put("/:id/assignees", async (req: Request, res: Response) => {
  try {
    const me = empno(req);
    const id = String(req.params.id);
    const ids: string[] = Array.isArray(req.body?.employeeIds) ? req.body.employeeIds.filter(Boolean) : [];
    const before = await req.db!.taskAssignee.findMany({ where: { taskId: id }, select: { employeeId: true } });
    await req.db!.taskAssignee.deleteMany({ where: { taskId: id, employeeId: { notIn: ids.length ? ids : ["__none__"] } } });
    for (const e of ids) {
      await req.db!.taskAssignee.upsert({ where: { taskId_employeeId: { taskId: id, employeeId: e } }, update: {}, create: { taskId: id, employeeId: e } });
    }
    
    // Changing assignees counts as an edit; clear autoSource
    await req.db!.task.update({ where: { id }, data: { autoSource: null } });

    await logActivity(req.db!, id, me, "assignee", before.map((a) => a.employeeId).join(","), ids.join(","));
    const task = await req.db!.task.findUnique({ where: { id }, include: TASK_INCLUDE });
    return res.json({ success: true, task });
  } catch (error: any) {
    console.error("[Tasks] assignees error:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

// ── Checklist ────────────────────────────────────────────────────────────
router.post("/:id/checklist", async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    if (!req.body?.text?.trim()) return res.status(400).json({ success: false, error: "text is required" });
    const last = await req.db!.taskChecklistItem.findFirst({ where: { taskId: id }, orderBy: { orderKey: "desc" }, select: { orderKey: true } });
    const item = await req.db!.taskChecklistItem.create({
      data: { taskId: id, text: String(req.body.text).trim(), orderKey: (last?.orderKey ?? 0) + 1000 },
    });
    await logActivity(req.db!, id, empno(req), "checklist", null, "added");
    return res.status(201).json({ success: true, item });
  } catch (error: any) {
    console.error("[Tasks] checklist add error:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

router.patch("/checklist/:itemId", async (req: Request, res: Response) => {
  try {
    const data: any = {};
    if ("text" in req.body) data.text = String(req.body.text);
    if ("done" in req.body) data.done = !!req.body.done;
    if ("orderKey" in req.body) data.orderKey = Number(req.body.orderKey);
    if ("assigneeId" in req.body) data.assigneeId = req.body.assigneeId ? String(req.body.assigneeId) : null;
    if ("dueDate" in req.body) data.dueDate = req.body.dueDate ? String(req.body.dueDate) : null;
    if ("timeSeconds" in req.body) data.timeSeconds = Math.max(0, Math.round(Number(req.body.timeSeconds) || 0));
    const item = await req.db!.taskChecklistItem.update({ where: { id: String(req.params.itemId) }, data });
    return res.json({ success: true, item });
  } catch (error: any) {
    console.error("[Tasks] checklist update error:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

router.delete("/checklist/:itemId", async (req: Request, res: Response) => {
  try {
    await req.db!.taskChecklistItem.delete({ where: { id: String(req.params.itemId) } });
    return res.json({ success: true });
  } catch (error: any) {
    console.error("[Tasks] checklist delete error:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

// ── Time tracking ────────────────────────────────────────────────────────
/** POST /api/tasks/:id/time/start - start (or restart) my timer on this task. */
router.post("/:id/time/start", async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const me = empno(req);
    // stop any of my running timers first (one at a time)
    const open = await req.db!.taskTimeEntry.findMany({ where: { employeeId: me, endedAt: null } });
    for (const o of open) {
      const secs = Math.max(0, Math.round((Date.now() - new Date(o.startedAt).getTime()) / 1000));
      await req.db!.taskTimeEntry.update({ where: { id: o.id }, data: { endedAt: new Date(), durationSeconds: secs } });
    }
    const entry = await req.db!.taskTimeEntry.create({ data: { taskId: id, employeeId: me, startedAt: new Date() } });
    await logActivity(req.db!, id, me, "time", null, "started");
    return res.status(201).json({ success: true, entry });
  } catch (error: any) {
    console.error("[Tasks] time start error:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/** POST /api/tasks/:id/time/stop - stop my running timer on this task. */
router.post("/:id/time/stop", async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const me = empno(req);
    const running = await req.db!.taskTimeEntry.findFirst({ where: { taskId: id, employeeId: me, endedAt: null }, orderBy: { startedAt: "desc" } });
    if (!running) return res.status(404).json({ success: false, error: "No running timer" });
    const secs = Math.max(0, Math.round((Date.now() - new Date(running.startedAt).getTime()) / 1000));
    const entry = await req.db!.taskTimeEntry.update({ where: { id: running.id }, data: { endedAt: new Date(), durationSeconds: secs, note: req.body?.note ?? null } });
    await logActivity(req.db!, id, me, "time", "running", `+${Math.round(secs / 60)}m`);
    return res.json({ success: true, entry });
  } catch (error: any) {
    console.error("[Tasks] time stop error:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/** POST /api/tasks/:id/time - add a manual time entry (minutes). */
router.post("/:id/time", async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const me = empno(req);
    const rawMinutes = Number(req.body?.minutes);
    if (!Number.isFinite(rawMinutes) || rawMinutes < 1) {
      return res.status(400).json({ success: false, error: "minutes must be a positive number" });
    }
    const minutes = Math.round(rawMinutes);
    const now = new Date();
    const entry = await req.db!.taskTimeEntry.create({
      data: { taskId: id, employeeId: me, startedAt: new Date(now.getTime() - minutes * 60_000), endedAt: now, durationSeconds: minutes * 60, note: req.body?.note ?? null },
    });
    await logActivity(req.db!, id, me, "time", null, `+${minutes}m`);
    return res.status(201).json({ success: true, entry });
  } catch (error: any) {
    console.error("[Tasks] time manual error:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

// ── Comments ─────────────────────────────────────────────────────────────
router.post("/:id/comments", async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const me = empno(req);
    if (!req.body?.body?.trim()) return res.status(400).json({ success: false, error: "body is required" });
    const comment = await req.db!.taskComment.create({ data: { taskId: id, authorEmpno: me, body: String(req.body.body).trim() } });
    await logActivity(req.db!, id, me, "comment");
    return res.status(201).json({ success: true, comment });
  } catch (error: any) {
    console.error("[Tasks] comment error:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
