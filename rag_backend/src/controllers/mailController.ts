import { Request, Response } from "express";
import prisma from "../prisma/client";
import { randomUUID } from "crypto";
import {
    sendEmail,
    sendWelcomeEmail,
    sendPasswordResetEmail,
    sendOfferLetterEmail,
    sendEmployeeOnboardingEmail,
    sendCandidateLinks,
    sendExportInquiryEmail,
    sendExportVendorRegistrationEmail,
    sendVendorRegistrationLinkEmail,} from "../services/mailService";

// Send general email
export const sendGeneralEmail = async (req: Request, res: Response) => {
    try {
        const { to, subject, html, text, cc, bcc } = req.body;

        if (!to || !subject || !html) {
            return res.status(400).json({
                success: false,
                message: "Missing required fields: to, subject, html",
            });
        }

        const result = await sendEmail({
            to,
            subject,
            html,
            text,
            cc,
            bcc,
        });

        if (result) {
            return res.status(200).json({
                success: true,
                message: "Email sent successfully",
            });
        } else {
            return res.status(500).json({
                success: false,
                message: "Failed to send email",
            });
        }
    } catch (error) {
        console.error("Error in sendGeneralEmail:", error);
        return res.status(500).json({
            success: false,
            message: "Server error while sending email",
            error: error instanceof Error ? error.message : "Unknown error",
        });
    }
};

// Send welcome email
export const sendWelcome = async (req: Request, res: Response) => {
    try {
        const { name, email } = req.body;

        if (!name || !email) {
            return res.status(400).json({
                success: false,
                message: "Missing required fields: name, email",
            });
        }

        const result = await sendWelcomeEmail(name, email);

        if (result) {
            return res.status(200).json({
                success: true,
                message: "Welcome email sent successfully",
            });
        } else {
            return res.status(500).json({
                success: false,
                message: "Failed to send welcome email",
            });
        }
    } catch (error) {
        console.error("Error in sendWelcome:", error);
        return res.status(500).json({
            success: false,
            message: "Server error while sending welcome email",
            error: error instanceof Error ? error.message : "Unknown error",
        });
    }
};

// Send password reset email
export const sendPasswordReset = async (req: Request, res: Response) => {
    try {
        const { email, resetLink, name } = req.body;

        if (!email || !resetLink || !name) {
            return res.status(400).json({
                success: false,
                message: "Missing required fields: email, resetLink, name",
            });
        }

        const result = await sendPasswordResetEmail(email, resetLink, name);

        if (result) {
            return res.status(200).json({
                success: true,
                message: "Password reset email sent successfully",
            });
        } else {
            return res.status(500).json({
                success: false,
                message: "Failed to send password reset email",
            });
        }
    } catch (error) {
        console.error("Error in sendPasswordReset:", error);
        return res.status(500).json({
            success: false,
            message: "Server error while sending password reset email",
            error: error instanceof Error ? error.message : "Unknown error",
        });
    }
};

// Send offer letter email
export const sendOfferLetter = async (req: Request, res: Response) => {
    try {
        const { email, candidateName, positionTitle } = req.body;

        if (!email || !candidateName || !positionTitle) {
            return res.status(400).json({
                success: false,
                message:
                    "Missing required fields: email, candidateName, positionTitle",
            });
        }

        const result = await sendOfferLetterEmail(
            email,
            candidateName,
            positionTitle
        );

        if (result) {
            return res.status(200).json({
                success: true,
                message: "Offer letter email sent successfully",
            });
        } else {
            return res.status(500).json({
                success: false,
                message: "Failed to send offer letter email",
            });
        }
    } catch (error) {
        console.error("Error in sendOfferLetter:", error);
        return res.status(500).json({
            success: false,
            message: "Server error while sending offer letter email",
            error: error instanceof Error ? error.message : "Unknown error",
        });
    }
};

