import { Router, Response } from "express";
import prisma from "../prisma/client";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, loadEmployeeContext, HrmsRequest } from "../middleware/rbac";
import { grantsFor, requireArea } from "../utils/areaAccess";
import { preview } from "../utils/preview";
import { registerDailyJob } from "../services/scheduler";
import { inform } from "../services/seniorOnly.service";
import { NotificationService } from "../services/notification.service";
import { AuditService } from "../services/audit.service";
import { applyFinishedForm, applyAllFinishedForms } from "../services/hrFormSync.service";
import { LetterSeries, nextLetterNo } from "../services/letterNumber.service";
import { FORM_DEFS, FormDef, Field, Column, Step, formDef } from "../services/hrFormDefs";

/** The workbook's forms. Who may see and change what is decided here, from services/hrFormDefs.ts. */
const router = Router();
router.use(authMiddleware, requireAuth, loadEmployeeContext, requireArea("hr_preview"));

type Data = Record<string, any>;
type Row = { id: string; kind: string; subjectId: string | null; title: string; status: string; stage: number; data: unknown; history: unknown; createdBy: string; createdAt: Date; updatedAt: Date; organizationId: string };
interface Who { me: string; view: Set<string>; act: Set<string>; team: Set<string> }

const ORG = "default-org";
/** The paper forms carry their own numbers, e.g. ECP/HR/TNA/2026-27/001. */
const SERIES: Record<string, string> = { training_need: "TNA", training_attendance: "ATT", student_fee: "FEE", kra_library: "KRA", appraisal: "APR", probation: "PRB", candidate_review: "INT", handover: "HND", exit_review: "EXIT" };
const whoIs = async (req: HrmsRequest): Promise<Who> => {
    const grants = await grantsFor(req);
    const me = String(req.user!.employee_id ?? req.user!.empno ?? "");
    const areas = [...new Set(FORM_DEFS.map((d) => d.area))];
    const team = me ? await prisma.employee.findMany({ where: { reportingManagerId: me, deletedAt: null }, select: { EMPNO: true } }) : [];
    return {
        me,
        view: new Set(areas.filter((a) => grants[a]?.scope === "ALL")),
        act: new Set(areas.filter((a) => grants[a]?.scope === "ALL" && grants[a]?.level === "edit")),
        team: new Set(team.map((e) => e.EMPNO)),
    };
};

/** The person a step is waiting for. Null = whoever holds the module. */
async function actorOf(def: FormDef, step: Step, subjectId: string | null, data: Data): Promise<string | null> {
    if (step.by === "subject") return subjectId;
    if (step.by === "named") return String(data[step.field!] ?? "") || null;
    if (step.by === "manager" && subjectId) {
        const e = await prisma.employee.findUnique({ where: { EMPNO: subjectId }, select: { reportingManagerId: true } });
        return e?.reportingManagerId ?? null;
    }
    return null;
}

function canAct(def: FormDef, step: Step, who: Who, row: { subjectId: string | null; data: unknown; createdBy: string; stage: number }): boolean {
    const data = (row.data ?? {}) as Data;
    const mine = !!who.me && row.subjectId === who.me;
    // Whoever started it may fill the first step for the person; a later "own" step (a self review) is theirs alone.
    if (preview.hrOnly && !mine && who.act.has(def.area)) return true;
    if (step.by === "subject") return mine || (row.stage === 0 && !!who.me && row.createdBy === who.me);
    if (step.by === "named") return !!who.me && data[step.field!] === who.me;
    // Nobody decides on a form about themselves.
    if (mine) return false;
    // While employees cannot open these screens, whoever holds the module fills their steps for them.
    if (preview.hrOnly && who.act.has(def.area)) return true;
    if (step.by === "manager") return (!!row.subjectId && who.team.has(row.subjectId)) || who.act.has(def.area);
    return who.act.has(def.area);
}

