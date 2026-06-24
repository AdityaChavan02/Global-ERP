import nodemailer from "nodemailer";
import dotenv from "dotenv";

dotenv.config();

// Read credentials from env
const MAIL_USER = process.env.MAIL_USER;
const MAIL_PASSWORD = process.env.MAIL_PASSWORD;

let transporter: any;
if (MAIL_USER && MAIL_PASSWORD) {
    // Create transporter for Gmail SMTP with improved configuration
    transporter = nodemailer.createTransport({
        service: "gmail",
        host: "smtp.gmail.com",
        port: 587,
        secure: false, // true for 465, false for other ports
        auth: {
            user: MAIL_USER,
            pass: MAIL_PASSWORD, // Use App Password for Gmail
        },
        // Add connection pooling and timeout settings
        pool: true, // Use connection pooling
        maxConnections: 5,
        maxMessages: 100,
        rateDelta: 1000, // 1 second between messages
        rateLimit: 5, // Max 5 messages per second
        // Connection timeout settings
        connectionTimeout: 10000, // 10 seconds
        greetingTimeout: 10000, // 10 seconds
        socketTimeout: 30000, // 30 seconds
        // TLS options
        tls: {
            rejectUnauthorized: false, // Allow self-signed certificates (use with caution)
            minVersion: 'TLSv1.2'
        },
        // Debug logging
        debug: process.env.NODE_ENV === 'development',
        logger: process.env.NODE_ENV === 'development'
    });

    // Verify connection configuration
    transporter.verify((error: any, success: any) => {
        if (error) {
            console.error("Mail service configuration error:", error);
        } else {
            console.log("Mail service is ready to send emails");
        }
    });
} else {
    console.warn("Mail service not fully configured: MAIL_USER or MAIL_PASSWORD is missing. Emails will not be sent.");
    // Create a stub transporter that logs emails instead of sending them.
    transporter = {
        sendMail: async (options: any) => {
            console.warn("[MAIL STUB] Email not sent (missing credentials). Email contents:", options);
            return { messageId: "stub" };
        },
        verify: (cb: any) => cb(null, true),
    } as any;
}

// Interface for email options
interface EmailOptions {
    to: string;
    subject: string;
    html: string;
    text?: string;
    cc?: string;
    bcc?: string;
    attachments?: Array<{
        filename: string;
        content: Buffer | string;
    }>;
}

// Send email function with retry logic
export const sendEmail = async (options: EmailOptions, retries: number = 3): Promise<boolean> => {
    try {
        if (!MAIL_USER || !MAIL_PASSWORD) {
            console.error("Cannot send email: MAIL_USER or MAIL_PASSWORD not configured in environment.");
            return false;
        }
        const mailOptions = {
            from: process.env.MAIL_FROM || "ramsingh69929@gmail.com",
            to: options.to,
            subject: options.subject,
            text: options.text || "",
            html: options.html,
            cc: options.cc,
            bcc: options.bcc,
            attachments: options.attachments,
        };

        // Retry logic for failed connections
        for (let attempt = 1; attempt <= retries; attempt++) {
            try {
                const info = await transporter.sendMail(mailOptions);
                console.log(`✅ Email sent successfully on attempt ${attempt}:`, info.messageId);
                return true;
            } catch (error: any) {
                console.error(`❌ Email sending attempt ${attempt}/${retries} failed:`, error.message);
                
                // If it's a connection error and we have retries left, wait and try again
                if (attempt < retries && (error.code === 'ECONNECTION' || error.code === 'ETIMEDOUT' || error.code === 'ECONNRESET')) {
                    const waitTime = attempt * 2000; // Exponential backoff: 2s, 4s, 6s
                    console.log(`⏳ Waiting ${waitTime}ms before retry...`);
                    await new Promise(resolve => setTimeout(resolve, waitTime));
                    continue;
                }
                
                // If it's the last attempt or a non-retryable error, throw
                if (attempt === retries) {
                    throw error;
                }
            }
        }
        
        return false;
    } catch (error: any) {
        console.error("❌ Final error sending email after all retries:", error);
        
        // Provide helpful error messages
        if (error.code === 'ECONNECTION') {
            console.error("💡 SMTP connection failed. Please check:");
            console.error("   1. Gmail App Password is correct");
            console.error("   2. 2-Factor Authentication is enabled in Gmail");
            console.error("   3. 'Less secure app access' is enabled (if not using App Password)");
            console.error("   4. Network/firewall allows outbound connections on port 587");
        } else if (error.code === 'EAUTH') {
            console.error("💡 Authentication failed. Please verify:");
            console.error("   1. MAIL_USER matches your Gmail address");
            console.error("   2. MAIL_PASSWORD is a valid Gmail App Password");
        }
        
        return false;
    }
};

// Email templates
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

// Helper function to send welcome email
export const sendWelcomeEmail = async (name: string, email: string) => {
    const template = emailTemplates.welcomeEmail(name, email);
    return sendEmail({
        to: email,
        ...template,
    });
};

// Helper function to send password reset email
export const sendPasswordResetEmail = async (
    email: string,
    resetLink: string,
    name: string
) => {
    const template = emailTemplates.passwordResetEmail(resetLink, name);
    return sendEmail({
        to: email,
        ...template,
    });
};

