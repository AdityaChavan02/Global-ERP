import { clearPin } from "./pin.service";
import crypto from "crypto";
import * as bcrypt from "bcrypt";
import prisma from "../prisma/client";
import { tellContact } from "./securityContact";
import { revokeSessions } from "../auth/session";
import { hashPassword, passwordProblem } from "../auth/passwords";
import { DEFAULT_ORG_ID } from "../config/defaultOrg";
import { sendEmail } from "./mailService";
import { loginMailbox, reachable } from "../utils/mailbox";
import { AuditService } from "./audit.service";
import { usersHolding } from "../utils/areaAccess";
import { NotificationService } from "./notification.service";

/**
 * Everything to do with a login's credential lifecycle: HR handing a new
 * employee their first password, a self-service forgot-password flow, and a
 * System Admin forcing a reset. None of this ever stores or exposes a
 * password or reset code in the clear once it has been sent - password_hash
 * and AccountAccessEvent.codeHash are one-way, and stay that way. What HR
 * and the System Admin see is the event log (who, when, which address),
 * never the credential itself.
 */

export class AccountAccessError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AccountAccessError";
  }
}

const RESET_CODE_TTL_MS = 15 * 60 * 1000; // 15 minutes
const RESET_CODE_TRIES = 5; // after this many wrong guesses the code is dead
const CLIENT_URL = () => process.env.CLIENT_URL || "http://localhost:5173";

function generateTempPassword(): string {
  // 16 random bytes, base64url - long enough to be a real credential, short
  // enough to read out over the phone if it ever has to be.
  return crypto.randomBytes(12).toString("base64url");
}

function generateResetCode(): string {
  return String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
}

const esc = (v: string) => v.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function credentialEmailHtml(opts: { name: string; email: string; password?: string; code?: string }): string {
  const bodyRows = opts.password
    ? `<p style="margin:20px 0"><strong>Email:</strong> ${esc(opts.email)}<br><strong>Temporary password:</strong> <code style="background:#f3f4f6;padding:2px 8px;border-radius:4px;font-size:15px">${opts.password}</code></p>
       <p>You'll be asked to set your own password the first time you sign in.</p>`
    : `<p style="margin:20px 0;font-size:28px;letter-spacing:0.2em;font-weight:700">${opts.code}</p>
       <p>This code expires in 15 minutes. If you didn't request it, you can ignore this email.</p>`;
  return `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#111827">
      <h2 style="color:#010073">{{ORGANIZATION_NAME}}</h2>
      <p>Hello ${esc(opts.name || "there")},</p>
      ${bodyRows}
      <p style="margin:24px 0">
        <a href="${CLIENT_URL()}" style="background:#010073;color:#fff;padding:12px 22px;border-radius:8px;text-decoration:none">
          Open Global-ERP
        </a>
      </p>
    </div>`;
}

/** Issue a fresh temp password for `userId` and email it. Used both for a
 *  brand-new login (HR's "send login details") and a System-Admin-forced
 *  reset - the only difference is the event `type` and who gets credited. */
async function issueTempPassword(params: {
  userId: number;
  type: "LOGIN_DETAILS_SENT" | "ADMIN_FORCE_RESET";
  initiatedByEmpno?: string;
}) {
  const user = await prisma.user.findUnique({ where: { id: params.userId } });
  if (!user) throw new AccountAccessError("Login not found.");
  // Checked before anything changes: a new password that cannot be delivered would only lock the person out.
  const to = await deliverableAddress(user);
  if (!to) throw new AccountAccessError('There is no email address that can receive this. Add one on their employee record, or use "Password code".');

  const password = generateTempPassword();
  const password_hash = await hashPassword(password);

  await prisma.user.update({
    where: { id: user.id },
    data: { password_hash, mustChangePassword: true },
  });
  await revokeSessions(user.id);

  const event = await prisma.accountAccessEvent.create({
    data: {
      userId: user.id,
      type: params.type,
      sentToEmail: to,
      initiatedByEmpno: params.initiatedByEmpno,
    },
  });

  const emailed = await sendEmail({
    to,
    subject: "{{ORGANIZATION_NAME}} - Your Global-ERP login",
    html: credentialEmailHtml({ name: user.username, email: user.email, password }),
    department: "HR",
  }).catch(() => false);

  await AuditService.logAction({
    action: params.type === "LOGIN_DETAILS_SENT" ? "Sent login details" : "Forced a password reset",
    moduleName: "Auth.AccountAccess",
    recordId: event.id,
    targetEmpno: user.employee_id,
    newValue: { email: to, emailed },
  });

  return { emailed, eventId: event.id };
}

