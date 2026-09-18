import crypto from "crypto";
import * as bcrypt from "bcrypt";
import prisma from "../prisma/client";
import { registerDailyJob } from "../services/scheduler";
import { sendEmail } from "../services/mailService";

// On a new hire's joining date, mail their login ({{ORGANIZATION_NAME}} company email) plus a
// fresh random password to their personal address, and reset the User's
// password to that value. The pending item is stashed on the onboarding
// submission's formData.credentialDelivery by approveOnboarding, so this job
// needs no dedicated table. Runs daily at 06:00 server time.

interface Pending {
  companyEmail: string;
  personalEmail: string | null;
  employeeId: string;
  joiningDate: string | null;
  status: string;
}

function credentialEmailHtml(name: string, companyEmail: string, password: string) {
  return `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#111827">
      <h2 style="color:#010073">Welcome to {{ORGANIZATION_NAME}}</h2>
      <p>Hello ${name || "there"},</p>
      <p>Your Global-ERP account is ready. Sign in with:</p>
      <table style="border-collapse:collapse;margin:16px 0">
        <tr><td style="padding:4px 12px 4px 0;color:#6b7280">Login</td><td style="font-weight:600">${companyEmail}</td></tr>
        <tr><td style="padding:4px 12px 4px 0;color:#6b7280">Temporary password</td><td style="font-family:monospace;font-weight:700">${password}</td></tr>
      </table>
      <p style="font-size:13px;color:#6b7280">Please change this password after your first sign-in.</p>
    </div>`;
}

export async function runCredentialDeliveryOnce(): Promise<{ delivered: number; skipped: number }> {
  const today = new Date().toISOString().slice(0, 10);
  let delivered = 0, skipped = 0;

  // Cannot filter deep JSON portably across providers; scan the small set of
  // recently-approved submissions and check in JS.
  const candidates = await prisma.onboardingSubmission.findMany({
    where: { status: "Approved" },
    orderBy: { updatedAt: "desc" },
    take: 200,
  });

  for (const sub of candidates) {
    const form = (sub.formData ?? {}) as Record<string, unknown>;
    const cd = form.credentialDelivery as Pending | undefined;
    if (!cd || cd.status !== "pending") continue;
    if (!cd.personalEmail || !cd.joiningDate) { skipped++; continue; }
    if (cd.joiningDate > today) continue; // not yet

    const user = await prisma.user.findFirst({ where: { email: cd.companyEmail } });
    if (!user) { skipped++; continue; }

    const password = crypto.randomBytes(9).toString("base64url");
    await prisma.user.update({
      where: { id: user.id },
      data: { password_hash: await bcrypt.hash(password, 10), mustChangePassword: true },
    });

    const ok = await sendEmail({
      to: cd.personalEmail,
      subject: "Your {{ORGANIZATION_NAME}} Global-ERP login",
      html: credentialEmailHtml(user.username, cd.companyEmail, password),
      department: "HR",
    });

    await prisma.accountAccessEvent.create({
      data: { userId: user.id, type: "LOGIN_DETAILS_SENT", sentToEmail: cd.personalEmail },
    }).catch((e) => console.error("[CredentialDelivery] access-event log failed:", e));

    await prisma.onboardingSubmission.update({
      where: { id: sub.id },
      data: {
        formData: {
          ...form,
          credentialDelivery: { ...cd, status: ok ? "delivered" : "failed", deliveredAt: new Date().toISOString() },
        },
      },
    });
    if (ok) delivered++; else skipped++;
  }

  if (delivered || skipped) console.log(`[CredentialDelivery] ${delivered} delivered, ${skipped} skipped`);
  return { delivered, skipped };
}

export function registerCredentialDeliveryJob() {
  registerDailyJob({ name: "joining-day credential delivery", run: async () => { await runCredentialDeliveryOnce(); } });
}
