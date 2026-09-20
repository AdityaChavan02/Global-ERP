import { Router, Request, Response } from "express";
import { authMiddleware, AuthRequest } from "../middleware/authMiddleware";
import { requireAuth } from "../middleware/rbac";
import { attachRlsDb } from "../middleware/rlsContext";

// Calendar events -- meetings / reminders shown on the task calendar
// alongside task due dates. RLS-scoped on req.db.

const router = Router();
router.use(authMiddleware, requireAuth, attachRlsDb);

const empno = (req: Request) => (req as AuthRequest).user?.employee_id ?? (req as AuthRequest).user?.empno ?? "";
const INC = { attendees: { select: { employeeId: true } } };

/** GET /api/calendar/events?from=YYYY-MM-DD&to=YYYY-MM-DD&projectId= */
router.get("/events", async (req: Request, res: Response) => {
  try {
    const { from, to, projectId } = req.query as Record<string, string>;
    const where: any = {};
    if (from || to) where.date = { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) };
    if (projectId) where.projectId = projectId;
    const events = await req.db!.calendarEvent.findMany({ where, include: INC, orderBy: [{ date: "asc" }, { startTime: "asc" }] });
    return res.json({ success: true, events });
  } catch (error: any) {
    console.error("[Calendar] list error:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/** POST /api/calendar/events */
router.post("/events", async (req: Request, res: Response) => {
  try {
    const b = req.body ?? {};
    if (!b.title?.trim() || !b.date) return res.status(400).json({ success: false, error: "title and date are required" });
    const attendeeIds: string[] = Array.isArray(b.attendeeIds) ? b.attendeeIds.filter(Boolean) : [];
    // Create the event first, then the attendee rows one by one. A nested
    // `attendees: { create }` would run inside the same transaction as the
    // parent INSERT, where the attendee row's SELECT policy (a STABLE helper
    // that re-queries calendar_events) cannot yet see the parent row, so the
    // INSERT ... RETURNING is rejected.
    const created = await req.db!.calendarEvent.create({
      data: {
        title: String(b.title).trim(),
        description: b.description ?? null,
        date: String(b.date),
        startTime: b.startTime ?? null,
        endTime: b.endTime ?? null,
        allDay: b.allDay ?? !b.startTime,
        location: b.location ?? null,
        projectId: b.projectId ?? null,
        createdBy: empno(req),
      },
    });
    for (const e of attendeeIds) {
      await req.db!.calendarEventAttendee.create({ data: { eventId: created.id, employeeId: e } });
    }
    const event = await req.db!.calendarEvent.findUnique({ where: { id: created.id }, include: INC });
    return res.status(201).json({ success: true, event });
  } catch (error: any) {
    console.error("[Calendar] create error:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/** PATCH /api/calendar/events/:id */
router.patch("/events/:id", async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const b = req.body ?? {};
    const data: any = {};
    for (const f of ["title", "description", "date", "startTime", "endTime", "allDay", "location", "projectId"]) {
      if (f in b) data[f] = b[f];
    }
    const event = await req.db!.calendarEvent.update({ where: { id }, data, include: INC });
    if (Array.isArray(b.attendeeIds)) {
      await req.db!.calendarEventAttendee.deleteMany({ where: { eventId: id } });
      for (const e of b.attendeeIds.filter(Boolean)) {
        await req.db!.calendarEventAttendee.create({ data: { eventId: id, employeeId: e } });
      }
    }
    return res.json({ success: true, event });
  } catch (error: any) {
    console.error("[Calendar] update error:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/** DELETE /api/calendar/events/:id */
router.delete("/events/:id", async (req: Request, res: Response) => {
  try {
    await req.db!.calendarEvent.delete({ where: { id: String(req.params.id) } });
    return res.json({ success: true });
  } catch (error: any) {
    console.error("[Calendar] delete error:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