/** HR: an employee's first password, sent straight to their official inbox
 *  - HR sets it in motion but never sees the password itself. */
export async function sendLoginDetails(params: { empno: string; initiatedByEmpno?: string }) {
  const user = await prisma.user.findUnique({ where: { organizationId_employee_id: { organizationId: DEFAULT_ORG_ID, employee_id: params.empno } } });
  if (!user) throw new AccountAccessError("This employee has no login yet.");
  return issueTempPassword({ userId: user.id, type: "LOGIN_DETAILS_SENT", initiatedByEmpno: params.initiatedByEmpno });
}

/** System Admin: force a reset for any login without ever seeing the old
 *  (impossible - it's hashed) or the new password. */
export async function forceReset(params: { empno: string; initiatedByEmpno: string }) {
  const user = await prisma.user.findUnique({ where: { organizationId_employee_id: { organizationId: DEFAULT_ORG_ID, employee_id: params.empno } } });
  if (!user) throw new AccountAccessError("Login not found for this employee.");
  return issueTempPassword({ userId: user.id, type: "ADMIN_FORCE_RESET", initiatedByEmpno: params.initiatedByEmpno });
}

/** Self-service: request a 6-digit code by email. Always reports success
 *  (even for an unknown email) so the endpoint can't be used to discover
 *  which addresses have a Global-ERP login. */
export async function requestPasswordReset(email: string): Promise<void> {
  const user = await prisma.user.findUnique({ where: { organizationId_email: { organizationId: DEFAULT_ORG_ID, email: email.trim().toLowerCase() } } });
  if (!user) return; // silent no-op - see above

  // One code at a time, and not more than one a minute, so the inbox cannot be flooded.
  const recent = await prisma.accountAccessEvent.findFirst({
    where: { userId: user.id, type: "FORGOT_PASSWORD_REQUESTED", createdAt: { gt: new Date(Date.now() - 60_000) } },
  });
  if (recent) return;
  await prisma.accountAccessEvent.updateMany({
    where: { userId: user.id, type: "FORGOT_PASSWORD_REQUESTED", completedAt: null, codeExpiresAt: { gt: new Date() } },
    data: { codeExpiresAt: new Date() },
  });

  const address = await deliverableAddress(user);
  if (!address) {
    // No real mailbox for this login: tell the security contact, who gives the person a code from Access and Roles.
    await prisma.accountAccessEvent.create({ data: { userId: user.id, type: "FORGOT_PASSWORD_REQUESTED", sentToEmail: "(told HR)" } });
    await tellContact({
      title: `${user.username} cannot sign in`,
      body: `${user.username} (${user.employee_id}) forgot their password. Open Access and Roles, choose them, and press "Password code". Check it is really them before telling them the code.`,
      dedupeKey: `forgot:${user.id}:${Date.now()}`,
      entityType: "PasswordHelp",
      entityId: user.employee_id,
    });
    return;
  }

  const code = generateResetCode();
  const codeHash = await bcrypt.hash(code, 10);
  await prisma.accountAccessEvent.create({
    data: {
      userId: user.id,
      type: "FORGOT_PASSWORD_REQUESTED",
      sentToEmail: address,
      codeHash,
      codeExpiresAt: new Date(Date.now() + RESET_CODE_TTL_MS),
    },
  });

  await sendEmail({
    to: address,
    subject: "{{ORGANIZATION_NAME}} - Your password reset code",
    html: credentialEmailHtml({ name: user.username, email: user.email, code }),
    department: "HR",
  }).catch(() => false);
}

