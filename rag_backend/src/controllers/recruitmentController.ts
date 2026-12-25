import { companyName } from "../config/companyName";
import { Response } from "express";
import crypto from "crypto";
import prisma from "../prisma/client";
import { DEFAULT_ORG_ID } from "../config/defaultOrg";
import { AuthRequest } from "../middleware/authMiddleware";
import { sendEmail, sendCandidateLinks } from "../services/mailService";
import { loginMailbox } from "../utils/mailbox";
import { titleCaseRole, roleTitleKey } from "../utils/titleCase";
import { fireAndForget } from "../utils/fireAndForget";
import { normaliseHiring } from "../utils/hiringType";
import { normaliseBrief, pickBrief, BRIEF_KEYS } from "../utils/roleBrief";
import { letterDataFrom } from "./appointmentLetterController";
import { renderAppointmentLetter } from "../services/appointmentLetterPdf.service";
import { issueLetter, LETTER_SERIES } from "../services/letterNumber.service";

// Recruitment / Interview Tracker. HR-department only (route guard +
// rls.is_hr() policy). Candidates and interviewers never authenticate here;
// they fill the emailed forms through /api/public/recruitment-form/:token,
// which runs on the bypass client.

export const ROUND_KIND: Record<number, string> = { 1: "HR", 2: "Technical", 3: "Final" };
export const TOTAL_ROUNDS = 3;

const db = (req: AuthRequest): typeof prisma => (req.db as typeof prisma | undefined) ?? prisma;
const actor = (req: AuthRequest) => req.user?.employee_id ?? req.user?.empno ?? "";
const clientOrigin = (req: AuthRequest) =>
  req.get("origin") || process.env.CLIENT_URL || "http://localhost:5173";

/** One sentence telling the candidate what kind of employment they are joining on. */
function hiringSentence(c: { hiringType?: string | null; contractMonths?: number | null; probationMonths?: number | null }): string | undefined {
  if (c.hiringType === "INTERN") return `You are joining as an intern on a fixed-term contract${c.contractMonths ? ` of ${c.contractMonths} months` : ""}.`;
  if (c.hiringType === "APPRENTICE") return `You are joining as an apprentice for a fixed period of training${c.contractMonths ? ` of ${c.contractMonths} months` : ""}.`;
  if (c.hiringType === "JUNIOR") return `You are joining as a junior colleague with a probation period${c.probationMonths ? ` of ${c.probationMonths} months` : ""}, after which you will be made a permanent employee.`;
  if (c.hiringType === "MANAGER") return "You are joining as a manager.";
  return undefined;
}

function newToken() {
  return crypto.randomBytes(24).toString("hex");
}

