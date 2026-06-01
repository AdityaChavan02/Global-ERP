import nodemailer from "nodemailer";
import dotenv from "dotenv";

dotenv.config();

// Create transporter for Gmail SMTP
const transporter = nodemailer.createTransport({
    service: "gmail",
    host: "smtp.gmail.com",
    port: 587,
    secure: false, // true for 465, false for other ports
    auth: {
        user: process.env.MAIL_USER || "ramsingh69929@gmail.com",
        pass: process.env.MAIL_PASSWORD || "", // Use App Password for Gmail
    },
});

// Verify connection configuration
transporter.verify((error: any, success: any) => {
    if (error) {
        console.error("Mail service configuration error:", error);
    } else {
        console.log("Mail service is ready to send emails");
    }
});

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

// Send email function
export const sendEmail = async (options: EmailOptions): Promise<boolean> => {
    try {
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

        const info = await transporter.sendMail(mailOptions);
        console.log("Email sent successfully:", info.messageId);
        return true;
    } catch (error) {
        console.error("Error sending email:", error);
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
        <p style="font-size: 11px; color: #999; text-align: center;">
          This is an automated message. Please do not reply to this email.
        </p>
      </div>
    `,
        text: `Please complete vendor registration for ${companyName}. Deadline: ${submissionDeadline || "N/A"}. Link: ${link}`,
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
        <p style="font-size: 11px; color: #999; text-align: center;">
          This is an automated message. Please do not reply to this email.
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
    positionTitle: string
) => {
    const template = emailTemplates.offerLetterEmail(candidateName, positionTitle);
    return sendEmail({
        to: email,
        ...template,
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

export default transporter;