/**
 * Forgot PIN: a one-time code to the registered email, and everyone with HR access is told that it was asked for.
 * The answer to the person is the same whatever happens, so it never says which numbers have a login.
 */
export async function requestPinReset(user: { id: number; username: string; email: string; employee_id: string }): Promise<void> {
  const recent = await prisma.accountAccessEvent.findFirst({
    where: { userId: user.id, type: "FORGOT_PASSWORD_REQUESTED", createdAt: { gt: new Date(Date.now() - 60_000) } },
  });
  if (recent) return;
  await prisma.accountAccessEvent.updateMany({
    where: { userId: user.id, type: "FORGOT_PASSWORD_REQUESTED", completedAt: null, codeExpiresAt: { gt: new Date() } },
    data: { codeExpiresAt: new Date() },
  });
  const address = await deliverableAddress(user);
  let sent = false;
  if (address) {
    const code = generateResetCode();
    await prisma.accountAccessEvent.create({
      data: { userId: user.id, type: "FORGOT_PASSWORD_REQUESTED", sentToEmail: address, codeHash: await bcrypt.hash(code, 10), codeExpiresAt: new Date(Date.now() + RESET_CODE_TTL_MS) },
    });
    sent = await sendEmail({
      to: address,
      subject: "{{ORGANIZATION_NAME}} - Your PIN reset code",
      html: `<p>Your one-time code to set a new ClusterHR PIN is <b style="font-size:20px;letter-spacing:4px">${code}</b>.</p><p>It works once, for 15 minutes. If you did not ask for it, ignore this email and tell HR.</p>`,
      department: "HR",
    }).then((r) => r !== false).catch(() => false);
  } else {
    await prisma.accountAccessEvent.create({ data: { userId: user.id, type: "FORGOT_PASSWORD_REQUESTED", sentToEmail: "(told HR)" } });
  }
  const [a, b] = await Promise.all([usersHolding("employees", "edit"), usersHolding("access_roles", "edit")]);
  const name = (await prisma.employee.findUnique({ where: { EMPNO: user.employee_id }, select: { name: true } }))?.name?.trim() || user.username;
  const body = sent
    ? `${name} (${user.employee_id}) asked to reset their sign-in PIN. A one-time code was emailed to their registered address.`
    : `${name} (${user.employee_id}) forgot their PIN but no code could be emailed. Check their email in Employee Master, or reset the PIN in Access and Roles.`;
  const stamp = Date.now();
  for (const to of new Set([...a, ...b].map((u) => u.employee_id))) {
    await NotificationService.send({
      recipientEmployeeId: to, type: "pin_reset_requested", title: `PIN reset asked: ${name}`, body,
      relatedEntityType: "PasswordHelp", relatedEntityId: user.employee_id, dedupeKey: `pinforgot:${user.id}:${stamp}`,
    }).catch(() => undefined);
  }
}

/** The login's own address if it is a mailbox, otherwise the one on the employee record. */
export async function deliverableAddress(user: { email: string; employee_id: string }): Promise<string | null> {
  const own = loginMailbox(user.email);
  if (own) return own;
  const e = user.employee_id ? await prisma.employee.findUnique({ where: { EMPNO: user.employee_id }, select: { presentEmail: true, permanentEmail: true } }) : null;
  return [e?.presentEmail, e?.permanentEmail].find(reachable)?.trim() ?? null;
}

/** A reset code handed over in person, for a login that no email can reach. The helper never learns the password. */
export async function issueResetCode(empno: string, byEmpno: string): Promise<string> {
  const user = await prisma.user.findUnique({ where: { organizationId_employee_id: { organizationId: DEFAULT_ORG_ID, employee_id: empno } } });
  if (!user) throw new AccountAccessError("This employee has no login.");
  await prisma.accountAccessEvent.updateMany({
    where: { userId: user.id, type: "FORGOT_PASSWORD_REQUESTED", completedAt: null, codeExpiresAt: { gt: new Date() } },
    data: { codeExpiresAt: new Date() },
  });
  const code = generateResetCode();
  const event = await prisma.accountAccessEvent.create({
    data: { userId: user.id, type: "FORGOT_PASSWORD_REQUESTED", sentToEmail: "(code given in person)", initiatedByEmpno: byEmpno, codeHash: await bcrypt.hash(code, 10), codeExpiresAt: new Date(Date.now() + RESET_CODE_TTL_MS) },
  });
  await AuditService.logAction({ action: "Gave a password reset code", moduleName: "Auth.AccountAccess", recordId: event.id, targetEmpno: empno });
  return code;
}