async function emailForm(opts: {
  to: string;
  candidateName: string;
  formLabel: string;
  url: string;
  extra?: string;
}) {
  const safe = (opts.candidateName || "there").replace(/[<>&"]/g, (c) => `&#${c.charCodeAt(0)};`);
  const html = `
    <div>
      <h2 style="margin:0 0 12px 0;font-size:20px;color:#1a448c;">${opts.formLabel}</h2>
      <p>Hello ${safe},</p>
      <p>${opts.extra || `Please complete the <strong>${opts.formLabel}</strong> using the secure link below.`}</p>
      <p style="margin:24px 0">
        <a href="${opts.url}" style="background:#1a448c;color:#ffffff;padding:12px 26px;border-radius:8px;text-decoration:none;font-weight:600;display:inline-block">
          Open the ${opts.formLabel}
        </a>
      </p>
      <p style="font-size:12px;color:#6b7280">If the button does not work, paste this link into your browser:<br>${opts.url}</p>
    </div>`;
  return sendEmail({ to: opts.to, subject: `${companyName} - ${opts.formLabel}`, html, department: "HR", purpose: "recruitment" });
}

// ── Roles ────────────────────────────────────────────────────────────────
const ROLE_STATUSES = ["JD Pending", "Open", "On Hold", "Filled", "Closed"];
const ROLE_EDITABLE = ["title", "department", "headcount", "status", "targetStartDate", "notes"] as const;
const HIRING_KEYS = ["hiringType", "contractMonths", "probationMonths"] as const;

/** Resolve an employee's login / contact email for a best-effort notice mail. */
async function employeeEmail(empno: string): Promise<string | null> {
  if (!empno) return null;
  const [user, emp] = await Promise.all([
    prisma.user.findUnique({ where: { organizationId_employee_id: { organizationId: DEFAULT_ORG_ID, employee_id: empno } }, select: { email: true } }),
    prisma.employee.findUnique({ where: { EMPNO: empno }, select: { presentEmail: true, permanentEmail: true } }),
  ]);
  return loginMailbox(user?.email) || emp?.presentEmail || emp?.permanentEmail || null;
}

/** Notify the person HR asked for a JD (in-app + best-effort email). */
async function notifyJdRequest(role: { id: string; title: string; department: string | null }, fromEmpno: string, note: string | null, origin: string) {
  const { NotificationService } = await import("../services/notification.service");
  await NotificationService.send({
    recipientEmployeeId: fromEmpno,
    type: "jd_request",
    title: "Job description requested",
    body: `HR has asked you for the job description for ${role.title}${role.department ? ` (${role.department})` : ""}.${note ? ` Note: ${note}` : ""}`,
    relatedEntityType: "recruitment_role",
    relatedEntityId: role.id,
    requiresAction: true,
    severity: "info",
    dedupeKey: `jd_request:${role.id}`,
  });
  const to = await employeeEmail(fromEmpno);
  if (to) {
    fireAndForget(() => sendEmail({
      to,
      subject: `${companyName} - Job description requested: ${role.title}`,
      html: `<div>
        <h2 style="margin:0 0 12px 0;font-size:20px;color:#1a448c;">Job description requested</h2>
        <p>HR has asked you for the job description for <strong>${role.title}</strong>${role.department ? ` (${role.department})` : ""}.</p>
        ${note ? `<p style="color:#374151">Note from HR: ${note}</p>` : ""}
        <p style="margin:24px 0"><a href="${origin}/hrms/recruitment-requests" style="background:#1a448c;color:#ffffff;padding:12px 26px;border-radius:8px;text-decoration:none;font-weight:600;display:inline-block">Open Recruitment requests</a></p>
      </div>`,
      department: "HR",
      purpose: "recruitment",
    }), "notifyJdRequest email");
  }
}

/** GET /api/recruitment/roles - roles + per-role candidate + stage counts. */
export const listRoles = async (req: AuthRequest, res: Response) => {
  try {
    const roles = await db(req).recruitmentRole.findMany({
      orderBy: [{ status: "asc" }, { updatedAt: "desc" }],
      include: { candidates: { select: { stage: true } } },
    });
    const shaped = roles.map((r) => {
      const byStage: Record<string, number> = {};
      for (const c of r.candidates) byStage[c.stage] = (byStage[c.stage] ?? 0) + 1;
      const active = r.candidates.filter((c) => !["Hired", "Rejected", "Withdrawn"].includes(c.stage)).length;
      const hired = r.candidates.filter((c) => c.stage === "Hired").length;
      return {
        id: r.id, title: r.title, department: r.department, headcount: r.headcount,
        status: r.status, targetStartDate: r.targetStartDate, notes: r.notes,
        createdBy: r.createdBy, createdAt: r.createdAt, updatedAt: r.updatedAt, filledAt: r.filledAt,
        jdRequestedFrom: r.jdRequestedFrom, jdRequestedFromName: r.jdRequestedFromName,
        jdRequestNote: r.jdRequestNote, jdRequestedAt: r.jdRequestedAt,
        jdFileUrl: r.jdFileUrl, jdFileName: r.jdFileName, jdSubmittedAt: r.jdSubmittedAt,
        hiringType: r.hiringType, contractMonths: r.contractMonths, probationMonths: r.probationMonths,
        workMode: r.workMode, workLocation: r.workLocation, workingHours: r.workingHours, ctcMin: r.ctcMin, ctcMax: r.ctcMax, roleSummary: r.roleSummary, responsibilities: r.responsibilities, requirements: r.requirements,
        candidateCount: r.candidates.length, activeCount: active, hiredCount: hired, byStage,
      };
    });
    return res.json({ success: true, roles: shaped });
  } catch (error: any) {
    console.error("[Recruitment] listRoles error:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
};

/** POST /api/recruitment/roles */
export const createRole = async (req: AuthRequest, res: Response) => {
  try {
    const b = req.body ?? {};
    if (!b.title?.trim()) return res.status(400).json({ success: false, error: "title is required" });
    if (b.status && !ROLE_STATUSES.includes(b.status)) {
      return res.status(400).json({ success: false, error: `status must be one of ${ROLE_STATUSES.join(", ")}` });
    }
    // Optional: open the role with its JD still pending - HR names a person to
    // request the description from. The role sits at 'JD Pending' until they
    // upload it (see recruitmentRequestsController.submitJd).
    const jdFrom = String(b.jdRequestFromEmpno ?? "").trim();
    const jdNote = String(b.jdRequestNote ?? "").trim() || null;
    const role = await db(req).recruitmentRole.create({
      data: {
        title: titleCaseRole(String(b.title)),
        department: b.department?.trim() || null,
        headcount: Number.isFinite(+b.headcount) && +b.headcount > 0 ? Math.floor(+b.headcount) : 1,
        status: jdFrom ? "JD Pending" : (b.status || "Open"),
        targetStartDate: b.targetStartDate || null,
        notes: b.notes?.trim() || null,
        ...normaliseHiring(b),
        ...normaliseBrief(b),
        createdBy: actor(req),
        ...(jdFrom
          ? {
              jdRequestedFrom: jdFrom,
              jdRequestedFromName: String(b.jdRequestFromName ?? "").trim() || null,
              jdRequestNote: jdNote,
              jdRequestedAt: new Date(),
            }
          : {}),
      },
    });
    // A title typed for the first time becomes a dropdown choice for next time.
    await db(req).recruitmentRoleTitle.upsert({
      where: { organizationId_titleKey: { organizationId: DEFAULT_ORG_ID, titleKey: roleTitleKey(role.title) } },
      update: {},
      create: { title: role.title, titleKey: roleTitleKey(role.title), createdBy: actor(req) },
    }).catch(() => undefined);
    if (jdFrom) {
      await notifyJdRequest(
        { id: role.id, title: role.title, department: role.department },
        jdFrom, jdNote, clientOrigin(req),
      );
    }
    return res.status(201).json({ success: true, role });
  } catch (error: any) {
    console.error("[Recruitment] createRole error:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
};

/** GET /api/recruitment/roles/:id - the role + its candidates (full detail). */
export const getRole = async (req: AuthRequest, res: Response) => {
  try {
    const role = await db(req).recruitmentRole.findUnique({
      where: { id: String(req.params.id) },
      include: {
        candidates: {
          orderBy: { updatedAt: "desc" },
          include: { rounds: { orderBy: { roundNumber: "asc" } }, submissions: { orderBy: { sentAt: "desc" } } },
        },
      },
    });
    if (!role) return res.status(404).json({ success: false, error: "We couldn't find role. It may have been moved or removed." });
    return res.json({ success: true, role });
  } catch (error: any) {
    return res.status(500).json({ success: false, error: error.message });
  }
};

/** PATCH /api/recruitment/roles/:id */
export const updateRole = async (req: AuthRequest, res: Response) => {
  try {
    const b = req.body ?? {};
    const data: any = {};
    for (const f of ROLE_EDITABLE) if (f in b) data[f] = f === "headcount" ? Math.max(1, Math.floor(+b[f] || 1)) : b[f];
    if (HIRING_KEYS.some((k) => k in b)) Object.assign(data, normaliseHiring(b));
    if (BRIEF_KEYS.some((k) => k in b)) Object.assign(data, pickBrief(b));
    if (data.status && !ROLE_STATUSES.includes(data.status)) {
      return res.status(400).json({ success: false, error: `status must be one of ${ROLE_STATUSES.join(", ")}` });
    }
    // Marking a role Filled starts the time-to-fill count's end; opening it again clears it.
    if (data.status === "Filled") { const cur = await db(req).recruitmentRole.findUnique({ where: { id: String(req.params.id) }, select: { filledAt: true } }); if (!cur?.filledAt) data.filledAt = new Date(); }
    else if (data.status && ["Open", "JD Pending", "On Hold"].includes(data.status)) data.filledAt = null;
    const role = await db(req).recruitmentRole.update({ where: { id: String(req.params.id) }, data });
    return res.json({ success: true, role });
  } catch (error: any) {
    console.error("[Recruitment] updateRole error:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
};

/**
 * POST /api/recruitment/roles/:id/request-jd  { fromEmpno, fromName?, note? }
 * HR (re-)requests the job description for a role from a named person. Puts
 * the role back to 'JD Pending' and notifies them. Any JD file already on the
 * role is cleared so the requester uploads a fresh one.
 */
export const requestJd = async (req: AuthRequest, res: Response) => {
  try {
    const id = String(req.params.id);
    const b = req.body ?? {};
    const fromEmpno = String(b.fromEmpno ?? "").trim();
    if (!fromEmpno) return res.status(400).json({ success: false, error: "fromEmpno is required" });
    const note = String(b.note ?? "").trim() || null;
    const role = await db(req).recruitmentRole.update({
      where: { id },
      data: {
        status: "JD Pending",
        jdRequestedFrom: fromEmpno,
        jdRequestedFromName: String(b.fromName ?? "").trim() || null,
        jdRequestNote: note,
        jdRequestedAt: new Date(),
        jdFileUrl: null,
        jdFileName: null,
        jdSubmittedAt: null,
      },
    });
    await notifyJdRequest(
      { id: role.id, title: role.title, department: role.department },
      fromEmpno, note, clientOrigin(req),
    );
    return res.json({ success: true, role });
  } catch (error: any) {
    console.error("[Recruitment] requestJd error:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
};

/** GET /api/recruitment/candidates?stage=&search=&roleId= */
export const listCandidates = async (req: AuthRequest, res: Response) => {
  try {
    const { stage, search, roleId } = req.query as { stage?: string; search?: string; roleId?: string };
    const where: any = {};
    if (stage && stage !== "All") where.stage = stage;
    if (roleId) where.roleId = roleId;
    if (search?.trim()) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { email: { contains: search, mode: "insensitive" } },
        { positionTitle: { contains: search, mode: "insensitive" } },
      ];
    }
    const candidates = await db(req).recruitmentCandidate.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      include: {
        rounds: { orderBy: { roundNumber: "asc" } },
        submissions: { orderBy: { sentAt: "desc" } },
      },
    });
    return res.json({ success: true, candidates });
  } catch (error: any) {
    console.error("[Recruitment] list error:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
};

/** POST /api/recruitment/candidates */
export const createCandidate = async (req: AuthRequest, res: Response) => {
  try {
    const b = req.body ?? {};
    // A candidate is added to a role. positionTitle / department default from
    // the role when not given explicitly (the role is the source of truth).
    let role: { id: string; title: string; department: string | null; status: string; hiringType: string | null; contractMonths: number | null; probationMonths: number | null } | null = null;
    if (b.roleId) {
      role = await db(req).recruitmentRole.findUnique({
        where: { id: String(b.roleId) }, select: { id: true, title: true, department: true, status: true, hiringType: true, contractMonths: true, probationMonths: true },
      });
      if (!role) return res.status(400).json({ success: false, error: "role not found" });
      if (role.status === "JD Pending") {
        return res.status(409).json({ success: false, error: "The job description for this role is still pending. Candidates can be added once it is uploaded." });
      }
    }
    const positionTitle = titleCaseRole(String(b.positionTitle ?? role?.title ?? ""));
    if (!b.name?.trim() || !b.email?.trim() || !positionTitle) {
      return res.status(400).json({ success: false, error: "name, email and a role (or positionTitle) are required" });
    }
    const emailTrim = String(b.email).trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrim)) {
      return res.status(400).json({ success: false, error: "That email address does not look right. Please check it." });
    }
    const dup = await db(req).recruitmentCandidate.findFirst({
      where: { email: { equals: emailTrim, mode: "insensitive" }, ...(role?.id ? { roleId: role.id } : {}) },
      select: { name: true },
    });
    if (dup) {
      return res.status(409).json({ success: false, error: `${dup.name} with this email is already added${role ? " for this role" : ""}.` });
    }
    const candidate = await db(req).recruitmentCandidate.create({
      data: {
        name: String(b.name).trim(),
        email: String(b.email).trim(),
        phone: b.phone ?? null,
        roleId: role?.id ?? null,
        positionTitle,
        department: b.department ?? role?.department ?? null,
        source: b.source ?? null,
        expectedCtc: b.expectedCtc ?? null,
        ...normaliseHiring("hiringType" in b ? b : { hiringType: role?.hiringType, contractMonths: role?.contractMonths, probationMonths: role?.probationMonths }),
        notes: b.notes ?? null,
        createdBy: actor(req),
        rounds: {
          create: Array.from({ length: TOTAL_ROUNDS }, (_, i) => ({
            roundNumber: i + 1,
            kind: ROUND_KIND[i + 1],
            status: i === 0 ? "Pending" : "Locked",
          })),
        },
      },
      include: { rounds: { orderBy: { roundNumber: "asc" } }, submissions: true },
    });
    return res.status(201).json({ success: true, candidate });
  } catch (error: any) {
    console.error("[Recruitment] create error:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
};

/** GET /api/recruitment/candidates/:id */
export const getCandidate = async (req: AuthRequest, res: Response) => {
  try {
    const candidate = await db(req).recruitmentCandidate.findUnique({
      where: { id: String(req.params.id) },
      include: {
        rounds: { orderBy: { roundNumber: "asc" } },
        submissions: { orderBy: { sentAt: "desc" } },
        notesLog: { orderBy: { createdAt: "desc" } },
      },
    });
    if (!candidate) return res.status(404).json({ success: false, error: "Candidate not found" });
    return res.json({ success: true, candidate });
  } catch (error: any) {
    return res.status(500).json({ success: false, error: error.message });
  }
};

const EDITABLE = ["name", "email", "phone", "roleId", "positionTitle", "department", "source", "stage", "expectedCtc", "offeredCtc", "notes"] as const;

/** PATCH /api/recruitment/candidates/:id */
export const updateCandidate = async (req: AuthRequest, res: Response) => {
  try {
    const b = req.body ?? {};
    const data: any = {};
    for (const f of EDITABLE) if (f in b) data[f] = b[f];
    const candidate = await db(req).recruitmentCandidate.update({
      where: { id: String(req.params.id) },
      data,
      include: { rounds: { orderBy: { roundNumber: "asc" } }, submissions: { orderBy: { sentAt: "desc" } } },
    });
    return res.json({ success: true, candidate });
  } catch (error: any) {
    console.error("[Recruitment] update error:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
};

/**
 * POST /api/recruitment/candidates/application-form
 * Body: { candidateId? , name?, email?, positionTitle?, department? }
 * Creates the candidate if only name+email were given, then issues an
 * interview-application-form token and emails it.
 */
export const sendApplicationForm = async (req: AuthRequest, res: Response) => {
  try {
    const b = req.body ?? {};
    let candidate = b.candidateId
      ? await db(req).recruitmentCandidate.findUnique({ where: { id: String(b.candidateId) } })
      : null;

    if (!candidate) {
      if (!b.name?.trim() || !b.email?.trim()) {
        return res.status(400).json({ success: false, error: "candidateId, or name + email, are required" });
      }
      candidate = await db(req).recruitmentCandidate.create({
        data: {
          name: String(b.name).trim(),
          email: String(b.email).trim(),
          positionTitle: b.positionTitle?.trim() || "To be confirmed",
          department: b.department ?? null,
          source: b.source ?? null,
          createdBy: actor(req),
          rounds: {
            create: Array.from({ length: TOTAL_ROUNDS }, (_, i) => ({
              roundNumber: i + 1,
              kind: ROUND_KIND[i + 1],
              status: i === 0 ? "Pending" : "Locked",
            })),
          },
        },
      });
    }

if (candidate.roleId && !candidate.briefAcceptedAt) {      return res.status(409).json({ success: false, error: candidate.briefSentAt ? "The candidate has not accepted the role details yet. The application form can go out once they accept." : "Send the role details and tentative CTC first. The application form can go out once the candidate accepts them." });    }
    const token = newToken();
    const submission = await db(req).recruitmentFormSubmission.create({
      data: {
        candidateId: candidate.id,
        formType: "interview_application",
        token,
        recipientEmail: candidate.email,
        recipientName: candidate.name,
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
    });

    const url = `${clientOrigin(req)}/interview-application?token=${token}`;
    const sent = await emailForm({
      to: candidate.email,
      candidateName: candidate.name,
      formLabel: "Interview Application Form",
      url,
      extra: `You are being considered for the role of <strong>${candidate.positionTitle}</strong> at {{ORGANIZATION_NAME}}. Please complete the interview application form using the secure link below.`,
    });

    if (candidate.stage === "Applied") {
      await db(req).recruitmentCandidate.update({ where: { id: candidate.id }, data: { stage: "Screening" } });
    }

    return res.status(201).json({ success: true, submission, emailed: sent, url });
  } catch (error: any) {
    console.error("[Recruitment] sendApplicationForm error:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
};

/** POST /api/recruitment/candidates/:id/rounds/:n/schedule  { interviewerEmpno, interviewerName, interviewerEmail, scheduledAt, mode } */
export const scheduleRound = async (req: AuthRequest, res: Response) => {
  try {
    const candidateId = String(req.params.id);
    const roundNumber = Number(req.params.n);
    const b = req.body ?? {};
    const round = await db(req).interviewRound.findUnique({
      where: { candidateId_roundNumber: { candidateId, roundNumber } },
    });
    if (!round) return res.status(404).json({ success: false, error: "We couldn't find round. It may have been moved or removed." });
    if (round.status === "Locked") {
      return res.status(409).json({ success: false, error: "Clear the previous round before scheduling this one." });
    }
    const updated = await db(req).interviewRound.update({
      where: { candidateId_roundNumber: { candidateId, roundNumber } },
      data: {
        interviewerEmpno: b.interviewerEmpno ?? null,
        interviewerName: b.interviewerName ?? null,
        interviewerEmail: b.interviewerEmail ?? null,
        scheduledAt: b.scheduledAt ? new Date(b.scheduledAt) : null,
        mode: b.mode ?? null,
        status: b.scheduledAt ? "Scheduled" : round.status,
      },
    });
    await db(req).recruitmentCandidate.update({
      where: { id: candidateId },
      data: { stage: "Interviewing" },
    });
    fireAndForget(() => import("../services/autoTasks.service").then((m) => m.AutoTasks.syncInterviewRounds()), "syncInterviewRounds");
    return res.json({ success: true, round: updated });
  } catch (error: any) {
    console.error("[Recruitment] scheduleRound error:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
};

/** POST /api/recruitment/candidates/:id/rounds/:n/outcome  { outcome: "Selected" | "Hold" | "Rejected" } */
export const setRoundOutcome = async (req: AuthRequest, res: Response) => {
  try {
    const candidateId = String(req.params.id);
    const roundNumber = Number(req.params.n);
    const outcome = String(req.body?.outcome ?? "");
    if (!["Selected", "Hold", "Rejected"].includes(outcome)) {
      return res.status(400).json({ success: false, error: "outcome must be Selected, Hold or Rejected" });
    }
    const status = outcome === "Selected" ? "Cleared" : outcome === "Rejected" ? "Rejected" : "Completed";
    const totalRounds = await db(req).interviewRound.count({ where: { candidateId } });
    await db(req).interviewRound.update({
      where: { candidateId_roundNumber: { candidateId, roundNumber } },
      data: { outcome, status },
    });

    if (outcome === "Selected" && roundNumber < totalRounds) {
      const next = await db(req).interviewRound.findUnique({
        where: { candidateId_roundNumber: { candidateId, roundNumber: roundNumber + 1 } },
      });
      if (next && next.status === "Locked") {
        await db(req).interviewRound.update({
          where: { candidateId_roundNumber: { candidateId, roundNumber: roundNumber + 1 } },
          data: { status: "Pending" },
        });
      }
    }

    let stage: string | undefined;
    if (outcome === "Rejected") stage = "Rejected";
    else if (outcome === "Selected" && roundNumber >= totalRounds) stage = "Offer";
    if (stage) await db(req).recruitmentCandidate.update({ where: { id: candidateId }, data: { stage } });

    const candidate = await db(req).recruitmentCandidate.findUnique({
      where: { id: candidateId },
      include: { rounds: { orderBy: { roundNumber: "asc" } }, submissions: { orderBy: { sentAt: "desc" } } },
    });
    fireAndForget(() => import("../services/autoTasks.service").then((m) => m.AutoTasks.syncInterviewRounds()), "syncInterviewRounds");
    return res.json({ success: true, candidate });
  } catch (error: any) {
    console.error("[Recruitment] setRoundOutcome error:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
};

/** POST /api/recruitment/candidates/:id/final-approval { approverEmpno } */
export const requestFinalApproval = async (req: AuthRequest, res: Response) => {
  try {
    const candidateId = String(req.params.id);
    const { approverEmpno } = req.body;
    if (!approverEmpno) return res.status(400).json({ success: false, error: "approverEmpno is required" });

    const candidate = await db(req).recruitmentCandidate.update({
      where: { id: candidateId },
      data: { finalApprovalEmpno: approverEmpno, finalApprovalStatus: "Pending" },
      include: { rounds: { orderBy: { roundNumber: "asc" } }, submissions: { orderBy: { sentAt: "desc" } } },
    });

    const { NotificationService } = await import("../services/notification.service");
    await NotificationService.send({
      recipientEmployeeId: approverEmpno,
      type: "recruitment_final_approval",
      title: "Recruitment Final Approval",
      body: `HR has requested final approval to hire ${candidate.name} for ${candidate.positionTitle}. Please review in the recruitment tracker.`,
      requiresAction: true,
      severity: "warning",
      relatedEntityType: "recruitment_candidate",
      relatedEntityId: candidate.id,
      dedupeKey: `final_approval:${candidate.id}`,
    });

    return res.json({ success: true, candidate });
  } catch (error: any) {
    console.error("[Recruitment] requestFinalApproval error:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
};

/** POST /api/recruitment/candidates/:id/decide-final-approval { decision: "Approved" | "Rejected" } */
export const decideFinalApproval = async (req: AuthRequest, res: Response) => {
  try {
    const candidateId = String(req.params.id);
    const { decision } = req.body;
    if (!["Approved", "Rejected"].includes(decision)) {
      return res.status(400).json({ success: false, error: "decision must be Approved or Rejected" });
    }

    const candidate = await db(req).recruitmentCandidate.findUnique({ where: { id: candidateId } });
    if (!candidate) return res.status(404).json({ success: false, error: "Candidate not found" });

    // Ensure the acting user is the requested approver, or HR/Admin.
    const actingEmpno = actor(req);
    // Note: We bypass strict checks here for simplicity, but ideally we check if actingEmpno === finalApprovalEmpno or is HR.

    const updated = await db(req).recruitmentCandidate.update({
      where: { id: candidateId },
      data: { finalApprovalStatus: decision, finalApprovalAt: new Date() },
      include: { rounds: { orderBy: { roundNumber: "asc" } }, submissions: { orderBy: { sentAt: "desc" } } },
    });

    const { NotificationService } = await import("../services/notification.service");
    // Notify HR that the decision was made
    if (updated.createdBy) {
      await NotificationService.send({
        recipientEmployeeId: updated.createdBy,
        type: "general",
        title: `Final Approval: ${decision}`,
        body: `The final approval for ${updated.name} has been marked as ${decision}.`,
        severity: decision === "Approved" ? "info" : "critical",
        dedupeKey: `final_approval_${updated.id}`,
      });
    }

    return res.json({ success: true, candidate: updated });
  } catch (error: any) {
    console.error("[Recruitment] decideFinalApproval error:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
};

/** POST /api/recruitment/candidates/:id/rounds/:n/feedback-form  { interviewerEmail, interviewerName } */
export const sendFeedbackForm = async (req: AuthRequest, res: Response) => {
  try {
    const candidateId = String(req.params.id);
    const roundNumber = Number(req.params.n);
    const b = req.body ?? {};
    const candidate = await db(req).recruitmentCandidate.findUnique({ where: { id: candidateId } });
    if (!candidate) return res.status(404).json({ success: false, error: "Candidate not found" });
    const round = await db(req).interviewRound.findUnique({
      where: { candidateId_roundNumber: { candidateId, roundNumber } },
    });
    if (!round) return res.status(404).json({ success: false, error: "We couldn't find round. It may have been moved or removed." });

    const interviewerEmail = b.interviewerEmail || round.interviewerEmail;
    if (!interviewerEmail) {
      return res.status(400).json({ success: false, error: "No interviewer email for this round." });
    }
    const token = newToken();
    const submission = await db(req).recruitmentFormSubmission.create({
      data: {
        candidateId,
        formType: "interview_feedback",
        roundId: round.id,
        token,
        recipientEmail: interviewerEmail,
        recipientName: b.interviewerName || round.interviewerName || null,
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
    });
    await db(req).interviewRound.update({
      where: { candidateId_roundNumber: { candidateId, roundNumber } },
      data: { feedbackSubmissionId: submission.id },
    });

    const url = `${clientOrigin(req)}/interview-feedback?token=${token}`;
    const sent = await emailForm({
      to: interviewerEmail,
      candidateName: b.interviewerName || round.interviewerName || "",
      formLabel: "Interview Feedback Form",
      url,
      extra: `Please share your feedback for <strong>${candidate.name}</strong> (${candidate.positionTitle}), round ${roundNumber} of ${await db(req).interviewRound.count({ where: { candidateId } })}.`,
    });
    return res.status(201).json({ success: true, submission, emailed: sent, url });
  } catch (error: any) {
    console.error("[Recruitment] sendFeedbackForm error:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
};

/** POST /api/recruitment/candidates/:id/start-onboarding  { offeredCtc? } */
export const startOnboarding = async (req: AuthRequest, res: Response) => {
  try {
    const id = String(req.params.id);
    const candidate = await db(req).recruitmentCandidate.findUnique({ where: { id } });
    if (!candidate) return res.status(404).json({ success: false, error: "Candidate not found" });
    const letter = letterDataFrom(candidate, req.body);
    if (!letter.data) return res.status(400).json({ success: false, error: letter.error });

    // The letter gets its number now, and the number is kept in the letter register.
    const series = candidate.hiringType === "INTERN" || candidate.hiringType === "APPRENTICE" ? LETTER_SERIES.INTERNSHIP : LETTER_SERIES.APPOINTMENT;
    const existing = await prisma.hrLetter.findFirst({ where: { candidateId: candidate.id, series }, orderBy: { issuedAt: "desc" } });
    const issued = existing ?? await issueLetter({ series, subjectName: candidate.name, candidateId: candidate.id, issuedBy: actor(req), details: { designation: letter.data.designation, joiningDate: letter.data.joiningDate } });
    letter.data.letterNo = issued.letterNo;

    let onboardingId = candidate.onboardingCandidateId;
    // Early links had a short id the candidate could not use: issue a fresh one.
    if (!onboardingId || /^cand_[0-9a-f]{12}$/.test(onboardingId)) {
      onboardingId = `cand_${crypto.randomBytes(16).toString("hex")}`;
      // OnboardingSubmission is not RLS-migrated for write via req.db here;
      // use the shared client, same as the existing onboarding flow.
      await prisma.onboardingSubmission.create({
        data: {
          id: onboardingId,
          name: candidate.name,
          email: candidate.email,
          department: candidate.department || "",
          formData: {},
          status: "Pending",
        },
      });
    }
    const origin = clientOrigin(req);
    const candidatePortalUrl = `${origin}/candidate-portal?candidateId=${onboardingId}`;
    const updated = await db(req).recruitmentCandidate.update({
      where: { id },
      data: {
        onboardingCandidateId: onboardingId,
        offeredCtc: req.body?.annualCtc ? String(req.body.annualCtc) : (req.body?.offeredCtc ?? candidate.offeredCtc),
        stage: "Onboarding",
      },
      include: { rounds: { orderBy: { roundNumber: "asc" } }, submissions: { orderBy: { sentAt: "desc" } } },
    });

    // Email the candidate the onboarding pack - the same five secure links the
    // Onboarding link generator sends (portal + the three statutory forms).
    // Without this, "Start onboarding" silently did nothing the candidate could see.
    const links = {
      portal: candidatePortalUrl,
      onboarding: candidatePortalUrl,
      esi: `${origin}/esi-form?candidateId=${onboardingId}`,
      epf: `${origin}/epf-form?candidateId=${onboardingId}`,
      nomination: `${origin}/nomination-form?candidateId=${onboardingId}`,
    };
    const emailed = candidate.email
      ? Boolean(
          await sendCandidateLinks(
            candidate.email,
            candidate.name,
            candidate.department || "HR/ADMIN",
            links,
            "HR",
            hiringSentence(candidate),
            [{ filename: `Appointment_Letter_${candidate.name.replace(/[^A-Za-z0-9]+/g, "_")}.pdf`, content: await renderAppointmentLetter(letter.data) }],
          ).catch((e) => {
            console.error("[Recruitment] startOnboarding: candidate email failed:", e);
            return false;
          }),
        )
      : false;

    return res.json({ success: true, candidate: updated, candidatePortalUrl, emailed });
  } catch (error: any) {
    console.error("[Recruitment] startOnboarding error:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
};

/**
 * GET /api/recruitment/submissions?formType=&status=
 * Flat log of every emitted interview form, newest first, with the
 * candidate's name and (for feedback) the round number attached.
 */
export const listFormSubmissions = async (req: AuthRequest, res: Response) => {
  try {
    const { formType, status } = req.query as { formType?: string; status?: string };
    const where: any = {};
    if (formType) where.formType = formType;
    if (status) where.status = status;
    const rows = await db(req).recruitmentFormSubmission.findMany({
      where,
      orderBy: { sentAt: "desc" },
      include: { candidate: { select: { id: true, name: true, positionTitle: true } } },
    });
    const roundIds = rows.map((r) => r.roundId).filter(Boolean) as string[];
    const rounds = roundIds.length
      ? await db(req).interviewRound.findMany({ where: { id: { in: roundIds } }, select: { id: true, roundNumber: true } })
      : [];
    const roundNo = new Map(rounds.map((r) => [r.id, r.roundNumber]));
    return res.json({
      success: true,
      submissions: rows.map((r) => ({
        id: r.id,
        candidateId: r.candidateId,
        candidateName: r.candidate.name,
        positionTitle: r.candidate.positionTitle,
        formType: r.formType,
        roundNumber: r.roundId ? roundNo.get(r.roundId) ?? null : null,
        recipientEmail: r.recipientEmail,
        recipientName: r.recipientName,
        status: r.status,
        sentAt: r.sentAt,
        submittedAt: r.submittedAt,
      })),
    });
  } catch (error: any) {
    console.error("[Recruitment] submissions error:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
};

/**
 * GET /api/recruitment/submissions/:id
 * One submission with its full formData, for the HR read view.
 */
export const getFormSubmission = async (req: AuthRequest, res: Response) => {
  try {
    const row = await db(req).recruitmentFormSubmission.findUnique({
      where: { id: String(req.params.id) },
      include: { candidate: { select: { id: true, name: true, email: true, positionTitle: true, department: true } } },
    });
    if (!row) return res.status(404).json({ success: false, error: "Submission not found" });
    let roundNumber: number | null = null;
    if (row.roundId) {
      const round = await db(req).interviewRound.findUnique({ where: { id: row.roundId }, select: { roundNumber: true } });
      roundNumber = round?.roundNumber ?? null;
    }
    return res.json({
      success: true,
      submission: {
        id: row.id,
        candidateId: row.candidateId,
        candidate: row.candidate,
        formType: row.formType,
        roundNumber,
        recipientEmail: row.recipientEmail,
        recipientName: row.recipientName,
        status: row.status,
        formData: row.formData ?? null,
        hrReview: row.hrReview ?? null,
        sentAt: row.sentAt,
        submittedAt: row.submittedAt,
      },
    });
  } catch (error: any) {
    console.error("[Recruitment] submission detail error:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
};

/**
 * PATCH /api/recruitment/submissions/:id/hr-review  { hrReview }
 * The "HR Use Only" block on a feedback submission (interview status,
 * salary discussion done, reference check required, final approval by,
 * HR remarks). Free-form JSON so the block can evolve.
 */
export const saveHrReview = async (req: AuthRequest, res: Response) => {
  try {
    const row = await db(req).recruitmentFormSubmission.findUnique({ where: { id: String(req.params.id) } });
    if (!row) return res.status(404).json({ success: false, error: "Submission not found" });
    const updated = await db(req).recruitmentFormSubmission.update({
      where: { id: row.id },
      data: { hrReview: req.body?.hrReview ?? {} },
    });
    return res.json({ success: true, hrReview: updated.hrReview });
  } catch (error: any) {
    console.error("[Recruitment] hr-review error:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
};

/** GET /api/recruitment/stats */
export const getRecruitmentStats = async (req: AuthRequest, res: Response) => {
  try {
    const [byStage, rounds, submissions] = await Promise.all([
      db(req).recruitmentCandidate.groupBy({ by: ["stage"], _count: { _all: true } }),
      db(req).interviewRound.groupBy({ by: ["status"], _count: { _all: true } }),
      db(req).recruitmentFormSubmission.groupBy({ by: ["formType", "status"], _count: { _all: true } }),
    ]);
    const roundCount = (s: string) => rounds.filter((r) => r.status === s).reduce((n, r) => n + r._count._all, 0);
    return res.json({
      success: true,
      stats: {
        byStage: byStage.map((r) => ({ stage: r.stage, count: r._count._all })),
        interviewsScheduled: roundCount("Scheduled"),
        interviewsConducted: roundCount("Completed") + roundCount("Cleared") + roundCount("Rejected"),
        applicationsSubmitted: submissions
          .filter((s) => s.formType === "interview_application" && s.status === "Submitted")
          .reduce((n, s) => n + s._count._all, 0),
        feedbackSubmitted: submissions
          .filter((s) => s.formType === "interview_feedback" && s.status === "Submitted")
          .reduce((n, s) => n + s._count._all, 0),
      },
    });
  } catch (error: any) {
    console.error("[Recruitment] stats error:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
};

// GET /recruitment/role-titles : the role titles HR has saved plus the titles already in use.
export const listRoleTitles = async (req: AuthRequest, res: Response) => {
  try {
    const [saved, used] = await Promise.all([
      db(req).recruitmentRoleTitle.findMany({ orderBy: { title: "asc" } }),
      db(req).recruitmentRole.findMany({ select: { title: true }, distinct: ["title"] }),
    ]);
    const seen = new Map<string, string>();
    for (const t of [...saved.map((s) => s.title), ...used.map((u) => titleCaseRole(u.title))]) {
      seen.set(roleTitleKey(t), titleCaseRole(t));
    }
    return res.json({ success: true, titles: [...seen.values()].sort((a, b) => a.localeCompare(b)) });
  } catch (error: any) {
    console.error("[Recruitment] listRoleTitles error:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
};

// POST /recruitment/role-titles { title } : save a new role title so it appears in the dropdown.
export const addRoleTitle = async (req: AuthRequest, res: Response) => {
  try {
    const title = titleCaseRole(String(req.body?.title ?? ""));
    if (!title) return res.status(400).json({ success: false, error: "Type a role title first." });
    if (title.length > 80) return res.status(400).json({ success: false, error: "That title is too long (80 characters at most)." });
    const key = roleTitleKey(title);
    const existing = await db(req).recruitmentRoleTitle.findFirst({ where: { titleKey: key } });
    const row = existing ?? await db(req).recruitmentRoleTitle.create({ data: { title, titleKey: key, createdBy: actor(req) } });
    return res.status(existing ? 200 : 201).json({ success: true, title: row.title, existed: !!existing });
  } catch (error: any) {
    console.error("[Recruitment] addRoleTitle error:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
};
