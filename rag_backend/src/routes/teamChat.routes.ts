import { Router, Response, NextFunction } from "express";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import multer from "multer";
import prisma from "../prisma/client";
import { authMiddleware, AuthRequest } from "../middleware/authMiddleware";
import { requireAuth } from "../middleware/rbac";
import { sealFile, openFile } from "../config/fileVault";
import { LOCAL_STORAGE_ROOT } from "../config/supabase-storage";
import { NotificationService } from "../services/notification.service";
import { DEFAULT_ORG_ID } from "../config/defaultOrg";
import { findMentions } from "../utils/mentions";
import { PolicyConfigService } from "../services/policyConfig.service";
import { shrinkUpload } from "../config/imageShrink";

/**
 * One room for managers and senior management: messages with a topic, mentions and pictures. Nobody else can read or
 * write it. Text and pictures are compressed without loss and encrypted (AES-256-GCM) before they are stored, and
 * nothing is edited or deleted: it is a record. The ordinary channel addresses cannot open this room.
 */
export const CHAT_ROOM = "leadership";
export const CHAT_ROLES = ["TEAM_LEADER", "SENIOR_MANAGER", "MANAGEMENT", "DIRECTOR", "HR", "ADMIN"];

const router = Router();
const members = (req: AuthRequest, res: Response, next: NextFunction) =>
    CHAT_ROLES.includes(String(req.user?.role)) && req.user?.employee_id ? next() : res.status(403).json({ success: false, message: "Chat is for managers and senior management." });
router.use("/team-chat", authMiddleware, requireAuth, members);

// "Anything new?" costs no database work: open screens ask this and fetch only when it moves.
let stamp = Date.now();

const seal = (text: string) => "z1:" + sealFile(Buffer.from(text, "utf8")).toString("base64");
const open = (stored: string) => (stored.startsWith("z1:") ? openFile(Buffer.from(stored.slice(3), "base64")).toString("utf8") : stored);

async function people() {
    const users = await prisma.user.findMany({ where: { role: { in: CHAT_ROLES as never } }, select: { employee_id: true, username: true, role: true }, orderBy: { username: "asc" } });
    const records = await prisma.employee.findMany({ where: { EMPNO: { in: users.map((u) => u.employee_id) } }, select: { EMPNO: true, name: true, designation: true, department: true, status: true, deletedAt: true, photoDataUrl: true } });
    const by = new Map(records.map((e) => [e.EMPNO, e]));
    return users
        .filter((u) => u.employee_id && !(by.get(u.employee_id)?.deletedAt) && by.get(u.employee_id)?.status !== "EXITED")
        .map((u) => {
            const e = by.get(u.employee_id);
            return { empno: u.employee_id, name: e?.name?.trim() || u.username, title: e ? [e.designation, e.department].filter(Boolean).join(", ") : "Senior management", photo: e?.photoDataUrl ?? null };
        });
}

const ensureRoom = () => prisma.channel.upsert({ where: { id: CHAT_ROOM }, update: {}, create: { id: CHAT_ROOM, kind: "leadership", name: "Chat", createdBy: "system", organizationId: DEFAULT_ORG_ID } });

type Meta = { topic?: string; mentions?: string[]; tags?: { empno: string; text: string }[] };
const metaOf = (v: unknown): Meta => (v && typeof v === "object" && !Array.isArray(v) ? (v as Meta) : {});

router.get("/team-chat/people", async (_req, res) => { res.json({ success: true, people: await people() }); });

// Who handles a matter, for "Reply in chat": money goes to the finance person, everything else to HR.
router.get("/team-chat/contact", async (req, res) => {
    const finance = req.query.area === "finance";
    const empno = finance
        ? (await PolicyConfigService.get<string>("payroll.confirmer_empno")) || "EMP006"
        : (await PolicyConfigService.get<string>("chat.hr_contact_empno")) || "EMP004";
    res.json({ success: true, empno });
});

router.get("/team-chat/state", async (req: AuthRequest, res) => {
    const mine = await prisma.channelMember.findUnique({ where: { channelId_employeeId: { channelId: CHAT_ROOM, employeeId: req.user!.employee_id! } }, select: { lastReadAt: true } });
    const unread = await prisma.channelMessage.count({ where: { channelId: CHAT_ROOM, authorEmpno: { not: req.user!.employee_id! }, ...(mine?.lastReadAt ? { createdAt: { gt: mine.lastReadAt } } : {}) } });
    res.json({ success: true, stamp, unread });
});
router.get("/team-chat/stamp", (_req, res) => { res.json({ stamp }); });

router.get("/team-chat/messages", async (req: AuthRequest, res) => {
    const before = typeof req.query.before === "string" ? new Date(req.query.before) : null;
    const topic = typeof req.query.topic === "string" && req.query.topic ? req.query.topic : null;
    const rows = await prisma.channelMessage.findMany({
        where: { channelId: CHAT_ROOM, ...(before && !Number.isNaN(before.getTime()) ? { createdAt: { lt: before } } : {}), ...(topic ? { mentions: { path: ["topic"], equals: topic } } : {}) },
        orderBy: { createdAt: "desc" }, take: 60, include: { attachments: true },
    });
    const messages = rows.reverse().map((m) => ({
        id: m.id, author: m.authorEmpno, body: open(m.body), ...metaOf(m.mentions), createdAt: m.createdAt,
        images: m.attachments.map((a) => ({ id: a.id, name: a.fileName })),
    }));
    res.json({ success: true, messages, more: rows.length === 60 });
});

