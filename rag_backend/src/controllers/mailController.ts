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
    sendExportVendorRegistrationEmail,
    sendVendorRegistrationLinkEmail,} from "../services/mailService";

// Send general email
export const sendGeneralEmail = async (req: Request, res: Response) => {
    try {
        const { to, subject, html, text, cc, bcc, department, from } = req.body;

        if (!to || !subject || !html) {
            return res.status(400).json({
                success: false,
                message: "Please add required fields: to, subject, html to continue.",
            });
        }

        const result = await sendEmail({
            to,
            subject,
            html,
            text,
            cc,
            bcc,
            department,
            from,
        });

        if (result) {
            return res.status(200).json({
                success: true,
                message: "Email sent successfully",
            });
        } else {
            return res.status(500).json({
                success: false,
                message: "We couldn't send email just now. Please try again.",
            });
        }
    } catch (error) {
        console.error("Error in sendGeneralEmail:", error);
        return res.status(500).json({
            success: false,
            message: "Server problem while sending email.",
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
                message: "Please add required fields: name, email to continue.",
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
                message: "We couldn't send welcome email just now. Please try again.",
            });
        }
    } catch (error) {
        console.error("Error in sendWelcome:", error);
        return res.status(500).json({
            success: false,
            message: "Server problem while sending welcome email.",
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
                message: "Please add required fields: email, resetLink, name to continue.",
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
                message: "We couldn't send password reset email just now. Please try again.",
            });
        }
    } catch (error) {
        console.error("Error in sendPasswordReset:", error);
        return res.status(500).json({
            success: false,
            message: "Server problem while sending password reset email.",
            error: error instanceof Error ? error.message : "Unknown error",
        });
    }
};

// Send offer letter email
export const sendOfferLetter = async (req: Request, res: Response) => {
    try {
        const { email, candidateName, positionTitle, pdfBase64 } = req.body;

        if (!email || !candidateName || !positionTitle) {
            return res.status(400).json({
                success: false,
                message:
                    "Please add required fields: email, candidateName, positionTitle to continue.",
            });
        }

        const result = await sendOfferLetterEmail(
            email,
            candidateName,
            positionTitle,
            pdfBase64
        );

        if (result) {
            return res.status(200).json({
                success: true,
                message: "Offer letter email sent successfully",
            });
        } else {
            return res.status(500).json({
                success: false,
                message: "We couldn't send offer letter email just now. Please try again.",
            });
        }
    } catch (error) {
        console.error("Error in sendOfferLetter:", error);
        return res.status(500).json({
            success: false,
            message: "Server problem while sending offer letter email.",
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
                message: "Please add required fields: email, employeeName, designation to continue.",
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
                message: "We couldn't send onboarding email just now. Please try again.",
            });
        }
    } catch (error) {
        console.error("Error in sendOnboarding:", error);
        return res.status(500).json({
            success: false,
            message: "Server problem while sending onboarding email.",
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
                message: "Please add required fields: email, candidateName, department, links to continue.",
            });
        }

        // Validate links object
        if (!links.portal || !links.onboarding || !links.esi || !links.epf || !links.nomination) {
            return res.status(400).json({
                success: false,
                message: "Please add required links: portal, onboarding, esi, epf, nomination to continue.",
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
                message: "We couldn't send candidate links email just now. Please try again.",
            });
        }
    } catch (error) {
        console.error("Error in sendAdminCandidateLinks:", error);
        return res.status(500).json({
            success: false,
            message: "Server problem while sending candidate links email.",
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
                message: "Please add or invalid required field: vendors array to continue.",
            });
        }

        const results = [];
        for (const vendor of vendors) {
            const { email, vendorName, link } = vendor;
            if (!email || !vendorName || !link) {
                results.push({ email, success: false, error: "Please add required fields to continue." });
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
            message: allSuccess ? "All export vendor registration emails sent successfully" : "Some emails didn't go through to send.",
            results
        });

    } catch (error) {
        console.error("Error in sendExportVendorRegistrationLinks:", error);
        return res.status(500).json({
            success: false,
            message: "Server problem while sending export vendor registration emails.",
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
                message: "Please add required fields: vendorEmail, vendorCompany, deadline to continue.",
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
                        status: ["EXPIRED", "REJECTED"].includes(registration.status) ? "PENDING" : registration.status,
                        autoSubmittedAt: null,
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
                message: "We couldn't send vendor registration link just now. Please try again.",
            });
        }
    } catch (error) {
        console.error("❌ Error in sendVendorRegistrationLink:", error);
        return res.status(500).json({
            success: false,
            message: "Server problem while sending vendor registration link.",            error: error instanceof Error ? error.message : "Unknown error",
        });
    }
};
