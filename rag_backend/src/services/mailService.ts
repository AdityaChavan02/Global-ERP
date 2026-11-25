import axios from "axios";
import dotenv from "dotenv";
import { SUKHAKARTA_MANAGED_LOGO } from "../config/companyLogos";

dotenv.config();

/**
 * Outgoing email goes through Resend (https://resend.com). The only secret is RESEND_API_KEY.
 * Senders (all on the company domain, which must be verified in Resend):
 *   payslips             -> MAIL_FROM_PAYSLIP      (default finance@enggclusterpune.com)
 *   recruitment, onboarding and everything else -> MAIL_FROM_RECRUITMENT / MAIL_FROM (default training@enggclusterpune.com)
 * A sender outside MAIL_ALLOWED_DOMAIN is never used.
 */

export type MailPurpose = "payslip" | "recruitment" | "general";

const DEFAULT_PAYSLIP_SENDER = "finance@enggclusterpune.com";
const DEFAULT_GENERAL_SENDER = "training@enggclusterpune.com";
const ALLOWED_DOMAIN = () => (process.env.MAIL_ALLOWED_DOMAIN || "enggclusterpune.com").toLowerCase();

const EMAIL_RE = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/;
const cleanAddress = (s: string) => String(s ?? "").replace(/[\r\n]/g, "").trim();
export const isValidEmail = (s: string | null | undefined): boolean => !!s && EMAIL_RE.test(cleanAddress(s)) && cleanAddress(s).length <= 254;

// ─── EMAIL OPTIONS INTERFACE ─────────────────────────────────────────────────

interface EmailOptions {
    to: string;
    subject: string;
    html: string;
    text?: string;
    cc?: string;
    bcc?: string;
    /** Kept for older callers: a department name. Finance and Accounts send as the payslip sender, everything else as the general sender. */
    department?: string;
    purpose?: MailPurpose;
    from?: string;
    replyTo?: string;
    /** Send the html exactly as given (no company letterhead). */
    plain?: boolean;
    attachments?: Array<{
        filename: string;
        content: Buffer | string;
        encoding?: string;
    }>;
}

export interface MailResult {
    ok: boolean;
    id?: string;
    error?: string;
    from?: string;
    to?: string;
}

// ─── SENDER RESOLVER ─────────────────────────────────────────────────────────

/** The sender address for a purpose. Always an address on the company domain. */
export const getSenderFor = (purpose: MailPurpose = "general", department?: string): string => {
    const dept = (department ?? "").trim().toUpperCase();
    const wanted =
        purpose === "payslip" || ["FINANCE", "ACCOUNTS", "FINANCE & COMPLIANCE"].includes(dept)
            ? process.env.MAIL_FROM_PAYSLIP || DEFAULT_PAYSLIP_SENDER
            : purpose === "recruitment"
                ? process.env.MAIL_FROM_RECRUITMENT || process.env.MAIL_FROM || DEFAULT_GENERAL_SENDER
                : process.env.MAIL_FROM || process.env.MAIL_FROM_RECRUITMENT || DEFAULT_GENERAL_SENDER;
    const addr = cleanAddress(wanted).toLowerCase();
    return addr.endsWith(`@${ALLOWED_DOMAIN()}`) ? addr : (purpose === "payslip" ? DEFAULT_PAYSLIP_SENDER : DEFAULT_GENERAL_SENDER);
};

/** Older name, kept so existing callers keep working. */
export const getSenderEmailForDepartment = (department?: string): string => getSenderFor("general", department);

/** Whether outgoing email can work: the Resend key is present. */
export function getMailStatus() {
    const key = process.env.RESEND_API_KEY || "";
    const configured = key.startsWith("re_") && key.length > 12;
    return {
        configured,
        provider: "Resend",
        payslipSender: getSenderFor("payslip"),
        recruitmentSender: getSenderFor("recruitment"),
        hrSender: getSenderFor("recruitment"),
        message: configured
            ? "Email is set up (Resend)."
            : "Email is not set up: RESEND_API_KEY is missing from the server settings, so no email can be sent until it is added.",
    };
}

// ─── SUKHAKARTA BRANDING ──────────────────────────────────────────────────────

const BRAND_NAME = "Sukhakarta Gen. Engg Cluster Pvt. Ltd.";
const BRAND_ADDRESS = "J535, Near Gavali Matha, MIDC, Bhosari, Pune, Maharashtra 411026";

/** Puts old placeholders and the old product name right, so no mail ever carries a template token. */
const fixBrandText = (s: string) =>
    s.replace(/\{\{ORGANIZATION_NAME\}\}/g, BRAND_NAME).replace(/Global-ERP Team/g, `${BRAND_NAME} Team`).replace(/Global-ERP/g, BRAND_NAME);