router.get("/team-chat/topics", async (_req, res) => {
    const rows = await prisma.channelMessage.findMany({ where: { channelId: CHAT_ROOM }, orderBy: { createdAt: "desc" }, take: 500, select: { mentions: true } });
    res.json({ success: true, topics: [...new Set(rows.map((r) => metaOf(r.mentions).topic).filter(Boolean))].slice(0, 40) });
});

router.post("/team-chat/read", async (req: AuthRequest, res) => {
    await ensureRoom();
    const employeeId = req.user!.employee_id!;
    await prisma.channelMember.upsert({
        where: { channelId_employeeId: { channelId: CHAT_ROOM, employeeId } },
        update: { lastReadAt: new Date() },
        create: { channelId: CHAT_ROOM, employeeId, lastReadAt: new Date(), organizationId: DEFAULT_ORG_ID },
    });
    res.json({ success: true });
});

// Pictures only, checked by their first bytes, not by what the file claims to be.
const kindOf = (b: Buffer): { ext: string; mime: string } | null =>
    b[0] === 0xff && b[1] === 0xd8 ? { ext: "jpg", mime: "image/jpeg" }
        : b.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])) ? { ext: "png", mime: "image/png" }
            : b.subarray(0, 4).toString() === "RIFF" && b.subarray(8, 12).toString() === "WEBP" ? { ext: "webp", mime: "image/webp" }
                : b.subarray(0, 4).toString() === "GIF8" ? { ext: "gif", mime: "image/gif" }
                    : null;
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 4 } }).array("images", 4);
const dir = () => path.join(LOCAL_STORAGE_ROOT, "chat-private");

router.post("/team-chat/messages", (req, res, next) => upload(req, res, (e: unknown) => (e ? res.status(400).json({ success: false, message: "Up to 4 pictures of 10 MB each." }) : next())), async (req: AuthRequest, res) => {
    const files = ((req as { files?: Express.Multer.File[] }).files ?? []);
    const text = String(req.body?.body ?? "").trim().slice(0, 4000);
    const topic = String(req.body?.topic ?? "").trim().slice(0, 80);
    if (!text && !files.length) return res.status(400).json({ success: false, message: "Write a message or add a picture." });
    const kinds = files.map((f) => kindOf(f.buffer));
    if (kinds.some((k) => !k)) return res.status(400).json({ success: false, message: "Only JPG, PNG, WEBP or GIF pictures." });

    const everyone = await people();
    const me = req.user!.employee_id!;
    // Writing someone's name is the mention.
    const tags = findMentions(text, everyone);
    const mentions = tags.map((t) => t.empno).filter((x) => x !== me);

    await ensureRoom();
    const message = await prisma.channelMessage.create({
        data: { channelId: CHAT_ROOM, authorEmpno: me, body: seal(text), mentions: { ...(topic ? { topic } : {}), ...(mentions.length ? { mentions } : {}), ...(tags.length ? { tags } : {}) }, organizationId: DEFAULT_ORG_ID },
    });
    if (files.length) fs.mkdirSync(dir(), { recursive: true });
    for (let i = 0; i < files.length; i++) {
        const name = `${crypto.randomUUID()}.${kinds[i]!.ext}`;
        fs.writeFileSync(path.join(dir(), name), sealFile(await shrinkUpload(files[i].buffer, kinds[i]!.mime)));
        await prisma.messageAttachment.create({ data: { messageId: message.id, fileName: name, url: `chat-private/${name}`, mimeType: kinds[i]!.mime, sizeBytes: files[i].size, organizationId: DEFAULT_ORG_ID } });
    }
    stamp = Math.max(Date.now(), stamp + 1);

    const from = everyone.find((p) => p.empno === me)?.name ?? "Someone";
    for (const to of mentions) {
        await NotificationService.send({
            recipientEmployeeId: to, type: "channel_mention", severity: "warning",
            title: `${from} mentioned you${topic ? ` about ${topic}` : ""}`,
            body: text.slice(0, 140) || "Sent a picture",
            relatedEntityType: "team_chat", relatedEntityId: message.id, dedupeKey: `chat:${message.id}:${to}`,
        }).catch(() => undefined);
    }
    // Everyone else gets one quiet notice until they next open the chat - not one per message.
    const reads = await prisma.channelMember.findMany({ where: { channelId: CHAT_ROOM }, select: { employeeId: true, lastReadAt: true } });
    const readAt = new Map(reads.map((r) => [r.employeeId, r.lastReadAt?.getTime() ?? 0]));
    for (const p of everyone) {
        if (p.empno === me || mentions.includes(p.empno)) continue;
        await NotificationService.send({
            recipientEmployeeId: p.empno, type: "channel_message", severity: "info",
            title: "New messages in the management chat", body: `${from} wrote something.`,
            relatedEntityType: "team_chat", relatedEntityId: message.id, dedupeKey: `chat-new:${readAt.get(p.empno) ?? 0}`,
        }).catch(() => undefined);
    }
    return res.status(201).json({ success: true, id: message.id });
});

router.get("/team-chat/files/:id", async (req, res) => {
    const a = await prisma.messageAttachment.findUnique({ where: { id: String(req.params.id) }, include: { message: { select: { channelId: true } } } });
    if (!a || a.message.channelId !== CHAT_ROOM) return res.status(404).json({ message: "Not found" });
    const file = path.join(dir(), path.basename(a.fileName));
    if (!fs.existsSync(file)) return res.status(404).json({ message: "Not found" });
    res.type(a.mimeType ?? "application/octet-stream");
    res.setHeader("Cache-Control", "private, max-age=3600");
    return res.send(openFile(fs.readFileSync(file)));
});

export default router;
