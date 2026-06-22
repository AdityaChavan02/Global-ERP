import axios from "axios";
import dotenv from "dotenv";

dotenv.config();

// ─── MICROSOFT GRAPH API TOKEN CACHE ────────────────────────────────────────

interface TokenCache {
    token: string;
    expiresAt: number; // Unix ms timestamp
}

let tokenCache: TokenCache | null = null;

/**
 * Returns a valid OAuth2 access token using the client credentials flow.
 * Token is cached in memory and refreshed 60 seconds before it expires.
 */
const getGraphAccessToken = async (): Promise<string> => {
    // Return cached token if still valid
    if (tokenCache && Date.now() < tokenCache.expiresAt - 60_000) {
        return tokenCache.token;
    }

    const tenantId = process.env.MICROSOFT_TENANT_ID;
    const clientId = process.env.MICROSOFT_CLIENT_ID;
    const clientSecret = process.env.MICROSOFT_CLIENT_SECRET;

    if (!tenantId || !clientId || !clientSecret) {
        throw new Error(
            "[MailService] Microsoft Graph API credentials are not configured. " +
            "Set MICROSOFT_TENANT_ID, MICROSOFT_CLIENT_ID, and MICROSOFT_CLIENT_SECRET in .env"
        );
    }

    const tokenUrl = `https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/token`;

    const params = new URLSearchParams({
        grant_type: "client_credentials",
        client_id: clientId,
        client_secret: clientSecret,
        scope: "https://graph.microsoft.com/.default",
    });

    const response = await axios.post(tokenUrl, params.toString(), {
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
    });

    tokenCache = {
        token: response.data.access_token,
        expiresAt: Date.now() + response.data.expires_in * 1000,
    };

    console.log("[MailService] Microsoft Graph API token acquired successfully.");
    return tokenCache.token;
};

// ─── EMAIL OPTIONS INTERFACE ─────────────────────────────────────────────────

interface EmailOptions {
    to: string;
    subject: string;
    html: string;
    text?: string;
    cc?: string;
    bcc?: string;
    department?: string;
    from?: string;
    replyTo?: string;
    attachments?: Array<{
        filename: string;
        content: Buffer | string;
        encoding?: string;
    }>;
}

// ─── DEPARTMENT → MAILBOX RESOLVER ───────────────────────────────────────────

/**
 * Resolves the sender email address for a given department.
 * Reads MAIL_FROM_<DEPT> env vars, with MAIL_FROM as the global fallback.
 */
export const getSenderEmailForDepartment = (department?: string): string => {
    const fallback = process.env.MAIL_FROM || "company@company.in";

    if (!department) return fallback;

    const deptKey = department.trim().toUpperCase();

    switch (deptKey) {
        // ── Active Departments ──────────────────────────────────────────
        case "ADMIN":
        case "ADMINISTRATION":
            return process.env.MAIL_FROM_ADMIN || fallback;
        case "HR":
        case "HUMAN RESOURCES":
            return process.env.MAIL_FROM_HR || fallback;
        case "PROCUREMENT":
        case "PURCHASING":
            return process.env.MAIL_FROM_PROCUREMENT || fallback;
        case "EXPORT":
        case "EXIM":
        case "LOGISTICS":
            return process.env.MAIL_FROM_EXPORT || fallback;
        case "STRUCTURAL":
            return process.env.MAIL_FROM_STRUCTURAL || fallback;

        // ── Future Departments ──────────────────────────────────────────
        case "ARCHITECTURAL":
            return process.env.MAIL_FROM_ARCHITECTURAL || fallback;
        case "MECHANICAL":
            return process.env.MAIL_FROM_MECHANICAL || fallback;
        case "ELECTRICAL":
            return process.env.MAIL_FROM_ELECTRICAL || fallback;
        case "PLUMBING":
            return process.env.MAIL_FROM_PLUMBING || fallback;
        case "PMC":
            return process.env.MAIL_FROM_PMC || fallback;
        case "PMG":
            return process.env.MAIL_FROM_PMG || fallback;

        default:
            // Dynamic lookup: e.g. MAIL_FROM_FINANCE, MAIL_FROM_LEGAL
            return (
                process.env[`MAIL_FROM_${deptKey.replace(/\s+/g, "_")}`] || fallback
            );
    }
};

// ─── CORE SEND FUNCTION ───────────────────────────────────────────────────────

/**
 * Sends an email via Microsoft Graph API.
 *
 * Authentication: OAuth2 client credentials (app-level, not user-level).
 * Sending: Calls /users/{fromEmail}/sendMail — requires Mail.Send
 *          application permission granted in Azure AD App Registration.
 *
 * The "from" address is resolved from the department mapping, so each
 * department sends from its own mailbox with replies going back there.
 */