/** Wraps a message body in the company letterhead: logo on top, clean card, company footer. */
export function brandedHtml(inner: string, preheader = ""): string {
    return `<!doctype html><html><body style="margin:0;padding:0;background:#eef1f6;">
<span style="display:none;max-height:0;overflow:hidden;opacity:0;">${preheader}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef1f6;padding:28px 12px;">
<tr><td align="center">
<table role="presentation" width="620" cellpadding="0" cellspacing="0" style="max-width:620px;width:100%;background:#ffffff;border-radius:14px;overflow:hidden;box-shadow:0 2px 12px rgba(16,40,90,0.08);font-family:Segoe UI,Helvetica,Arial,sans-serif;color:#1f2937;">
<tr><td style="background:#1a448c;padding:22px 28px;">
<table role="presentation" width="100%"><tr>
<td><img src="cid:sukhakarta-logo" alt="Sukhakarta" height="40" style="display:block;height:40px;background:#ffffff;border-radius:6px;padding:4px 8px;"></td>
<td align="right" style="color:#dbe6fb;font-size:12px;letter-spacing:0.4px;">${BRAND_NAME}</td>
</tr></table></td></tr>
<tr><td style="padding:30px 32px 26px 32px;font-size:15px;line-height:1.6;">${inner}</td></tr>
<tr><td style="background:#f6f8fc;padding:18px 32px;border-top:1px solid #e3e8f2;font-size:12px;line-height:1.5;color:#6b7280;">
<strong style="color:#374151;">${BRAND_NAME}</strong><br>${BRAND_ADDRESS}<br>This is an automated message. Replies reach our HR and Finance team.
</td></tr></table></td></tr></table></body></html>`;
}

function logoAttachment() {
    const m = /^data:image\/png;base64,(.+)$/.exec(SUKHAKARTA_MANAGED_LOGO);
    return m ? { filename: "sukhakarta-logo.png", content: m[1], content_id: "sukhakarta-logo" } : null;
}

// ─── CORE SEND FUNCTION ───────────────────────────────────────────────────────

const MAX_TOTAL_ATTACHMENT_BYTES = 30 * 1024 * 1024;

