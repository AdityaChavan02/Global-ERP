import { Response } from "express";
import prisma from "../prisma/client";
import { AuthRequest } from "../middleware/authMiddleware";

// HR shapes the interview plan of one candidate: how many rounds, what each is, remarks on a round,
// and dated notes on the candidate. Runs on the same RLS-bound client as the rest of recruitment.

const db = (req: AuthRequest): typeof prisma => (req.db as typeof prisma | undefined) ?? prisma;
const actor = (req: AuthRequest) => req.user?.employee_id ?? req.user?.empno ?? "";
const MAX_ROUNDS = 8;
const KINDS = ["HR", "Technical", "Managerial", "Practical test", "Final", "Other"];

const full = (req: AuthRequest, id: string) =>
    db(req).recruitmentCandidate.findUnique({
        where: { id },
        include: { rounds: { orderBy: { roundNumber: "asc" } }, submissions: { orderBy: { sentAt: "desc" } }, notesLog: { orderBy: { createdAt: "desc" } } },
    });

/** POST /api/recruitment/candidates/:id/rounds  { kind? } - adds a round at the end. */
export const addRound = async (req: AuthRequest, res: Response) => {
    try {
        const candidateId = String(req.params.id);
        const candidate = await db(req).recruitmentCandidate.findUnique({ where: { id: candidateId }, include: { rounds: { orderBy: { roundNumber: "asc" } } } });
        if (!candidate) return res.status(404).json({ success: false, error: "Candidate not found" });
        if (candidate.rounds.length >= MAX_ROUNDS) return res.status(400).json({ success: false, error: `A candidate can have at most ${MAX_ROUNDS} rounds.` });
        if (["Rejected", "Withdrawn", "Hired"].includes(candidate.stage)) return res.status(400).json({ success: false, error: `This candidate is ${candidate.stage.toLowerCase()}, so rounds cannot be added.` });
        const kind = String(req.body?.kind ?? "").trim().slice(0, 40) || "Other";
        const last = candidate.rounds[candidate.rounds.length - 1];
        // The new round can start straight away only when every earlier round is cleared.
        const ready = candidate.rounds.every((r) => r.status === "Cleared");
        await db(req).interviewRound.create({
            data: { candidateId, roundNumber: (last?.roundNumber ?? 0) + 1, kind, status: ready ? "Pending" : "Locked" },
        });
        // A candidate who had cleared every round and was moved to Offer goes back to interviewing.
        if (candidate.stage === "Offer" && ready) await db(req).recruitmentCandidate.update({ where: { id: candidateId }, data: { stage: "Interviewing" } });
        return res.status(201).json({ success: true, candidate: await full(req, candidateId) });
    } catch (e: any) {
        console.error("[Recruitment] addRound error:", e);
        return res.status(500).json({ success: false, error: "We couldn't add the round just now. Please try again." });
    }
};

/** DELETE /api/recruitment/candidates/:id/rounds/:n - removes the last round, only if it has not started. */
export const removeRound = async (req: AuthRequest, res: Response) => {
    try {
        const candidateId = String(req.params.id);
        const n = Number(req.params.n);
        const rounds = await db(req).interviewRound.findMany({ where: { candidateId }, orderBy: { roundNumber: "asc" } });
        if (rounds.length <= 1) return res.status(400).json({ success: false, error: "A candidate needs at least one round." });
        const last = rounds[rounds.length - 1];
        if (last.roundNumber !== n) return res.status(400).json({ success: false, error: "Be removed is done by the last round. Please ask them if you need a hand." });
        if (!["Locked", "Pending"].includes(last.status) || last.scheduledAt || last.interviewerEmpno || last.interviewerEmail) {
            return res.status(400).json({ success: false, error: "This round already has an interviewer or a date. Cancel it instead of removing it." });
        }
        await db(req).interviewRound.delete({ where: { candidateId_roundNumber: { candidateId, roundNumber: n } } });
        // If every remaining round is cleared, the candidate is ready for the offer.
        const left = rounds.slice(0, -1);
        const cand = await db(req).recruitmentCandidate.findUnique({ where: { id: candidateId }, select: { stage: true } });
        if (left.every((r) => r.status === "Cleared") && cand && ["Applied", "Screening", "Interviewing"].includes(cand.stage)) {
            await db(req).recruitmentCandidate.update({ where: { id: candidateId }, data: { stage: "Offer" } });
        }
        return res.json({ success: true, candidate: await full(req, candidateId) });
    } catch (e: any) {
        console.error("[Recruitment] removeRound error:", e);
        return res.status(500).json({ success: false, error: "We couldn't remove the round just now. Please try again." });
    }
};