function canSee(def: FormDef, who: Who, row: Row): boolean {
    if (who.view.has(def.area)) return true;
    if (!who.me || def.holderOnly) return false;
    const data = (row.data ?? {}) as Data;
    return row.subjectId === who.me || row.createdBy === who.me || who.team.has(row.subjectId ?? "")
        || def.steps.some((s) => s.by === "named" && data[s.field!] === who.me);
}

/** What the reader is shown: the subject of a confidential form gets only their own parts until it is finished. */
function visibleData(def: FormDef, who: Who, row: Row): Data {
    const data = { ...((row.data ?? {}) as Data) };
    if (!def.confidential || row.status === "DONE" || row.subjectId !== who.me) return data;
    const theirs = new Set(def.steps.filter((s) => s.by === "subject").map((s) => s.key));
    const reached = def.steps.findIndex((s) => s.by === "subject");
    const early = new Set(def.steps.slice(0, Math.max(reached, 0)).map((s) => s.key));
    for (const field of def.fields) {
        if (!theirs.has(field.step) && !early.has(field.step)) delete data[field.key];
        else if (field.columns && Array.isArray(data[field.key])) {
            const hidden = field.columns.filter((c) => c.step && !theirs.has(c.step)).map((c) => c.key);
            data[field.key] = data[field.key].map((r: Data) => Object.fromEntries(Object.entries(r).filter(([k]) => !hidden.includes(k))));
        }
    }
    return data;
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;
function cleanValue(type: Column["type"] | Field["type"], options: string[] | undefined, v: unknown, label: string): string | number | boolean | null {
    if (v === null || v === undefined || v === "") return null;
    if (type === "number") {
        const n = Number(v);
        if (!Number.isFinite(n) || n < 0 || n > 1e9) throw new Error(`${label}: enter a number of 0 or more.`);
        return n;
    }
    if (type === "yesno") return v === true || v === "true";
    const s = String(v).trim().slice(0, type === "long" ? 4000 : 300);
    if (type === "date" && !ISO.test(s)) throw new Error(`${label}: choose a date.`);
    if (type === "select" && !options?.includes(s)) throw new Error(`${label}: choose from the list.`);
    return s || null;
}

/** Takes only what the current step may change. Anything else sent is ignored. */
function applyStep(def: FormDef, step: Step, before: Data, sent: Data): Data {
    const out: Data = { ...before };
    for (const field of def.fields) {
        if (!(field.key in sent)) continue;
        if (field.type !== "rows") {
            if (field.step === step.key) out[field.key] = cleanValue(field.type, field.options, sent[field.key], field.label);
            continue;
        }
        const rows: Data[] = Array.isArray(sent[field.key]) ? sent[field.key].slice(0, 200) : [];
        const cols = field.columns!;
        const read = (r: Data, c: Column) => cleanValue(c.type, c.options, r?.[c.key], c.label);
        if (field.step === step.key) {
            const own = cols.filter((c) => !c.step);
            out[field.key] = rows.map((r) => Object.fromEntries(own.map((c) => [c.key, read(r, c)]))).filter((r) => Object.values(r).some((v) => v !== null));
        } else if (cols.some((c) => c.step === step.key)) {
            // A later step fills its own columns; it cannot add, remove or reword the rows.
            const mine = cols.filter((c) => c.step === step.key);
            out[field.key] = (before[field.key] ?? []).map((r: Data, i: number) => ({ ...r, ...Object.fromEntries(mine.map((c) => [c.key, read(rows[i], c)])) }));
        }
    }
    return out;
}

function missing(def: FormDef, step: Step, data: Data): string | null {
    for (const field of def.fields.filter((x) => x.step === step.key && x.required)) {
        const v = data[field.key];
        if (v === null || v === undefined || v === "" || (Array.isArray(v) && !v.length)) return `Fill in "${field.label}".`;
    }
    if (def.kind === "kra_library" && step.key === "draft") {
        const total = (data.kras ?? []).reduce((s: number, r: Data) => s + (Number(r.weightage) || 0), 0);
        if (Math.abs(total - 100) > 0.01) return `Weightage adds up to ${total}. It must be 100.`;
    }
    if (def.fields.some((x) => x.key === "handoverTo") && data.handoverTo && data.handoverTo === data.__subject) return "The work cannot be handed to the same person.";
    if (def.kind === "probation" && step.key === "decide" && data.outcome === "Extended" && !data.extendedTill) return "Say till when probation is extended.";
    for (const field of def.fields.filter((x) => x.columns)) {
        for (const c of field.columns!.filter((c) => /rating/i.test(c.key) && c.step === step.key)) {
            if ((data[field.key] ?? []).some((r: Data) => !(Number(r[c.key]) >= 1 && Number(r[c.key]) <= 5))) return `Give "${c.label}" from 1 to 5 on every row.`;
        }
    }
    return null;
}

async function nameMap(ids: string[]): Promise<Record<string, string>> {
    const want = [...new Set(ids.filter(Boolean))];
    if (!want.length) return {};
    const [emps, studs, cands] = await Promise.all([
        prisma.employee.findMany({ where: { EMPNO: { in: want } }, select: { EMPNO: true, name: true } }),
        prisma.student.findMany({ where: { id: { in: want } }, select: { id: true, name: true, studentNo: true } }),
        prisma.recruitmentCandidate.findMany({ where: { id: { in: want } }, select: { id: true, name: true } }),
    ]);
    return Object.fromEntries([
        ...emps.map((e) => [e.EMPNO, `${e.name.trim()} (${e.EMPNO})`]),
        ...studs.map((s) => [s.id, `${s.name} (${s.studentNo})`]),
        ...cands.map((c) => [c.id, c.name]),
    ]);
}

const peopleIn = (def: FormDef, data: Data): string[] => def.fields.flatMap((field) => field.type === "person" ? [String(data[field.key] ?? "")]
    : (field.columns ?? []).filter((c) => c.type === "person").flatMap((c) => (data[field.key] ?? []).map((r: Data) => String(r[c.key] ?? ""))));

const log = (req: HrmsRequest, action: string, recordId: string) => AuditService.logAction({ userId: req.user!.id, action, recordId, moduleName: "HR Forms", ipAddress: req.ip, userAgent: req.headers["user-agent"] });

async function tellNext(def: FormDef, row: Row) {
    // Employees cannot open the form yet, so nobody is sent to it.
    if (preview.hrOnly) return;
    const step = def.steps[row.stage];
    const actor = await actorOf(def, step, row.subjectId, (row.data ?? {}) as Data);
    const note = { title: `${def.label}: ${step.label} is waiting`, body: row.title, entityType: "HrForm", entityId: row.id, key: `hrform:${row.id}:${row.stage}` };
    if (!actor) return inform(def.area, note);
    await NotificationService.send({ recipientEmployeeId: actor, type: "approval_update", title: note.title, body: note.body, relatedEntityType: note.entityType, relatedEntityId: row.id, requiresAction: false, severity: "info", dedupeKey: `${note.key}:${actor}` }).catch(() => undefined);
}

/** The forms this person can use, with what they may start. */
router.get("/kinds", async (req: HrmsRequest, res: Response) => {
    const who = await whoIs(req);
    res.json({
        success: true, me: who.me,
        kinds: FORM_DEFS.map((d) => ({
            ...d,
            holder: who.view.has(d.area),
            canStart: who.act.has(d.area) ? "anyone" : d.startBy?.includes("manager") && who.team.size ? "team" : d.startBy?.includes("subject") && who.me ? "self" : null,
        })),
    });
});

/** Who or what a new form can be about. */
router.get("/subjects/:kind", async (req: HrmsRequest, res: Response) => {
    const def = formDef(String(req.params.kind));
    if (!def) return res.status(404).json({ success: false, message: "No such form." });
    const who = await whoIs(req);
    const all = who.act.has(def.area);
    let people: { id: string; label: string }[] = [];
    if (def.subject === "employee") {
        const ids = all ? null : [...(def.startBy?.includes("manager") ? who.team : []), ...(def.startBy?.includes("subject") ? [who.me] : [])];
        const rows = await prisma.employee.findMany({ where: { status: "ACTIVE", deletedAt: null, ...(ids ? { EMPNO: { in: ids } } : {}) }, select: { EMPNO: true, name: true }, orderBy: { name: "asc" } });
        people = rows.map((e) => ({ id: e.EMPNO, label: `${e.name.trim()} (${e.EMPNO})` }));
    } else if (def.subject === "student" && all) {
        const rows = await prisma.student.findMany({ select: { id: true, name: true, studentNo: true }, orderBy: { name: "asc" } });
        people = rows.map((s) => ({ id: s.id, label: `${s.name} (${s.studentNo})` }));
    } else if (def.subject === "candidate" && all) {
        const rows = await prisma.recruitmentCandidate.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" }, take: 500 });
        people = rows.map((c) => ({ id: c.id, label: c.name }));
    }
    // Names only, for "handover to" and participant lists.
    const staff = await prisma.employee.findMany({ where: { status: "ACTIVE", deletedAt: null }, select: { EMPNO: true, name: true }, orderBy: { name: "asc" } });
    res.json({ success: true, people, staff: staff.map((e) => ({ id: e.EMPNO, label: `${e.name.trim()} (${e.EMPNO})` })) });
});

router.get("/", async (req: HrmsRequest, res: Response) => {
    const who = await whoIs(req);
    const kind = String(req.query.kind ?? "");
    const rows = await prisma.hrForm.findMany({ where: { organizationId: ORG, status: { not: "CANCELLED" }, ...(kind ? { kind } : {}) }, orderBy: { updatedAt: "desc" }, take: 500 });
    const seen: (Row & { waitingForMe: boolean; step: string })[] = [];
    for (const row of rows as Row[]) {
        const def = formDef(row.kind);
        if (!def || !canSee(def, who, row)) continue;
        const step = def.steps[row.stage];
        const actor = row.status === "IN_PROGRESS" ? await actorOf(def, step, row.subjectId, (row.data ?? {}) as Data) : null;
        const waitingForMe = row.status === "IN_PROGRESS" && canAct(def, step, who, row) && (actor ? actor === who.me : who.act.has(def.area));
        seen.push({ ...row, waitingForMe, step: step?.label ?? "" });
    }
    const names = await nameMap(seen.map((r) => r.subjectId ?? ""));
    res.json({ success: true, forms: seen.map((r) => ({ id: r.id, kind: r.kind, title: r.title, subject: r.subjectId ? names[r.subjectId] ?? r.subjectId : null, status: r.status, step: r.step, waitingForMe: r.waitingForMe, updatedAt: r.updatedAt })) });
});

async function present(def: FormDef, who: Who, row: Row) {
    const step = def.steps[row.stage];
    const data = visibleData(def, who, row);
    const names = await nameMap([row.subjectId ?? "", ...peopleIn(def, data), ...(row.history as { by: string }[]).map((h) => h.by)]);
    const open = row.status === "IN_PROGRESS" && canAct(def, step, who, row);
    return {
        id: row.id, kind: row.kind, title: row.title, subjectId: row.subjectId, subject: row.subjectId ? names[row.subjectId] ?? row.subjectId : null,
        status: row.status, stage: row.stage, data, names,
        // A note with a decision can give away a part they may not read yet.
        history: def.confidential && row.status !== "DONE" && row.subjectId === who.me ? (row.history as { note: string | null }[]).map((h) => ({ ...h, note: null })) : row.history,
        canEdit: open, canReturn: open && row.stage > 0, canReject: open && !!step.approval,
        canCancel: row.status === "IN_PROGRESS" && row.stage === 0 && (who.act.has(def.area) || row.createdBy === who.me),
    };
}

router.get("/:id", async (req: HrmsRequest, res: Response) => {
    const row = await prisma.hrForm.findUnique({ where: { id: String(req.params.id) } }) as Row | null;
    const def = row && formDef(row.kind);
    const who = await whoIs(req);
    if (!row || !def || !canSee(def, who, row)) return res.status(404).json({ success: false, message: "Not found." });
    res.set("Cache-Control", "no-store");
    res.json({ success: true, form: await present(def, who, row) });
});

router.post("/", async (req: HrmsRequest, res: Response) => {
    const def = formDef(String(req.body?.kind ?? ""));
    if (!def) return res.status(400).json({ success: false, message: "Choose a form." });
    const who = await whoIs(req);
    const subjectId = def.subject === "none" ? null : String(req.body?.subjectId ?? "");
    const all = who.act.has(def.area);
    const allowed = all
        || (!!def.startBy?.includes("manager") && !!subjectId && who.team.has(subjectId))
        || (!!def.startBy?.includes("subject") && !!subjectId && subjectId === who.me);
    if (!allowed || !who.me) return res.status(403).json({ success: false, message: "You cannot start this form for that person." });
    if (def.subject !== "none" && !(await nameMap([subjectId!]))[subjectId!]) return res.status(400).json({ success: false, message: "Choose who the form is about." });

    const data: Data = {};
    if (def.kind === "appraisal") {
        const e = await prisma.employee.findUnique({ where: { EMPNO: subjectId! }, select: { designation: true } });
        const libs = await prisma.hrForm.findMany({ where: { organizationId: ORG, kind: "kra_library", status: "DONE" } });
        const lib = libs.map((l) => l.data as Data).filter((d) => String(d.designation ?? "").trim().toLowerCase() === String(e?.designation ?? "").trim().toLowerCase())
            .sort((a, b) => String(b.effectiveFrom).localeCompare(String(a.effectiveFrom)))[0];
        if (lib) data.kras = lib.kras;
    }
    if (def.kind === "probation") {
        const e = await prisma.employee.findUnique({ where: { EMPNO: subjectId! }, select: { probationEndDate: true } });
        if (e?.probationEndDate) data.dueDate = e.probationEndDate.toISOString().slice(0, 10);
    }
    if (SERIES[def.kind]) data.formNo = (await nextLetterNo(SERIES[def.kind] as LetterSeries)).letterNo;
    const names = subjectId ? await nameMap([subjectId]) : {};
    const row = await prisma.hrForm.create({ data: { kind: def.kind, subjectId, title: subjectId ? names[subjectId] : def.label, data, createdBy: who.me, organizationId: ORG } }) as Row;
    await log(req, `Started: ${def.label}`, row.id);
    res.status(201).json({ success: true, id: row.id });
});

/** Save, send on to the next step, send back, or reject. */
router.patch("/:id", async (req: HrmsRequest, res: Response) => {
    const row = await prisma.hrForm.findUnique({ where: { id: String(req.params.id) } }) as Row | null;
    const def = row && formDef(row.kind);
    const who = await whoIs(req);
    if (!row || !def || !canSee(def, who, row)) return res.status(404).json({ success: false, message: "Not found." });
    const action = String(req.body?.action ?? "save");
    const history = [...((row.history ?? []) as object[])];
    const note = String(req.body?.note ?? "").trim().slice(0, 1000) || null;

    if (action === "cancel") {
        if (row.status !== "IN_PROGRESS" || row.stage !== 0 || !(who.act.has(def.area) || row.createdBy === who.me)) return res.status(403).json({ success: false, message: "This form can no longer be cancelled." });
        await prisma.hrForm.update({ where: { id: row.id }, data: { status: "CANCELLED" } });
        await log(req, `Cancelled: ${def.label}`, row.id);
        return res.json({ success: true });
    }
    const step = def.steps[row.stage];
    if (row.status !== "IN_PROGRESS" || !canAct(def, step, who, row)) return res.status(403).json({ success: false, message: "This form is not waiting for you." });

    let data: Data;
    try { data = applyStep(def, step, (row.data ?? {}) as Data, (req.body?.data ?? {}) as Data); }
    catch (e) { return res.status(400).json({ success: false, message: (e as Error).message }); }

    let stage: number = row.stage;
    let status: string = row.status;
    if (action === "submit") {
        const problem = missing(def, step, { ...data, __subject: row.subjectId });
        if (problem) return res.status(400).json({ success: false, message: problem });
        if (stage === def.steps.length - 1) status = "DONE"; else stage += 1;
        history.push({ by: who.me, at: new Date().toISOString(), did: step.approval ? "Approved" : "Submitted", step: step.label, note });
    } else if (action === "return" && row.stage > 0) {
        stage -= 1;
        history.push({ by: who.me, at: new Date().toISOString(), did: "Sent back", step: step.label, note });
    } else if (action === "reject" && step.approval) {
        status = "REJECTED";
        history.push({ by: who.me, at: new Date().toISOString(), did: "Rejected", step: step.label, note });
    } else if (action !== "save") return res.status(400).json({ success: false, message: "That cannot be done here." });

    const names = row.subjectId ? await nameMap([row.subjectId]) : {};
    const own = def.titleField ? String(data[def.titleField] ?? "") : "";
    const title = [names[row.subjectId ?? ""], own].filter(Boolean).join(" · ") || def.label;
    // Only if nobody else has moved it on since it was read.
    const done = await prisma.hrForm.updateMany({ where: { id: row.id, stage: row.stage, status: row.status, updatedAt: row.updatedAt }, data: { data, stage, status, title, history: history as any } });
    if (!done.count) return res.status(409).json({ success: false, message: "Someone else changed this form. Open it again." });
    if (action !== "save") {
        await log(req, `${action === "submit" ? "Submitted" : action === "return" ? "Sent back" : "Rejected"}: ${def.label}`, row.id);
        if (status === "IN_PROGRESS") await tellNext(def, { ...row, data, stage, title });
        // The form is already saved; if this part fails the morning run does it.
        if (status === "DONE") await applyFinishedForm({ ...row, data }).catch((e) => console.error("[hr-forms] could not update records:", e.message));
    }
    res.json({ success: true });
});

/** Morning reminders: probation ending within 15 days, and skill ratings not looked at for six months. */
registerDailyJob({
    name: "hr-review-reminders",
    run: async () => {
        await applyAllFinishedForms();
        const soon = new Date(Date.now() + 15 * 864e5);
        const due = await prisma.employee.findMany({ where: { deletedAt: null, status: { not: "EXITED" }, probationEndDate: { gte: new Date(Date.now() - 864e5), lte: soon } }, select: { EMPNO: true, name: true, probationEndDate: true } });
        for (const e of due) {
            const on = e.probationEndDate!.toISOString().slice(0, 10);
            await inform("performance", { title: "Probation review due", body: `${e.name.trim()}: probation ends on ${on}.`, entityType: "HrForm", entityId: "", key: `probation-due:${e.EMPNO}:${on}` });
        }
        const latest = await prisma.employeeSkillRating.groupBy({ by: ["employeeId", "skillId"], _max: { ratedAt: true } });
        const cut = new Date(Date.now() - 182 * 864e5);
        const stale = new Set(latest.filter((r) => r._max.ratedAt! < cut).map((r) => r.employeeId)).size;
        if (stale) await inform("training", { title: "Skill ratings to review", body: `${stale} ${stale === 1 ? "person has" : "people have"} a skill rating older than six months.`, entityType: "Training", entityId: "", key: `skill-review:${new Date().toISOString().slice(0, 7)}` });
    },
});

export default router;
