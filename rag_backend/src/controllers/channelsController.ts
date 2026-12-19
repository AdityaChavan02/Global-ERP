import { Response } from "express";
import prisma from "../prisma/client";
import { AuthRequest } from "../middleware/authMiddleware";
import { NotificationService } from "../services/notification.service";

// Team chat: manager-created named channels + DMs. Every query runs through
// the RLS-bound req.db client (rls.channel_member / rls.channel_manageable).
// Notification fan-out on @mentions and /task refs uses the bypass client
// (system action), same as the task activity log.

const db = (req: AuthRequest): typeof prisma => (req.db as typeof prisma | undefined) ?? prisma;
const me = (req: AuthRequest) => req.user?.employee_id ?? req.user?.empno ?? "";

type MentionSpan =
  | { type: "mention"; empno: string; name?: string }
  | { type: "task"; taskId: string; title?: string };

const isHeadRole = (req: AuthRequest) =>
  ["TEAM_LEADER", "SENIOR_MANAGER", "MANAGEMENT", "ADMIN", "HR"].includes(req.user?.role ?? "");

/** App-level membership guard (belt and braces alongside RLS; also holds when
 *  the RLS client falls back to the bypass connection). */
async function amMember(req: AuthRequest, channelId: string): Promise<boolean> {
  if (channelId === "leadership") return false; // the management room is opened only by its own, role-checked addresses
  if (req.user?.role === "ADMIN") return true;
  const row = await prisma.channelMember.findUnique({
    where: { channelId_employeeId: { channelId, employeeId: me(req) } },
  });
  return !!row;
}

/** May this person rename the channel or decide who is in it? Its owner, or an administrator; never in a direct message. */
async function mayManage(req: AuthRequest, channelId: string): Promise<boolean> {
  const channel = await prisma.channel.findUnique({ where: { id: channelId }, select: { kind: true } });
  if (!channel || channel.kind === "dm") return false;
  if (req.user?.role === "ADMIN") return true;
  const row = await prisma.channelMember.findUnique({ where: { channelId_employeeId: { channelId, employeeId: me(req) } } });
  return row?.role === "owner";
}

/** A message can be changed by the person who wrote it, while they are still in the channel. */
async function myMessage(req: AuthRequest, messageId: string): Promise<boolean> {
  const m = await prisma.channelMessage.findUnique({ where: { id: messageId }, select: { authorEmpno: true, channelId: true } });
  return !!m && m.authorEmpno === me(req) && (await amMember(req, m.channelId));
}