// Send employee onboarding email
export const sendOnboarding = async (req: Request, res: Response) => {
    try {
        const { email, employeeName, designation } = req.body;

        if (!email || !employeeName || !designation) {
            return res.status(400).json({
                success: false,
                message: "Missing required fields: email, employeeName, designation",
            });
        }

        const result = await sendEmployeeOnboardingEmail(
            email,
            employeeName,
            designation
        );

        if (result) {
            return res.status(200).json({
                success: true,
                message: "Onboarding email sent successfully",
            });
        } else {
            return res.status(500).json({
                success: false,
                message: "Failed to send onboarding email",
            });
        }
    } catch (error) {
        console.error("Error in sendOnboarding:", error);
        return res.status(500).json({
            success: false,
            message: "Server error while sending onboarding email",
            error: error instanceof Error ? error.message : "Unknown error",
        });
    }
};

// Send candidate links email (Admin Department)
export const sendAdminCandidateLinks = async (req: Request, res: Response) => {
    try {
        const { email, candidateName, department, links } = req.body;

        if (!email || !candidateName || !department || !links) {
            return res.status(400).json({
                success: false,
                message: "Missing required fields: email, candidateName, department, links",
            });
        }

        // Validate links object
        if (!links.portal || !links.onboarding || !links.esi || !links.epf || !links.nomination) {
            return res.status(400).json({
                success: false,
                message: "Missing required links: portal, onboarding, esi, epf, nomination",
            });
        }

        const result = await sendCandidateLinks(
            email,
            candidateName,
            department,
            links
        );

        if (result) {
            return res.status(200).json({
                success: true,
                message: `Candidate links email sent successfully to ${email}`,
            });
        } else {
            return res.status(500).json({
                success: false,
                message: "Failed to send candidate links email",
            });
        }
    } catch (error) {
        console.error("Error in sendAdminCandidateLinks:", error);
        return res.status(500).json({
            success: false,
            message: "Server error while sending candidate links email",
            error: error instanceof Error ? error.message : "Unknown error",
        });
    }
};

// Send export inquiry links (Export Department)
export const sendExportInquiryLinks = async (req: Request, res: Response) => {
    try {
        const { vendors } = req.body;

        if (!vendors || !Array.isArray(vendors) || vendors.length === 0) {
            return res.status(400).json({
                success: false,
                message: "Missing or invalid required field: vendors array",
            });
        }

        const results = [];
        for (const vendor of vendors) {
            const { email, vendorName, link } = vendor;
            if (!email || !vendorName || !link) {
                results.push({ email, success: false, error: "Missing required fields" });
                continue;
            }

            try {
                const result = await sendExportInquiryEmail(email, vendorName, link);
                results.push({ email, success: result });
            } catch (err) {
                results.push({ email, success: false, error: err instanceof Error ? err.message : "Unknown error" });
            }
        }

        const allSuccess = results.every(r => r.success);
        
        return res.status(allSuccess ? 200 : 207).json({
            success: allSuccess,
            message: allSuccess ? "All export inquiry emails sent successfully" : "Some emails failed to send",
            results
        });

    } catch (error) {
        console.error("Error in sendExportInquiryLinks:", error);
        return res.status(500).json({
            success: false,
            message: "Server error while sending export inquiry emails",
            error: error instanceof Error ? error.message : "Unknown error",
        });
    }
};

// Send export vendor registration links (Export Department)
export const sendExportVendorRegistrationLinks = async (req: Request, res: Response) => {
    try {
        const { vendors } = req.body;

        if (!vendors || !Array.isArray(vendors) || vendors.length === 0) {
            return res.status(400).json({
                success: false,
                message: "Missing or invalid required field: vendors array",
            });
        }

        const results = [];
        for (const vendor of vendors) {
            const { email, vendorName, link } = vendor;
            if (!email || !vendorName || !link) {
                results.push({ email, success: false, error: "Missing required fields" });
                continue;
            }

            try {
                const result = await sendExportVendorRegistrationEmail(email, vendorName, link);
                results.push({ email, success: result });
            } catch (err) {
                results.push({ email, success: false, error: err instanceof Error ? err.message : "Unknown error" });
            }
        }

        const allSuccess = results.every(r => r.success);
        
        return res.status(allSuccess ? 200 : 207).json({
            success: allSuccess,
            message: allSuccess ? "All export vendor registration emails sent successfully" : "Some emails failed to send",
            results
        });

    } catch (error) {
        console.error("Error in sendExportVendorRegistrationLinks:", error);
        return res.status(500).json({
            success: false,
            message: "Server error while sending export vendor registration emails",
            error: error instanceof Error ? error.message : "Unknown error",
        });
    }
};