// Helper function to send offer letter email
export const sendOfferLetterEmail = async (
    email: string,
    candidateName: string,
    positionTitle: string,
    pdfBase64?: string
) => {
    const template = emailTemplates.offerLetterEmail(candidateName, positionTitle);
    
    const attachments = pdfBase64 ? [{
        filename: 'Offer_Letter.pdf',
        content: pdfBase64.split(',')[1] || pdfBase64,
        encoding: 'base64'
    }] : undefined;

    return sendEmail({
        to: email,
        ...template,
        attachments,
    });
};

// Helper function to send employee onboarding email
export const sendEmployeeOnboardingEmail = async (
    email: string,
    employeeName: string,
    designation: string
) => {
    const template = emailTemplates.employeeOnboardingEmail(
        employeeName,
        designation
    );
    return sendEmail({
        to: email,
        ...template,
    });
};

// Helper function to send candidate links (Admin Department)
export const sendCandidateLinks = async (
    email: string,
    candidateName: string,
    department: string,
    links: { portal: string; onboarding: string; esi: string; epf: string; nomination: string }
) => {
    const template = emailTemplates.candidateLinkEmail(candidateName, department, links);
    return sendEmail({
        to: email,
        ...template,
    });
};

// Helper function to send export vendor registration email
export const sendExportVendorRegistrationEmail = async (
    email: string,
    vendorName: string,
    link: string
) => {
    const template = emailTemplates.exportVendorRegistrationEmail(vendorName, link);
    return sendEmail({
        to: email,
        ...template,
    });
};

// Helper function to send export vendor approval email
export const sendExportVendorApprovalEmail = async (
    email: string,
    vendorName: string,
    vendorId: string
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
    return sendEmail({ to: email, subject, html, text });
};

// Helper function to send export vendor rejection email
export const sendExportVendorRejectionEmail = async (
    email: string,
    vendorName: string,
    remarks: string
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
    return sendEmail({ to: email, subject, html, text });
};
export const sendVendorRegistrationLinkEmail = async (
    email: string,
    companyName: string,
    submissionDeadline: string,
    link: string,
    adminReason?: string
) => {
    const template = emailTemplates.vendorRegistrationLinkEmail(
        companyName,
        submissionDeadline,
        link
    );
    // If adminReason is provided, prepend it to the HTML body
    const htmlBody = adminReason ? `<p style="font-weight: bold; color: #333;">${adminReason}</p>` + template.html : template.html;
    return sendEmail({
        to: email,
        subject: template.subject,
        html: htmlBody,
        text: template.text,
    });
};

  export const sendVendorRegistrationRevisionEmail = async (
    email: string,
    companyName: string,
    submissionDeadline: string,
    link: string,
    reason: string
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
    });
  };

  export const sendVendorRejectionEmail = async (
    email: string,
    companyName: string,
    reason: string
  ) => {
    const template = emailTemplates.vendorRejectionEmail(
      companyName,
      reason
    );
    return sendEmail({
      to: email,
      subject: template.subject,
      html: template.html,
      text: template.text,
    });
  };

  export const sendVendorApprovalEmail = async (
    email: string,
    companyName: string
  ) => {
    const template = emailTemplates.vendorApprovalEmail(
      companyName
    );
    return sendEmail({
      to: email,
      subject: template.subject,
      html: template.html,
      text: template.text,
    });
  };

type InquiryMailFormType =
  | "OCEAN_FREIGHT"
  | "AIR_FREIGHT"
  | "RAIL_FREIGHT"
  | "ROAD_FREIGHT"
  | "CUSTOMS_CLEARANCE"
  | "TRANSPORT"
  | "PACKING_LABELLING_WH_RFQ";

const inquiryFormMailMeta: Record<string, { title: string; footer: string; description: string; editableSections: string }> = {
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

const getInquiryMailMeta = (formType?: string) => inquiryFormMailMeta[formType || ""] || inquiryFormMailMeta.OCEAN_FREIGHT;

// INQUIRY FORMS EMAILS
export const sendInquiryFormEmail = async (
  vendorEmail: string,
  vendorName: string,
  referenceNumber: string,
  formLink: string,
  shipmentDetails?: string,
  formType?: InquiryMailFormType | string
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
          ${shipmentDetails ? `<p><strong>Shipment Details:</strong><br/>${shipmentDetails}</p>` : ''}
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
  });
};

export const sendInquirySubmissionNotification = async (
  eximEmail: string,
  vendorName: string,
  referenceNumber: string,
  reviewLink: string,
  formType?: InquiryMailFormType | string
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
  });
};

export const sendInquiryApprovalEmail = async (
  vendorEmail: string,
  vendorName: string,
  referenceNumber: string,
  formType?: InquiryMailFormType | string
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
  });
};

export const sendInquiryRejectionEmail = async (
  vendorEmail: string,
  vendorName: string,
  referenceNumber: string,
  remarks: string,
  resubmitLink: string,
  formType?: InquiryMailFormType | string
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
  });
};

export default transporter;