export const sendEmail = async (options: EmailOptions): Promise<boolean> => {
    try {
        const fromAddress = options.from || getSenderEmailForDepartment(options.department);
        const replyToAddress = options.replyTo || fromAddress;

        const token = await getGraphAccessToken();

        // Build Microsoft Graph API message body
        const message: any = {
            subject: options.subject,
            body: {
                contentType: "HTML",
                content: options.html,
            },
            from: {
                emailAddress: { address: fromAddress },
            },
            toRecipients: options.to
                .split(",")
                .map((e) => ({ emailAddress: { address: e.trim() } })),
            replyTo: [{ emailAddress: { address: replyToAddress } }],
        };

        if (options.cc) {
            message.ccRecipients = options.cc
                .split(",")
                .map((e) => ({ emailAddress: { address: e.trim() } }));
        }

        if (options.bcc) {
            message.bccRecipients = options.bcc
                .split(",")
                .map((e) => ({ emailAddress: { address: e.trim() } }));
        }

        if (options.attachments && options.attachments.length > 0) {
            message.attachments = options.attachments.map((att) => ({
                "@odata.type": "#microsoft.graph.fileAttachment",
                name: att.filename,
                contentBytes:
                    typeof att.content === "string"
                        ? att.content
                        : att.content.toString("base64"),
            }));
        }

        await axios.post(
            `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(fromAddress)}/sendMail`,
            { message, saveToSentItems: true },
            {
                headers: {
                    Authorization: `Bearer ${token}`,
                    "Content-Type": "application/json",
                },
            }
        );

        console.log(
            `[MailService] Email sent | From: ${fromAddress} | To: ${options.to} | Subject: "${options.subject}"`
        );
        return true;
    } catch (error: any) {
        const detail =
            error?.response?.data?.error?.message ||
            error?.message ||
            "Unknown error";
        console.error("[MailService] Failed to send email:", detail);
        return false;
    }
};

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
    
    vendorRejectionEmail: (
        companyName: string,
        reason: string
    ) => ({
        subject: `Vendor Registration Rejected - ${companyName}`,
        html: `
      <div style="font-family: Arial, sans-serif; max-width: 640px; margin: 0 auto; color: #222;">
        <h2 style="color: #d32f2f;">Vendor Registration Rejected</h2>
        <p>Dear ${companyName},</p>
        <p>We regret to inform you that your vendor registration has been rejected after review by the procurement team.</p>
        <div style="background-color: #ffebee; border: 1px solid #ffcdd2; padding: 16px; border-radius: 8px; margin: 16px 0;">
          <p style="margin: 0 0 10px; font-size: 13px; color: #b71c1c;">
            <strong>Rejection Reason:</strong>
          </p>
          <p style="margin: 0; font-size: 13px; color: #333; white-space: pre-line;">${reason}</p>
        </div>
        <p style="font-size: 13px; color: #555;">If you have any questions, please contact the procurement team.</p>
        <br>
        <p>Best regards,<br><strong>Global-ERP Procurement Team</strong></p>
      </div>
    `,
        text: `Your vendor registration has been rejected. Reason: ${reason}.`,
    }),
    vendorApprovalEmail: (
        companyName: string
    ) => ({
        subject: `Vendor Registration Approved - ${companyName}`,
        html: `
      <div style="font-family: Arial, sans-serif; max-width: 640px; margin: 0 auto; color: #222;">
        <h2 style="color: #2e7d32;">Vendor Registration Approved</h2>
        <p>Dear ${companyName},</p>
        <p>Congratulations! We are pleased to inform you that your vendor registration has been approved by the procurement team.</p>
        <p>You will be contacted shortly for further steps or when opportunities arise.</p>
        <p style="font-size: 13px; color: #555;">If you have any questions, please contact the procurement team.</p>
        <br>
        <p>Best regards,<br><strong>Global-ERP Procurement Team</strong></p>
      </div>
    `,
        text: `Your vendor registration has been approved.`,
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

export const sendVendorRejectionEmail = async (
    email: string,
    companyName: string,
    reason: string,
    department?: string
) => {
    const template = emailTemplates.vendorRejectionEmail(companyName, reason);
    return sendEmail({
        to: email,
        subject: template.subject,
        html: template.html,
        text: template.text,
        department: department || "Procurement",
    });
};

export const sendVendorApprovalEmail = async (
    email: string,
    companyName: string,
    department?: string
) => {
    const template = emailTemplates.vendorApprovalEmail(companyName);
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
        <p style="margin: 0;">[Company Name] - ${meta.footer} - Confidential</p>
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
        <p style="margin: 0;">[Company Name] - ${meta.footer} - Confidential</p>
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
        <p style="margin: 0;">[Company Name] - ${meta.footer} - Confidential</p>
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
        <p style="margin: 0;">[Company Name] - ${meta.footer} - Confidential</p>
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
console.log("[MailService] Initialised — using Microsoft Graph API for all email delivery.");