// Send vendor registration link email (Procurement Department)
export const sendVendorRegistrationLink = async (req: Request, res: Response) => {
    try {
        const { vendorEmail, vendorCompany, deadline, link, requestId, formToken, sendEmail: shouldSendEmail = true } = req.body;

        console.log("📝 sendVendorRegistrationLink called:", { vendorEmail, vendorCompany, requestId, sendEmail: shouldSendEmail });

        if (!vendorEmail || !vendorCompany || !deadline) {
            return res.status(400).json({
                success: false,
                message: "Missing required fields: vendorEmail, vendorCompany, deadline",
            });
        }

        let registration = null;
        let effectiveFormToken = formToken as string | undefined;
        const origin = req.get("origin") || process.env.CLIENT_URL || "http://localhost:5173";
        if (requestId) {
            console.log(`🔍 Looking for existing registration with requestId: ${requestId}`);
            registration = await prisma.vendorRegistrationRequest.findUnique({ where: { id: requestId } });
            if (registration) {
                console.log(`✅ Found existing registration, updating...`);
                effectiveFormToken = effectiveFormToken || registration.formToken;
                await prisma.vendorRegistrationRequest.update({
                    where: { id: registration.id },
                    data: {
                        vendorEmail,
                        vendorCompany,
                        submissionDeadline: deadline ? new Date(deadline) : undefined,
                    },
                });
            }
        }

        if (!registration) {
            console.log(`📝 Creating new vendor registration request...`);
            const createdFormToken = effectiveFormToken ?? randomUUID();
            effectiveFormToken = createdFormToken;
            registration = await prisma.vendorRegistrationRequest.create({
                data: {
                    formToken: createdFormToken,
                    vendorEmail,
                    vendorCompany,
                    status: "DRAFT",
                    submissionDeadline: deadline ? new Date(deadline) : undefined,
                },
            });
            console.log(`✅ Created new registration with id: ${registration.id}`);
        }

        const url = new URL(link || `${origin}/vendor-registration`);
        const tokenForLink = effectiveFormToken ?? registration.formToken;
        url.searchParams.set("requestId", registration.id);
        url.searchParams.set("token", tokenForLink);
        const finalLink = url.toString();

        await prisma.vendorRegistrationRequest.update({
            where: { id: registration.id },
            data: {
                registrationLink: finalLink,
                vendorCompany,
                vendorEmail,
            },
        });

        console.log(`✅ Generated link for vendor: ${finalLink.substring(0, 100)}...`);

        let emailResult = true;
        if (shouldSendEmail) {
            console.log(`📧 Sending registration link email to ${vendorEmail}...`);
            emailResult = await sendVendorRegistrationLinkEmail(
                vendorEmail,
                vendorCompany,
                deadline,
                finalLink
            );
            console.log(`${emailResult ? '✅' : '❌'} Email ${emailResult ? 'sent' : 'failed'}`);
        }

        if (emailResult) {
            console.log(`✅ sendVendorRegistrationLink completed successfully`);
            return res.status(200).json({
                success: true,
                message: shouldSendEmail
                    ? `Vendor registration link sent successfully to ${vendorEmail}`
                    : "Vendor registration link generated successfully",
                data: {
                    link: finalLink,
                    requestId: registration.id,
                    formToken: tokenForLink,
                },
            });
        } else {
            console.log(`❌ sendVendorRegistrationLink failed to send email`);
            return res.status(500).json({
                success: false,
                message: "Failed to send vendor registration link",
            });
        }
    } catch (error) {
        console.error("❌ Error in sendVendorRegistrationLink:", error);
        return res.status(500).json({
            success: false,
            message: "Server error while sending vendor registration link",            error: error instanceof Error ? error.message : "Unknown error",
        });
    }
};