/** PATCH /api/recruitment/candidates/:id/rounds/:n  { kind?, remarks? } */
export const updateRound = async (req: AuthRequest, res: Response) => {
    try {
        const candidateId = String(req.params.id);
        const n = Number(req.params.n);
        const data: Record<string, unknown> = {};
        if ("kind" in (req.body ?? {})) data.kind = String(req.body.kind ?? "").trim().slice(0, 40) || null;
        if ("remarks" in (req.body ?? {})) data.remarks = String(req.body.remarks ?? "").trim().slice(0, 2000) || null;
        if (Object.keys(data).length === 0) return res.status(400).json({ success: false, error: "Nothing to change." });
        await db(req).interviewRound.update({ where: { candidateId_roundNumber: { candidateId, roundNumber: n } }, data });
        return res.json({ success: true, candidate: await full(req, candidateId) });
    } catch (e: any) {
        return res.status(500).json({ success: false, error: "We couldn't save the round just now. Please try again." });
    }
};

/** POST /api/recruitment/candidates/:id/notes  { note } */
export const addCandidateNote = async (req: AuthRequest, res: Response) => {
    try {
        const candidateId = String(req.params.id);
        const note = String(req.body?.note ?? "").trim().slice(0, 4000);
        if (!note) return res.status(400).json({ success: false, error: "Write the note first." });
        const empno = actor(req);
        const emp = empno ? await prisma.employee.findUnique({ where: { EMPNO: empno }, select: { name: true } }) : null;
        await db(req).recruitmentCandidateNote.create({ data: { candidateId, note, authorEmpno: empno || null, authorName: emp?.name?.trim() || null } });
        return res.status(201).json({ success: true, candidate: await full(req, candidateId) });
    } catch (e: any) {
        console.error("[Recruitment] addCandidateNote error:", e);
        return res.status(500).json({ success: false, error: "We couldn't save the note just now. Please try again." });
    }
};

/** DELETE /api/recruitment/candidates/:id/notes/:noteId */
export const deleteCandidateNote = async (req: AuthRequest, res: Response) => {
    try {
        await db(req).recruitmentCandidateNote.deleteMany({ where: { id: String(req.params.noteId), candidateId: String(req.params.id) } });
        return res.json({ success: true, candidate: await full(req, String(req.params.id)) });
    } catch {
        return res.status(500).json({ success: false, error: "Could not delete the note." });
    }
};

export const ROUND_KIND_OPTIONS = KINDS;

/** GET /api/recruitment/interviewers - department heads, managers and HR people HR can pick as interviewers. */
export const listInterviewers = async (req: AuthRequest, res: Response) => {
    try {
        const users = await prisma.user.findMany({
            where: { role: { in: ["TEAM_LEADER", "SENIOR_MANAGER", "MANAGEMENT", "HR"] } },
            select: { employee_id: true, role: true, email: true },
        });
        const ids = users.map((u) => u.employee_id).filter(Boolean) as string[];
        const emps = await prisma.employee.findMany({
            where: { EMPNO: { in: ids }, deletedAt: null, exitDate: null },
            select: { EMPNO: true, name: true, department: true, designation: true, presentEmail: true, permanentEmail: true },
            orderBy: { name: "asc" },
        });
        const real = (e?: string | null) => (e && !/@erp\.local$/i.test(e) ? e : "");
        const roleBy = new Map(users.map((u) => [u.employee_id, u.role]));
        const data = emps.map((e) => ({
            empNo: e.EMPNO, name: e.name.trim(), department: e.department, designation: e.designation,
            email: real(e.presentEmail) || real(e.permanentEmail) || "", level: roleBy.get(e.EMPNO) === "HR" ? "HR" : "Head or manager",
        }));
        return res.json({ success: true, data });
    } catch (e: any) {
        return res.status(500).json({ success: false, error: "We couldn't load interviewers just now. Please try again in a moment." });
    }
};