/** Find the most recent still-open reset request for this email and check
 *  the code against it. Does not consume it - consumption happens in
 *  completePasswordReset so a "verify then reset" UI flow can check the
 *  code before asking for the new password. */
async function findOpenResetEvent(email: string, code: string) {
  const user = await prisma.user.findUnique({ where: { organizationId_email: { organizationId: DEFAULT_ORG_ID, email: email.trim().toLowerCase() } } });
  if (!user) return null;
  const event = await prisma.accountAccessEvent.findFirst({
    where: { userId: user.id, type: "FORGOT_PASSWORD_REQUESTED", completedAt: null, codeExpiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
  });
  if (!event?.codeHash) return null;
  // The try is counted before the comparison, so parallel guesses cannot slip past the limit.
  const counted = await prisma.accountAccessEvent.updateMany({ where: { id: event.id, attempts: { lt: RESET_CODE_TRIES } }, data: { attempts: { increment: 1 } } });
  if (!counted.count) return null;
  const ok = await bcrypt.compare(code, event.codeHash);
  if (ok) await prisma.accountAccessEvent.update({ where: { id: event.id }, data: { attempts: { decrement: 1 } } });
  return ok ? { user, event } : null;
}

export async function verifyResetCode(email: string, code: string): Promise<boolean> {
  return !!(await findOpenResetEvent(email, code));
}

/** Uses up a one-time code without changing the password (for setting a PIN). Ends other sessions. */
export async function consumeResetCode(email: string, code: string) {
  const match = await findOpenResetEvent(email, code);
  if (!match) return null;
  const used = await prisma.accountAccessEvent.updateMany({ where: { id: match.event.id, completedAt: null }, data: { completedAt: new Date() } });
  if (!used.count) return null;
  await revokeSessions(match.user.id);
  return match.user;
}

export async function completePasswordReset(params: { email: string; code: string; newPassword: string }): Promise<void> {
  const wanted = (params.newPassword ?? "").trim();
  const match = await findOpenResetEvent(params.email, params.code);
  if (!match) throw new AccountAccessError("That code is invalid or has expired.");
  const problem = passwordProblem(wanted, match.user);
  if (problem) throw new AccountAccessError(problem);

  const password_hash = await hashPassword(wanted);
  await prisma.$transaction([
    prisma.user.update({ where: { id: match.user.id }, data: { password_hash, mustChangePassword: false } }),
    prisma.accountAccessEvent.update({ where: { id: match.event.id }, data: { completedAt: new Date() } }),
  ]);
  await revokeSessions(match.user.id);
  await clearPin(match.user.id); // a forgotten or stolen password also ends the PIN; set it again

  await AuditService.logAction({
    action: "Completed a self-service password reset",
    moduleName: "Auth.AccountAccess",
    recordId: match.event.id,
    targetEmpno: match.user.employee_id,
    newValue: { email: match.user.email },
  });
}

/** The credential-event log HR and the System Admin see - who, when, which
 *  address, whether it's been completed. Never a password or a code. */
export async function listAccessEvents() {
  const rows = await prisma.accountAccessEvent.findMany({
    orderBy: { createdAt: "desc" },
    take: 500,
    include: { user: { select: { employee_id: true, username: true, email: true } } },
  });
  return rows.map((r) => ({
    id: r.id,
    type: r.type,
    empno: r.user.employee_id,
    name: r.user.username,
    sentToEmail: r.sentToEmail,
    initiatedByEmpno: r.initiatedByEmpno,
    createdAt: r.createdAt,
    completedAt: r.completedAt,
    expired: r.codeExpiresAt ? r.codeExpiresAt < new Date() && !r.completedAt : false,
  }));
}