/** Sends one email through Resend and says exactly what happened. */
export const sendEmailDetailed = async (options: EmailOptions): Promise<MailResult> => {
    try {
        const { PolicyConfigService } = await import("./policyConfig.service");
        if ((await PolicyConfigService.get<boolean>("mail.enabled")) === false) {
            console.log(`[MailService] Email switched off in Policy Configuration; not sent: "${options.subject}"`);
            return { ok: false, error: "Email sending is switched off in Policy Configuration." };
        }
        const kindKey = options.purpose === "payslip" ? "mail.payslips.enabled" : options.purpose === "recruitment" ? "mail.recruitment.enabled" : null;
        if (kindKey && (await PolicyConfigService.get<boolean>(kindKey)) === false) {
            return { ok: false, error: options.purpose === "payslip" ? "Payslip emails are switched off in Policy Configuration." : "Recruitment emails are switched off in Policy Configuration." };
        }
        if (!getMailStatus().configured) {
            console.error(`[MailService] Not sent ("${options.subject}"): RESEND_API_KEY is not set.`);
            return { ok: false, error: "Email is not set up: RESEND_API_KEY is missing from the server settings." };
        }

        const fromAddress = options.from && cleanAddress(options.from).toLowerCase().endsWith(`@${ALLOWED_DOMAIN()}`)
            ? cleanAddress(options.from).toLowerCase()
            : getSenderFor(options.purpose ?? "general", options.department);
        const replyTo = cleanAddress(options.replyTo || fromAddress.replace("@notify.", "@")); // replies go to the real company mailbox

        const list = (s?: string) => (s ? s.split(",").map(cleanAddress).filter(Boolean) : []);
        const to = list(options.to);
        const bad = to.filter((a) => !isValidEmail(a));
        if (to.length === 0 || bad.length > 0) {
            return { ok: false, error: bad.length ? `Not a valid email address: ${bad[0]}` : "No recipient address." };
        }

        const attachments = (options.attachments ?? []).map((att) => ({
            filename: String(att.filename).replace(/[\r\n"\\/]/g, "_").slice(0, 150),
            content: typeof att.content === "string" ? att.content : att.content.toString("base64"),
        }));
        const bytes = attachments.reduce((a, x) => a + x.content.length * 0.75, 0);
        if (bytes > MAX_TOTAL_ATTACHMENT_BYTES) {
            return { ok: false, error: "The attachments are too large for one email (30 MB limit). Send them in smaller groups." };
        }

        const name = process.env.MAIL_FROM_NAME || "Engg Cluster Pune";
        const body: Record<string, unknown> = {
            from: `${name} <${fromAddress}>`,
            to,
            subject: String(options.subject ?? "").replace(/[\r\n]+/g, " ").slice(0, 300),
            html: options.plain ? options.html : brandedHtml(fixBrandText(options.html), fixBrandText(String(options.subject ?? ""))),
            reply_to: replyTo,
        };
        if (options.text) body.text = options.text;
        if (options.cc) body.cc = list(options.cc);
        if (options.bcc) body.bcc = list(options.bcc);
        const logo = options.plain ? null : logoAttachment();
        const allAtt: Record<string, string>[] = [...attachments, ...(logo ? [logo] : [])];
        if (allAtt.length > 0) body.attachments = allAtt;

        const res = await axios.post("https://api.resend.com/emails", body, {
            headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
            timeout: 30_000,
        });
        console.log(`[MailService] Email sent | From: ${fromAddress} | To: ${to.join(",")} | Subject: "${options.subject}"`);
        return { ok: true, id: res.data?.id, from: fromAddress, to: to.join(", ") };
    } catch (error: any) {
        const detail = error?.response?.data?.message || error?.response?.data?.error || error?.message || "Unknown error";
        console.error("[MailService] Failed to send email:", detail);
        return { ok: false, error: String(detail).slice(0, 300) };
    }
};

export const sendEmail = async (options: EmailOptions): Promise<boolean> => (await sendEmailDetailed(options)).ok;

// ─── EMAIL TEMPLATES ──────────────────────────────────────────────────────────

export const emailTemplates = {
    welcomeEmail: (name: string, email: string) => ({
        subject: "Welcome to Global-ERP - Account Created",
        html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2>Welcome, ${name}!</h2>
        <p>Your account has been successfully created on Global-ERP.</p>
        <p><strong>Email:</strong> ${email}</p>
        <p>You can now log in to access all features.</p>
        <br>
        <p>Best regards,<br>Global-ERP Team</p>
      </div>
    `,
        text: `Welcome ${name}! Your account has been created. Email: ${email}`,
    }),

    passwordResetEmail: (resetLink: string, name: string) => ({
        subject: "Password Reset Request - Global-ERP",
        html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2>Password Reset Request</h2>
        <p>Hi ${name},</p>
        <p>We received a request to reset your password. Click the link below to reset it:</p>
        <p><a href="${resetLink}" style="background-color: #007bff; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px;">Reset Password</a></p>
        <p>This link will expire in 1 hour.</p>
        <p>If you didn't request this, please ignore this email.</p>
        <br>
        <p>Best regards,<br>Global-ERP Team</p>
      </div>
    `,
        text: `Password reset link: ${resetLink}`,
    }),

    offerLetterEmail: (candidateName: string, positionTitle: string) => ({
        subject: "Offer Letter - Global-ERP Recruitment",
        html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2>Offer Letter</h2>
        <p>Dear ${candidateName},</p>
        <p>Congratulations! We are pleased to offer you the position of <strong>${positionTitle}</strong>.</p>
        <p>Please find the detailed offer letter attached to this email.</p>
        <p>Please confirm your acceptance within 5 business days.</p>
        <br>
        <p>Best regards,<br>HR Team - Global-ERP</p>
      </div>
    `,
        text: `Congratulations! You have been offered the position of ${positionTitle}`,
    }),

    employeeOnboardingEmail: (employeeName: string, designation: string) => ({
        subject: "Welcome to Global-ERP - Employee Onboarding",
        html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2>Welcome Aboard, ${employeeName}!</h2>
        <p>We are excited to have you join our team as <strong>${designation}</strong>.</p>
        <p>Your onboarding process has begun. Please complete the following forms:</p>
        <ul>
          <li>Employee Information Form</li>
          <li>EPF Declaration Form</li>
          <li>ESI Form</li>
          <li>Nomination and Declaration Form</li>
        </ul>
        <p>You can access these forms through your employee portal.</p>
        <br>
        <p>Best regards,<br>HR Team - Global-ERP</p>
      </div>
    `,
        text: `Welcome aboard ${employeeName}! Complete your onboarding forms.`,
    }),

    notificationEmail: (title: string, message: string) => ({
        subject: title,
        html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2>${title}</h2>
        <p>${message}</p>
        <br>
        <p>Best regards,<br>Global-ERP Team</p>
      </div>
    `,
        text: message,
    }),

    candidateLinkEmail: (
        candidateName: string,
        department: string,
        links: { portal: string; onboarding: string; esi: string; epf: string; nomination: string }
    ) => ({
        subject: `Global-ERP Onboarding - ${department} Department`,
        html: `
      <div style="font-family: Arial, sans-serif; max-width: 700px; margin: 0 auto; color: #333;">
        <h2 style="color: #0066cc;">Welcome to Global-ERP Onboarding, ${candidateName}!</h2>
        
        <p>Dear ${candidateName},</p>
        
        <p>We are excited to have you join the <strong>${department}</strong> department at Global-ERP. 
        To complete your onboarding process, please access the following forms:</p>
        
        <div style="background-color: #f5f5f5; padding: 20px; border-radius: 8px; margin: 20px 0;">
          <h3 style="color: #0066cc; margin-top: 0;">📋 Required Forms</h3>
          
          <div style="margin: 15px 0; padding: 10px; background-color: white; border-left: 4px solid #0066cc; border-radius: 4px;">
            <strong>1. Candidate Portal</strong><br>
            <p style="margin: 5px 0; font-size: 14px;">General information and documents</p>
            <a href="${links.portal}" style="background-color: #0066cc; color: white; padding: 10px 20px; text-decoration: none; border-radius: 4px; display: inline-block;">Access Portal</a>
          </div>

          <div style="margin: 15px 0; padding: 10px; background-color: white; border-left: 4px solid #00aa00; border-radius: 4px;">
            <strong>2. Employee Onboarding Form</strong><br>
            <p style="margin: 5px 0; font-size: 14px;">Employee information and personal details</p>
            <a href="${links.onboarding}" style="background-color: #00aa00; color: white; padding: 10px 20px; text-decoration: none; border-radius: 4px; display: inline-block;">Fill Form</a>
          </div>

          <div style="margin: 15px 0; padding: 10px; background-color: white; border-left: 4px solid #ff6600; border-radius: 4px;">
            <strong>3. ESI Form (Employee State Insurance)</strong><br>
            <p style="margin: 5px 0; font-size: 14px;">Social security and insurance details</p>
            <a href="${links.esi}" style="background-color: #ff6600; color: white; padding: 10px 20px; text-decoration: none; border-radius: 4px; display: inline-block;">Fill Form</a>
          </div>

          <div style="margin: 15px 0; padding: 10px; background-color: white; border-left: 4px solid #9933cc; border-radius: 4px;">
            <strong>4. EPF Form (Employee Provident Fund)</strong><br>
            <p style="margin: 5px 0; font-size: 14px;">Pension and retirement fund declaration</p>
            <a href="${links.epf}" style="background-color: #9933cc; color: white; padding: 10px 20px; text-decoration: none; border-radius: 4px; display: inline-block;">Fill Form</a>
          </div>

          <div style="margin: 15px 0; padding: 10px; background-color: white; border-left: 4px solid #cc3333; border-radius: 4px;">
            <strong>5. Nomination and Declaration Form</strong><br>
            <p style="margin: 5px 0; font-size: 14px;">Nomination for insurance and declaration</p>
            <a href="${links.nomination}" style="background-color: #cc3333; color: white; padding: 10px 20px; text-decoration: none; border-radius: 4px; display: inline-block;">Fill Form</a>
          </div>
        </div>

        <div style="background-color: #fffacd; padding: 15px; border-radius: 4px; border-left: 4px solid #ff6600; margin: 20px 0;">
          <p style="margin: 0;"><strong>⚠️ Important:</strong> Please complete all forms as soon as possible. 
          These forms are essential for your employment records and benefits enrollment.</p>
        </div>

        <p style="color: #666; font-size: 14px;">If you have any questions or face any issues accessing the forms, 
        please contact the HR department.</p>
        
        <br>
        <p>Best regards,<br><strong>Global-ERP HR Team</strong></p>
        
        <hr style="border: none; border-top: 1px solid #ddd; margin: 20px 0;">
        <p style="font-size: 12px; color: #999; text-align: center;">
          This is an automated message. Please do not reply to this email.
        </p>
      </div>
    `,
        text: `Welcome ${candidateName}! Please access your onboarding forms: Portal: ${links.portal}, Onboarding: ${links.onboarding}, ESI: ${links.esi}, EPF: ${links.epf}, Nomination: ${links.nomination}`,
    }),

    vendorRegistrationLinkEmail: (
        companyName: string,
        submissionDeadline: string,
        link: string
    ) => ({
        subject: `Vendor Registration Invitation - ${companyName}`,
        html: `
      <div style="font-family: Arial, sans-serif; max-width: 640px; margin: 0 auto; color: #222;">
        <h2 style="color: #010073;">Vendor Registration Form</h2>
        <p>Dear ${companyName},</p>
        <p>Please complete your vendor registration using the secure link below.</p>
        <div style="background-color: #f5f7ff; border: 1px solid #d9e0ff; padding: 16px; border-radius: 8px; margin: 16px 0;">
          <p style="margin: 0 0 10px; font-size: 13px; color: #555;">
            <strong>Submission Deadline:</strong> ${submissionDeadline || "N/A"}
          </p>
          <a href="${link}" style="background-color: #010073; color: #fff; padding: 10px 18px; text-decoration: none; border-radius: 6px; display: inline-block;">
            Open Vendor Registration Form
          </a>
        </div>
        <p style="font-size: 13px; color: #555;">If you have questions, please contact the procurement team.</p>
        <br>
        <p>Best regards,<br><strong>Global-ERP Procurement Team</strong></p>
        <hr style="border: none; border-top: 1px solid #eee; margin: 18px 0;">
        <p style="font-size: 11px; color: #999; text-align: center;">          This is an automated message. Please do not reply to this email.
        </p>
      </div>
    `,
        text: `Please complete vendor registration for ${companyName}. Deadline: ${submissionDeadline || "N/A"}. Link: ${link}`,
    }),

    exportVendorRegistrationEmail: (
        vendorName: string,
        link: string
    ) => ({
        subject: "Export Vendor Registration Form - Global-ERP",
        html: `
      <div style="font-family: Arial, sans-serif; max-width: 700px; margin: 0 auto; color: #333;">
        <h2 style="color: #010073;">Export Vendor Registration from Global-ERP</h2>
        
        <p>Dear ${vendorName},</p>
        
        <p>We are reaching out to request your vendor registration details for export. 
        Please click the link below to access and submit your information:</p>
        
        <div style="margin: 20px 0; padding: 10px; background-color: #f8fafc; border-left: 4px solid #010073; border-radius: 4px;">
          <p style="margin-bottom: 15px;"><strong>Export Vendor Registration Form</strong></p>
          <a href="${link}" style="background-color: #010073; color: white; padding: 10px 20px; text-decoration: none; border-radius: 4px; display: inline-block;">Open Form</a>
        </div>
        
        <p style="color: #666; font-size: 14px;">If you have any questions or face any issues accessing the form, please contact us.</p>
        
        <br>
        <p>Best regards,<br><strong>Global-ERP Team</strong></p>
        
        <hr style="border: none; border-top: 1px solid #ddd; margin: 20px 0;">
        <p style="font-size: 12px; color: #999; text-align: center;">
          This is an automated message. Please do not reply to this email.
        </p>
      </div>
    `,
        text: `Dear ${vendorName}, please submit your export vendor registration form using this link: ${link}`,
    }),

    vendorRegistrationRevisionEmail: (
        companyName: string,
        submissionDeadline: string,
        link: string,
        reason: string
    ) => ({
        subject: "Vendor Registration Revision Requested",
        html: `
      <div style="font-family: Arial, sans-serif; max-width: 640px; margin: 0 auto; color: #222;">
        <h2 style="color: #010073;">Vendor Registration Revision Requested</h2>
        <p>Dear ${companyName},</p>
        <p>Your vendor registration has been reviewed by the procurement team.</p>
        <div style="background-color: #f5f7ff; border: 1px solid #d9e0ff; padding: 16px; border-radius: 8px; margin: 16px 0;">
          <p style="margin: 0 0 10px; font-size: 13px; color: #555;">
            <strong>Procurement Remarks:</strong>
          </p>
          <p style="margin: 0; font-size: 13px; color: #333; white-space: pre-line;">${reason || "Please review the submitted information and update the required fields."}</p>
        </div>
        <p>Please use the link below to continue editing your previously submitted form:</p>
        <div style="margin: 16px 0;">
          <a href="${link}" style="background-color: #010073; color: #fff; padding: 10px 18px; text-decoration: none; border-radius: 6px; display: inline-block;">
            Resume Registration
          </a>
        </div>
        <p style="font-size: 13px; color: #555;"><strong>Deadline:</strong> ${submissionDeadline || "N/A"}</p>
        <br>
        <p>Best regards,<br><strong>Global-ERP Procurement Team</strong></p>
        <hr style="border: none; border-top: 1px solid #eee; margin: 18px 0;">
        <p style="font-size: 11px; color: #999; text-align: center;">          This is an automated message. Please do not reply to this email.
        </p>
      </div>
    `,
        text: `Your vendor registration has been reviewed. Remarks: ${reason || "Please update the required fields."}. Resume link: ${link}. Deadline: ${submissionDeadline || "N/A"}`,
    }),

};

// ─── EMAIL HELPER FUNCTIONS ───────────────────────────────────────────────────

// Helper function to send welcome email
export const sendWelcomeEmail = async (name: string, email: string, department?: string) => {
    const template = emailTemplates.welcomeEmail(name, email);
    return sendEmail({
        to: email,
        department: department || "HR",
        ...template,
    });
};

// Helper function to send password reset email
export const sendPasswordResetEmail = async (
    email: string,
    resetLink: string,
    name: string,
    department?: string
) => {
    const template = emailTemplates.passwordResetEmail(resetLink, name);
    return sendEmail({
        to: email,
        department: department || "Admin",
        ...template,
    });
};

// Helper function to send offer letter email
export const sendOfferLetterEmail = async (
    email: string,
    candidateName: string,
    positionTitle: string,
    pdfBase64?: string,
    department?: string
) => {
    const template = emailTemplates.offerLetterEmail(candidateName, positionTitle);

    const attachments = pdfBase64
        ? [
              {
                  filename: "Offer_Letter.pdf",
                  content: pdfBase64.split(",")[1] || pdfBase64,
                  encoding: "base64",
              },
          ]
        : undefined;

    return sendEmail({
        to: email,
        department: department || "HR",
        ...template,
        attachments,
    });
};

// Helper function to send employee onboarding email
export const sendEmployeeOnboardingEmail = async (
    email: string,
    employeeName: string,
    designation: string,
    department?: string
) => {
    const template = emailTemplates.employeeOnboardingEmail(employeeName, designation);
    return sendEmail({
        to: email,
        department: department || "HR",
        ...template,
    });
};

// Helper function to send candidate links (Admin Department)
export const sendCandidateLinks = async (
    email: string,
    candidateName: string,
    department: string,
    links: { portal: string; onboarding: string; esi: string; epf: string; nomination: string },
    senderDepartment?: string
) => {
    const template = emailTemplates.candidateLinkEmail(candidateName, department, links);
    return sendEmail({
        to: email,
        department: senderDepartment || "Admin",
        ...template,
    });
};

// Helper function to send export vendor registration email
export const sendExportVendorRegistrationEmail = async (
    email: string,
    vendorName: string,
    link: string,
    department?: string
) => {
    const template = emailTemplates.exportVendorRegistrationEmail(vendorName, link);
    return sendEmail({
        to: email,
        department: department || "Export",
        ...template,
    });
};

// Helper function to send export vendor approval email
export const sendExportVendorApprovalEmail = async (
    email: string,
    vendorName: string,
    vendorId: string,
    department?: string
) => {
    const subject = "Export Vendor Registration Approved - Global-ERP";
    const html = `
    <div style="font-family: Arial, sans-serif; max-width: 700px; margin: 0 auto; color: #333;">
      <h2 style="color: #010073;">Vendor Registration Approved</h2>
      <p>Dear ${vendorName},</p>
      <p>Congratulations! Your vendor registration has been approved.</p>
      <p><strong>Your Vendor ID:</strong> ${vendorId}</p>
      <p>Please use this ID in all future communications.</p>
      <br>
      <p>Best regards,<br><strong>Global-ERP Team</strong></p>
    </div>
  `;
    const text = `Your vendor registration has been approved. Vendor ID: ${vendorId}`;
    return sendEmail({ to: email, subject, html, text, department: department || "Export" });
};

// Helper function to send export vendor rejection email
export const sendExportVendorRejectionEmail = async (
    email: string,
    vendorName: string,
    remarks: string,
    department?: string
) => {
    const subject = "Export Vendor Registration - Additional Information Needed";
    const html = `
    <div style="font-family: Arial, sans-serif; max-width: 700px; margin: 0 auto; color: #333;">
      <h2 style="color: #010073;">Registration Requires More Information</h2>
      <p>Dear ${vendorName},</p>
      <p>Your registration could not be approved at this time.</p>
      <p><strong>Reason:</strong> ${remarks}</p>
      <p>Please resubmit your registration with the requested changes. Your previous data is saved and will be pre-filled.</p>
      <br>
      <p>Best regards,<br><strong>Global-ERP Team</strong></p>
    </div>
  `;
    const text = `Registration needs more information. Reason: ${remarks}`;
    return sendEmail({ to: email, subject, html, text, department: department || "Export" });
};

export const sendExportVendorRevisionEmail = async (
    email: string,
    vendorName: string,
    remarks: string,
    highlightedSections: string[],
    department?: string
) => {
    const subject = "Export Vendor Registration - Revision Requested";
    const sectionList = highlightedSections.length > 0 
        ? `<ul>${highlightedSections.map(s => `<li>Section ${s}</li>`).join('')}</ul>` 
        : "<p>Please review the entire form.</p>";
    
    const html = `
    <div style="font-family: Arial, sans-serif; max-width: 700px; margin: 0 auto; color: #333;">
      <h2 style="color: #010073;">Revision Requested for Vendor Registration</h2>
      <p>Dear ${vendorName},</p>
      <p>Your registration requires some revisions before it can be approved.</p>
      <p><strong>Remarks from Admin:</strong> ${remarks}</p>
      <p><strong>Sections to Review:</strong></p>
      ${sectionList}
      <p>Please click the link below to resubmit your registration. The sections needing revision will be highlighted.</p>
      <p><a href="http://localhost:3000/export-vendor-registration?email=${encodeURIComponent(email)}">Click here to edit your form</a></p>
      <br>
      <p>Best regards,<br><strong>Global-ERP Team</strong></p>
    </div>
  `;
    const text = `Revision Requested. Reason: ${remarks}. Sections: ${highlightedSections.join(", ")}`;
    return sendEmail({ to: email, subject, html, text, department: department || "Export" });
};

export const sendVendorRegistrationLinkEmail = async (
    email: string,
    companyName: string,
    submissionDeadline: string,
    link: string,
    adminReason?: string,
    department?: string
) => {
    const template = emailTemplates.vendorRegistrationLinkEmail(
        companyName,
        submissionDeadline,
        link
    );
    const htmlBody = adminReason
        ? `<p style="font-weight: bold; color: #333;">${adminReason}</p>` + template.html
        : template.html;
    return sendEmail({
        to: email,
        subject: template.subject,
        html: htmlBody,
        text: template.text,
        department: department || "Procurement",
    });
};

export const sendVendorRegistrationRevisionEmail = async (
    email: string,
    companyName: string,
    submissionDeadline: string,
    link: string,
    reason: string,
    department?: string
) => {
    const template = emailTemplates.vendorRegistrationRevisionEmail(
        companyName,
        submissionDeadline,
        link,
        reason
    );
    return sendEmail({
        to: email,
        subject: template.subject,
        html: template.html,
        text: template.text,
        department: department || "Procurement",
    });
};

// ─── INQUIRY FORM EMAILS ──────────────────────────────────────────────────────

type InquiryMailFormType =
    | "OCEAN_FREIGHT"
    | "AIR_FREIGHT"
    | "RAIL_FREIGHT"
    | "ROAD_FREIGHT"
    | "CUSTOMS_CLEARANCE"
    | "TRANSPORT"
    | "PACKING_LABELLING_WH_RFQ";

const inquiryFormMailMeta: Record<
    string,
    { title: string; footer: string; description: string; editableSections: string }
> = {
    OCEAN_FREIGHT: {
        title: "Ocean Freight Inquiry Form",
        footer: "Ocean Freight Inquiry Form",
        description: "We have an ocean freight inquiry for your review.",
        editableSections: "sections D through H",
    },
    AIR_FREIGHT: {
        title: "Air Freight Inquiry Form",
        footer: "Air Freight Inquiry Form",
        description: "We have an air freight inquiry for your review.",
        editableSections: "sections D through H",
    },
    RAIL_FREIGHT: {
        title: "Rail Freight Inquiry Form",
        footer: "Rail Freight Inquiry Form",
        description: "We have a rail freight inquiry for your review.",
        editableSections: "sections D through H",
    },
    ROAD_FREIGHT: {
        title: "Road Freight Inquiry Form",
        footer: "Road Freight Inquiry Form",
        description: "We have a road transport inquiry for your review.",
        editableSections: "sections D through H",
    },
    CUSTOMS_CLEARANCE: {
        title: "Customs Clearance Inquiry Form",
        footer: "Customs Clearance Inquiry Form",
        description: "We have a customs clearance inquiry for your review.",
        editableSections: "vendor response sections",
    },
    TRANSPORT: {
        title: "Transport Inquiry Form",
        footer: "Transport Inquiry Form",
        description: "We have a transport inquiry for your review.",
        editableSections: "vendor response sections",
    },
    PACKING_LABELLING_WH_RFQ: {
        title: "Packing, Labelling & Warehouse RFQ",
        footer: "Packing, Labelling & Warehouse RFQ",
        description: "We have a packing, labelling and warehouse RFQ for your review.",
        editableSections: "vendor-filled sections E through H",
    },
};

const getInquiryMailMeta = (formType?: string) =>
    inquiryFormMailMeta[formType || ""] || inquiryFormMailMeta.OCEAN_FREIGHT;

export const sendInquiryFormEmail = async (
    vendorEmail: string,
    vendorName: string,
    referenceNumber: string,
    formLink: string,
    shipmentDetails?: string,
    formType?: InquiryMailFormType | string,
    department?: string
) => {
    const meta = getInquiryMailMeta(formType);
    const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <div style="background-color: #003366; color: white; padding: 20px; border-radius: 5px 5px 0 0;">
        <h2 style="margin: 0;">${meta.title}</h2>
      </div>

      <div style="padding: 20px; border: 1px solid #ddd; border-top: none;">
        <p>Dear <strong>${vendorName}</strong>,</p>

        <p>${meta.description} Please find the details below:</p>

        <div style="background-color: #f5f5f5; padding: 15px; margin: 15px 0; border-left: 4px solid #003366;">
          <p><strong>Inquiry Reference Number:</strong> <span style="color: #003366; font-weight: bold;">${referenceNumber}</span></p>
          ${shipmentDetails ? `<p><strong>Shipment Details:</strong><br/>${shipmentDetails}</p>` : ""}
        </div>

        <p><strong>Action Required:</strong></p>
        <p>Please complete the inquiry form by clicking the button below. The prefilled sections contain details already populated by our team. You will need to fill in ${meta.editableSections} with your quotation and details.</p>

        <div style="text-align: center; margin: 25px 0;">
          <a href="${formLink}" style="display: inline-block; background-color: #003366; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; font-weight: bold;">
            Open Inquiry Form
          </a>
        </div>

        <p style="color: #666; font-size: 12px; margin-top: 30px; border-top: 1px solid #ddd; padding-top: 15px;">
          <strong>Important:</strong> Please do not modify the prefilled sections (A, B, C) as they contain locked information. You can only edit sections D through H.
        </p>

        <p style="color: #666; font-size: 12px;">
          If you have any questions regarding this inquiry, please contact our export team.
        </p>

        <p style="color: #999; font-size: 11px; margin-top: 20px;">
          This is an automated email. Please do not reply directly to this message.
        </p>
      </div>

      <div style="background-color: #f5f5f5; padding: 15px; border-radius: 0 0 5px 5px; color: #666; font-size: 12px; text-align: center;">
        <p style="margin: 0;">{{ORGANIZATION_NAME}} - ${meta.footer} - Confidential</p>
      </div>
    </div>
  `;

    return sendEmail({
        to: vendorEmail,
        subject: `${meta.title} Required - Reference: ${referenceNumber}`,
        html,
        department: department || "Export",
    });
};

export const sendInquirySubmissionNotification = async (
    eximEmail: string,
    vendorName: string,
    referenceNumber: string,
    reviewLink: string,
    formType?: InquiryMailFormType | string,
    department?: string
) => {
    const meta = getInquiryMailMeta(formType);
    const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <div style="background-color: #003366; color: white; padding: 20px; border-radius: 5px 5px 0 0;">
        <h2 style="margin: 0;">Inquiry Form Submission Received</h2>
      </div>

      <div style="padding: 20px; border: 1px solid #ddd; border-top: none;">
        <p>Hello,</p>

        <p>A vendor has submitted their response to an inquiry form.</p>

        <div style="background-color: #f5f5f5; padding: 15px; margin: 15px 0; border-left: 4px solid #003366;">
          <p><strong>Inquiry Reference:</strong> <span style="color: #003366; font-weight: bold;">${referenceNumber}</span></p>
          <p><strong>Inquiry Type:</strong> ${meta.title}</p>
          <p><strong>Vendor Name:</strong> ${vendorName}</p>
          <p><strong>Status:</strong> <span style="color: #28a745;">Submitted</span></p>
        </div>

        <p><strong>Next Steps:</strong></p>
        <ol>
          <li>Review the submitted information</li>
          <li>Approve or request revisions</li>
          <li>Notify the vendor of your decision</li>
        </ol>

        <div style="text-align: center; margin: 25px 0;">
          <a href="${reviewLink}" style="display: inline-block; background-color: #003366; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; font-weight: bold;">
            Review Submission
          </a>
        </div>
      </div>

      <div style="background-color: #f5f5f5; padding: 15px; border-radius: 0 0 5px 5px; color: #666; font-size: 12px; text-align: center;">
        <p style="margin: 0;">{{ORGANIZATION_NAME}} - ${meta.footer} - Confidential</p>
      </div>
    </div>
  `;

    return sendEmail({
        to: eximEmail,
        subject: `Inquiry Submission Received - ${referenceNumber}`,
        html,
        department: department || "Export",
    });
};

export const sendInquiryApprovalEmail = async (
    vendorEmail: string,
    vendorName: string,
    referenceNumber: string,
    formType?: InquiryMailFormType | string,
    department?: string
) => {
    const meta = getInquiryMailMeta(formType);
    const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <div style="background-color: #28a745; color: white; padding: 20px; border-radius: 5px 5px 0 0;">
        <h2 style="margin: 0;">Inquiry Submission Approved</h2>
      </div>

      <div style="padding: 20px; border: 1px solid #ddd; border-top: none;">
        <p>Dear <strong>${vendorName}</strong>,</p>

        <p>We are pleased to inform you that your inquiry response has been reviewed and <strong style="color: #28a745;">approved</strong>.</p>

        <div style="background-color: #f5f5f5; padding: 15px; margin: 15px 0; border-left: 4px solid #28a745;">
          <p><strong>Inquiry Reference:</strong> <span style="color: #28a745; font-weight: bold;">${referenceNumber}</span></p>
          <p><strong>Inquiry Type:</strong> ${meta.title}</p>
          <p><strong>Status:</strong> <span style="color: #28a745; font-weight: bold;">APPROVED</span></p>
        </div>

        <p>Thank you for your prompt response. We will proceed with the next steps of the freight process.</p>

        <p>If you have any questions, please do not hesitate to contact us.</p>
      </div>

      <div style="background-color: #f5f5f5; padding: 15px; border-radius: 0 0 5px 5px; color: #666; font-size: 12px; text-align: center;">
        <p style="margin: 0;">{{ORGANIZATION_NAME}} - ${meta.footer} - Confidential</p>
      </div>
    </div>
  `;

    return sendEmail({
        to: vendorEmail,
        subject: `Inquiry Approved - Reference: ${referenceNumber}`,
        html,
        department: department || "Export",
    });
};

export const sendInquiryRejectionEmail = async (
    vendorEmail: string,
    vendorName: string,
    referenceNumber: string,
    remarks: string,
    resubmitLink: string,
    formType?: InquiryMailFormType | string,
    department?: string
) => {
    const meta = getInquiryMailMeta(formType);
    const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <div style="background-color: #dc3545; color: white; padding: 20px; border-radius: 5px 5px 0 0;">
        <h2 style="margin: 0;">Inquiry Submission Requires Revision</h2>
      </div>

      <div style="padding: 20px; border: 1px solid #ddd; border-top: none;">
        <p>Dear <strong>${vendorName}</strong>,</p>

        <p>Your inquiry response has been reviewed and requires some revisions before it can be approved.</p>

        <div style="background-color: #f5f5f5; padding: 15px; margin: 15px 0; border-left: 4px solid #dc3545;">
          <p><strong>Inquiry Reference:</strong> <span style="color: #dc3545; font-weight: bold;">${referenceNumber}</span></p>
          <p><strong>Inquiry Type:</strong> ${meta.title}</p>
          <p><strong>Status:</strong> <span style="color: #dc3545; font-weight: bold;">REVISION REQUIRED</span></p>
        </div>

        <p><strong>Feedback from our team:</strong></p>
        <div style="background-color: #fff3cd; padding: 12px; margin: 15px 0; border-left: 4px solid #ffc107; color: #333;">
          <p style="margin: 0;">${remarks}</p>
        </div>

        <p><strong>Please correct the above items and resubmit:</strong></p>

        <div style="text-align: center; margin: 25px 0;">
          <a href="${resubmitLink}" style="display: inline-block; background-color: #003366; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; font-weight: bold;">
            Resubmit Form
          </a>
        </div>

        <p style="color: #666; font-size: 12px;">
          Note: Your previous submission has been saved. You can edit and resubmit the form using the link above. Sections A, B, and C remain locked and cannot be modified.
        </p>
      </div>

      <div style="background-color: #f5f5f5; padding: 15px; border-radius: 0 0 5px 5px; color: #666; font-size: 12px; text-align: center;">
        <p style="margin: 0;">{{ORGANIZATION_NAME}} - ${meta.footer} - Confidential</p>
      </div>
    </div>
  `;

    return sendEmail({
        to: vendorEmail,
        subject: `Inquiry Revision Required - Reference: ${referenceNumber}`,
        html,
        department: department || "Export",
    });
};

// ─── STARTUP LOG ─────────────────────────────────────────────────────────────
console.log("[MailService] Initialised - email is delivered through Resend.");