/** GET /api/channels - my channels + DMs, newest activity first, with unread + last message. */
export const listChannels = async (req: AuthRequest, res: Response) => {
  try {
    const mine = await db(req).channelMember.findMany({
      where: { employeeId: me(req) },
      include: {
        channel: {
          include: {
            members: { select: { employeeId: true, role: true } },
            messages: { orderBy: { createdAt: "desc" }, take: 1 },
          },
        },
      },
    });
    const rows = mine
      .filter((m) => !m.channel.archived && m.channel.kind !== "leadership")
      .map((m) => {
        const last = m.channel.messages[0] ?? null;
        return {
          id: m.channel.id,
          kind: m.channel.kind,
          name: m.channel.name,
          description: m.channel.description,
          color: m.channel.color,
          icon: m.channel.icon,
          myRole: m.role,
          memberIds: m.channel.members.map((x) => x.employeeId),
          lastMessage: last ? { body: last.body, authorEmpno: last.authorEmpno, createdAt: last.createdAt } : null,
          lastActivityAt: last?.createdAt ?? m.channel.updatedAt,
          unread: last && (!m.lastReadAt || last.createdAt > m.lastReadAt) && last.authorEmpno !== me(req) ? true : false,
        };
      })
      .sort((a, b) => new Date(b.lastActivityAt).getTime() - new Date(a.lastActivityAt).getTime());
    return res.json({ success: true, channels: rows });
  } catch (error: any) {
    console.error("[Channels] list error:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
};

/** POST /api/channels - create a named channel. Manager / HR / admin only. */
export const createChannel = async (req: AuthRequest, res: Response) => {
  try {
    if (!isHeadRole(req)) {
      return res.status(403).json({ success: false, error: "Create a channel is done by a department manager. Please ask them if you need a hand." });
    }
    const b = req.body ?? {};
    if (!b.name?.trim()) return res.status(400).json({ success: false, error: "name is required" });
    const memberIds: string[] = Array.from(new Set([me(req), ...(Array.isArray(b.memberEmpnos) ? b.memberEmpnos : [])].filter(Boolean)));
    // Create the channel, then the membership rows one at a time, creator
    // first. A nested `members: { create }` runs in the same transaction as
    // the channel INSERT, where the member row's SELECT policy cannot see the
    // parent channel (or the earlier sibling rows) yet, so INSERT ... RETURNING
    // is rejected.
    const created = await db(req).channel.create({
      data: {
        kind: "channel",
        name: String(b.name).trim(),
        description: b.description ?? null,
        color: b.color ?? null,
        icon: b.icon ?? null,
        createdBy: me(req),
      },
    });
    for (const e of memberIds) {
      await db(req).channelMember.create({ data: { channelId: created.id, employeeId: e, role: e === me(req) ? "owner" : "member" } });
    }
    const channel = await db(req).channel.findUnique({
      where: { id: created.id },
      include: { members: { select: { employeeId: true, role: true } } },
    });
    return res.status(201).json({ success: true, channel });
  } catch (error: any) {
    console.error("[Channels] create error:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
};

/** POST /api/channels/dm { employeeId } - find or create a 1:1 DM. */
export const openDm = async (req: AuthRequest, res: Response) => {
  try {
    const other = String(req.body?.employeeId ?? "");
    if (!other || other === me(req)) return res.status(400).json({ success: false, error: "employeeId is required" });

    // existing DM containing exactly these two?
    const mineDms = await db(req).channelMember.findMany({
      where: { employeeId: me(req), channel: { kind: "dm" } },
      include: { channel: { include: { members: { select: { employeeId: true } } } } },
    });
    const existing = mineDms.find((m) => {
      const ids = m.channel.members.map((x) => x.employeeId).sort();
      return ids.length === 2 && ids.includes(other) && ids.includes(me(req));
    });
    if (existing) return res.json({ success: true, channel: { id: existing.channel.id, kind: "dm", memberIds: [me(req), other] } });

    const channel = await db(req).channel.create({
      data: {
        kind: "dm",
        createdBy: me(req),
      },
    });
    // Creator first (see createChannel), then the other party.
    await db(req).channelMember.create({ data: { channelId: channel.id, employeeId: me(req), role: "member" } });
    await db(req).channelMember.create({ data: { channelId: channel.id, employeeId: other, role: "member" } });
    return res.status(201).json({ success: true, channel: { id: channel.id, kind: "dm", memberIds: [me(req), other] } });
  } catch (error: any) {
    console.error("[Channels] dm error:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
};

/** GET /api/channels/:id */
export const getChannel = async (req: AuthRequest, res: Response) => {
  try {
    const _cid = String(req.params.id);
    if (!(await amMember(req, _cid))) return res.status(403).json({ success: false, error: "Not a member of this channel." });
    const channel = await db(req).channel.findUnique({
      where: { id: String(req.params.id) },
      include: { members: { select: { employeeId: true, role: true, lastReadAt: true } } },
    });
    if (!channel) return res.status(404).json({ success: false, error: "We couldn't find channel. It may have been moved or removed." });
    return res.json({ success: true, channel });
  } catch (error: any) {
    return res.status(500).json({ success: false, error: error.message });
  }
};

/** PATCH /api/channels/:id - owner edits name / description / colour / icon / archived. */
export const updateChannel = async (req: AuthRequest, res: Response) => {
  try {
    if (!(await mayManage(req, String(req.params.id)))) return res.status(403).json({ success: false, error: "Change it is done by the channel owner. Please ask them if you need a hand." });
    const b = req.body ?? {};
    const data: Record<string, unknown> = {};
    for (const f of ["name", "description", "color", "icon", "archived"]) if (f in b) data[f] = b[f];
    const channel = await db(req).channel.update({ where: { id: String(req.params.id) }, data });
    return res.json({ success: true, channel });
  } catch (error: any) {
    console.error("[Channels] update error:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
};

/** POST /api/channels/:id/members { employeeIds } */
export const addMembers = async (req: AuthRequest, res: Response) => {
  try {
    const id = String(req.params.id);
    if (!(await mayManage(req, id))) return res.status(403).json({ success: false, error: "Add people is done by the channel owner. Please ask them if you need a hand." });
    const ids: string[] = Array.isArray(req.body?.employeeIds) ? req.body.employeeIds.filter(Boolean) : [];
    for (const e of ids) {
      await db(req).channelMember.upsert({
        where: { channelId_employeeId: { channelId: id, employeeId: e } },
        update: {},
        create: { channelId: id, employeeId: e },
      });
    }
    const channel = await db(req).channel.findUnique({ where: { id }, include: { members: { select: { employeeId: true, role: true } } } });
    return res.json({ success: true, channel });
  } catch (error: any) {
    console.error("[Channels] addMembers error:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
};

/** DELETE /api/channels/:id/members/:empno */
export const removeMember = async (req: AuthRequest, res: Response) => {
  try {
    // Anyone may leave; removing someone else needs the owner.
    if (String(req.params.empno) !== me(req) && !(await mayManage(req, String(req.params.id)))) {
      return res.status(403).json({ success: false, error: "Remove people is done by the channel owner. Please ask them if you need a hand." });
    }
    await db(req).channelMember.delete({
      where: { channelId_employeeId: { channelId: String(req.params.id), employeeId: String(req.params.empno) } },
    });
    return res.json({ success: true });
  } catch (error: any) {
    return res.status(500).json({ success: false, error: error.message });
  }
};

/** GET /api/channels/:id/messages?before=<iso>&limit=50 */
export const listMessages = async (req: AuthRequest, res: Response) => {
  try {
    const _cid = String(req.params.id);
    if (!(await amMember(req, _cid))) return res.status(403).json({ success: false, error: "Not a member of this channel." });
    const id = String(req.params.id);
    const { before, limit } = req.query as Record<string, string>;
    const take = Math.min(100, Math.max(1, Number(limit) || 50));
    const messages = await db(req).channelMessage.findMany({
      where: { channelId: id, deletedAt: null, ...(before ? { createdAt: { lt: new Date(before) } } : {}) },
      orderBy: { createdAt: "desc" },
      take,
      include: { attachments: true },
    });
    return res.json({ success: true, messages: messages.reverse() });
  } catch (error: any) {
    console.error("[Channels] messages error:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
};

/** POST /api/channels/:id/messages { body, mentions?, attachments? } */
export const postMessage = async (req: AuthRequest, res: Response) => {
  try {
    const _cid = String(req.params.id);
    if (!(await amMember(req, _cid))) return res.status(403).json({ success: false, error: "Not a member of this channel." });
    const channelId = String(req.params.id);
    const b = req.body ?? {};
    if (!b.body?.trim() && !(Array.isArray(b.attachments) && b.attachments.length)) {
      return res.status(400).json({ success: false, error: "an empty message" });
    }
    const spans: MentionSpan[] = Array.isArray(b.mentions) ? b.mentions : [];
    // Message first, then attachment rows one at a time. A nested
    // `attachments: { create }` runs in the same transaction as the message
    // INSERT, where the attachment row's SELECT / INSERT policies cannot see
    // the parent message yet, so INSERT ... RETURNING is rejected.
    const created = await db(req).channelMessage.create({
      data: {
        channelId,
        authorEmpno: me(req),
        body: String(b.body ?? "").trim(),
        mentions: spans.length ? (spans as any) : undefined,
      },
    });
    for (const a of Array.isArray(b.attachments) ? b.attachments : []) {
      await db(req).messageAttachment.create({
        data: {
          messageId: created.id,
          fileName: String(a.fileName ?? "file"),
          url: String(a.url),
          mimeType: a.mimeType ?? null,
          sizeBytes: a.sizeBytes ?? null,
        },
      });
    }
    const message = await db(req).channelMessage.findUnique({ where: { id: created.id }, include: { attachments: true } });
    if (!message) return res.status(500).json({ success: false, error: "message vanished after insert" });

    // notification fan-out (bypass client; system action)
    const channel = await prisma.channel.findUnique({ where: { id: channelId } });
    const actorName = req.user?.name || me(req);
    const seen = new Set<string>();
    for (const s of spans) {
      if (s.type === "mention" && s.empno && s.empno !== me(req) && !seen.has("m" + s.empno)) {
        seen.add("m" + s.empno);
        await NotificationService.send({
          recipientEmployeeId: s.empno,
          type: "channel_mention",
          title: `${actorName} mentioned you`,
          body: message.body.slice(0, 140) || "in a channel",
          relatedEntityType: "channel_message",
          relatedEntityId: message.id,
          dedupeKey: `chanmsg:${message.id}:m:${s.empno}`,
        }).catch(() => {});
      }
      if (s.type === "task" && s.taskId && !seen.has("t" + s.taskId)) {
        seen.add("t" + s.taskId);
        const task = await prisma.task.findUnique({ where: { id: s.taskId }, select: { createdBy: true, title: true } });
        if (task?.createdBy && task.createdBy !== me(req)) {
          await NotificationService.send({
            recipientEmployeeId: task.createdBy,
            type: "task_referenced",
            title: `${actorName} referenced your task`,
            body: `${task.title} - in ${channel?.name ? "#" + channel.name : "a DM"}`,
            relatedEntityType: "task",
            relatedEntityId: s.taskId,
            requiresAction: false,
            dedupeKey: `chanmsg:${message.id}:t:${s.taskId}`,
          }).catch(() => {});
        }
      }
    }

    return res.status(201).json({ success: true, message });
  } catch (error: any) {
    console.error("[Channels] post error:", error);
    return res.status(500).json({ success: false, error: error.message });
  }
};

/** PATCH /api/channels/messages/:msgId { body } */
export const editMessage = async (req: AuthRequest, res: Response) => {
  try {
    if (!(await myMessage(req, String(req.params.msgId)))) return res.status(403).json({ success: false, error: "You can only edit your own messages." });
    const message = await db(req).channelMessage.update({
      where: { id: String(req.params.msgId) },
      data: { body: String(req.body?.body ?? "").trim(), editedAt: new Date() },
      include: { attachments: true },
    });
    return res.json({ success: true, message });
  } catch (error: any) {
    return res.status(500).json({ success: false, error: error.message });
  }
};

/** DELETE /api/channels/messages/:msgId - soft delete. */
export const deleteMessage = async (req: AuthRequest, res: Response) => {
  try {
    if (!(await myMessage(req, String(req.params.msgId)))) return res.status(403).json({ success: false, error: "You can only remove your own messages." });
    await db(req).channelMessage.update({ where: { id: String(req.params.msgId) }, data: { deletedAt: new Date(), body: "" } });
    return res.json({ success: true });
  } catch (error: any) {
    return res.status(500).json({ success: false, error: error.message });
  }
};

/** POST /api/channels/:id/read */
export const markRead = async (req: AuthRequest, res: Response) => {
  try {
    await db(req).channelMember.update({
      where: { channelId_employeeId: { channelId: String(req.params.id), employeeId: me(req) } },
      data: { lastReadAt: new Date() },
    });
    return res.json({ success: true });
  } catch (error: any) {
    return res.status(500).json({ success: false, error: error.message });
  }
};
