// Form Submission Service - Frontend
// This service handles sending form data to the backend database

const API_BASE_URL = "/api";

// ─────────────────────────────────────────────────────────────────
// ONBOARDING FORM SUBMISSION
// ─────────────────────────────────────────────────────────────────

export const submitOnboardingFormToBackend = async (
    candidateId: string,
    formData: any
) => {
    try {
        const response = await fetch(`${API_BASE_URL}/forms/onboarding/submit`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify({
                candidateId,
                name: formData.name || "",
                email: formData.presentEmail || "",
                department: formData.department || "",
                formData,
            }),
        });

        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }

        const result = await response.json();
        return result;
    } catch (error) {
        console.error("Error submitting onboarding form to backend:", error);
        throw error;
    }
};

export const getOnboardingSubmission = async (candidateId: string) => {
    try {
        const response = await fetch(`${API_BASE_URL}/forms/onboarding/${candidateId}`);
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        return await response.json();
    } catch (error) {
        console.error("Error fetching onboarding submission:", error);
        throw error;
    }
};

// ─────────────────────────────────────────────────────────────────
// ESI FORM SUBMISSION
// ─────────────────────────────────────────────────────────────────

export const submitESIFormToBackend = async (
    candidateId: string,
    name: string,
    email: string,
    formData: any
) => {
    try {
        const response = await fetch(`${API_BASE_URL}/forms/esi/submit`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify({
                candidateId,
                name,
                email,
                formData,
            }),
        });

        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }

        const result = await response.json();
        return result;
    } catch (error) {
        console.error("Error submitting ESI form to backend:", error);
        throw error;
    }
};

export const getESISubmission = async (candidateId: string) => {
    try {
        const response = await fetch(`${API_BASE_URL}/forms/esi/${candidateId}`);
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        return await response.json();
    } catch (error) {
        console.error("Error fetching ESI submission:", error);
        throw error;
    }
};

// ─────────────────────────────────────────────────────────────────
// EPF FORM SUBMISSION
// ─────────────────────────────────────────────────────────────────

export const submitEPFFormToBackend = async (
    candidateId: string,
    name: string,
    email: string,
    formData: any
) => {
    try {
        const response = await fetch(`${API_BASE_URL}/forms/epf/submit`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify({
                candidateId,
                name,
                email,
                formData,
            }),
        });

        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }

        const result = await response.json();
        return result;
    } catch (error) {
        console.error("Error submitting EPF form to backend:", error);
        throw error;
    }
};

export const getEPFSubmission = async (candidateId: string) => {
    try {
        const response = await fetch(`${API_BASE_URL}/forms/epf/${candidateId}`);
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        return await response.json();
    } catch (error) {
        console.error("Error fetching EPF submission:", error);
        throw error;
    }
};

// ─────────────────────────────────────────────────────────────────
// NOMINATION FORM SUBMISSION
// ─────────────────────────────────────────────────────────────────

export const submitNominationFormToBackend = async (
    candidateId: string,
    name: string,
    email: string,
    formData: any
) => {
    try {
        const response = await fetch(`${API_BASE_URL}/forms/nomination/submit`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify({
                candidateId,
                name,
                email,
                formData,
            }),
        });

        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }

        const result = await response.json();
        return result;
    } catch (error) {
        console.error("Error submitting Nomination form to backend:", error);
        throw error;
    }
};

export const getNominationSubmission = async (candidateId: string) => {
    try {
        const response = await fetch(`${API_BASE_URL}/forms/nomination/${candidateId}`);
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        return await response.json();
    } catch (error) {
        console.error("Error fetching Nomination submission:", error);
        throw error;
    }
};

// ─────────────────────────────────────────────────────────────────
// GET ALL CANDIDATE SUBMISSIONS
// ─────────────────────────────────────────────────────────────────

export const getCandidateAllSubmissions = async (candidateId: string) => {
    try {
        const response = await fetch(`${API_BASE_URL}/forms/candidate/${candidateId}/all`);
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        return await response.json();
    } catch (error) {
        console.error("Error fetching all candidate submissions:", error);
        throw error;
    }
};

// ─────────────────────────────────────────────────────────────────
// EXPORT INQUIRY FORM SUBMISSION
// ─────────────────────────────────────────────────────────────────

export const submitExportInquiryFormToBackend = async (
    inquiryId: string,
    formData: any
) => {
    try {
        const response = await fetch(`${API_BASE_URL}/export/inquiry`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify({
                inquiryId,
                vendorName: formData.vendorName || "",
                companyName: formData.companyName || "",
                contactPerson: formData.contactPerson || "",
                email: formData.email || "",
                phone: formData.phone || "",
                department: formData.department || "Export",
                formData,
            }),
        });

        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }

        return await response.json();
    } catch (error) {
        console.error("Error submitting export inquiry form to backend:", error);
        throw error;
    }
};

export const getExportInquirySubmission = async (inquiryId: string) => {
    try {
        const response = await fetch(`${API_BASE_URL}/export/inquiry/${inquiryId}`);
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        return await response.json();
    } catch (error) {
        console.error("Error fetching export inquiry submission:", error);
        throw error;
    }
};

export const getAllExportInquirySubmissions = async () => {
    try {
        const response = await fetch(`${API_BASE_URL}/export/inquiry`);
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        return await response.json();
    } catch (error) {
        console.error("Error fetching export inquiry submissions:", error);
        throw error;
    }
};

export const updateExportInquiryStatus = async (
    submissionId: string,
    status: "Pending" | "Reviewed" | "Rejected",
    remarks?: string
) => {
    try {
        const response = await fetch(`${API_BASE_URL}/export/inquiry/${submissionId}/status`, {
            method: "PATCH",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify({ status, remarks }),
        });
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        return await response.json();
    } catch (error) {
        console.error("Error updating export inquiry status:", error);
        throw error;
    }
};

export const sendExportInquiryLinks = async (vendors: { email: string; vendorName: string; link: string }[]) => {
    try {
        const response = await fetch(`${API_BASE_URL}/mail/export/send-inquiry-links`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify({ vendors }),
        });
        return await response.json();
    } catch (error) {
        console.error("Error sending export inquiry links:", error);
        return { success: false, message: "Failed to send emails" };
    }
};

export const sendExportVendorRegistrationLinks = async (vendors: { email: string; vendorName: string; link: string }[]) => {
    try {
        const response = await fetch(`${API_BASE_URL}/mail/export/send-registration-links`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify({ vendors }),
        });
        return await response.json();
    } catch (error) {
        console.error("Error sending export vendor registration links:", error);
        return { success: false, message: "Failed to send emails" };
    }
};

// ─────────────────────────────────────────────────────────────────
// GET ALL SUBMISSIONS BY TYPE (ADMIN USE)
// ─────────────────────────────────────────────────────────────────

export const getAllOnboardingSubmissions = async (params?: { search?: string; limit?: number; offset?: number }) => {
    try {
        const qs = new URLSearchParams();
        if (params?.search) qs.set("search", params.search);
        if (typeof params?.limit === "number") qs.set("limit", String(params.limit));
        if (typeof params?.offset === "number") qs.set("offset", String(params.offset));

        const url = `${API_BASE_URL}/forms/onboarding${qs.toString() ? `?${qs.toString()}` : ""}`;
        const response = await fetch(url);
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        return await response.json();
    } catch (error) {
        console.error("Error fetching onboarding submissions:", error);
        throw error;
    }
};

export const getAllESISubmissions = async (status?: string) => {
    try {
        const url = status
            ? `${API_BASE_URL}/forms/esi?status=${status}`
            : `${API_BASE_URL}/forms/esi`;
        const response = await fetch(url);
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        return await response.json();
    } catch (error) {
        console.error("Error fetching ESI submissions:", error);
        throw error;
    }
};

export const getAllEPFSubmissions = async (status?: string) => {
    try {
        const url = status
            ? `${API_BASE_URL}/forms/epf?status=${status}`
            : `${API_BASE_URL}/forms/epf`;
        const response = await fetch(url);
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        return await response.json();
    } catch (error) {
        console.error("Error fetching EPF submissions:", error);
        throw error;
    }
};

export const getAllNominationSubmissions = async (status?: string) => {
    try {
        const url = status
            ? `${API_BASE_URL}/forms/nomination?status=${status}`
            : `${API_BASE_URL}/forms/nomination`;
        const response = await fetch(url);
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        return await response.json();
    } catch (error) {
        console.error("Error fetching Nomination submissions:", error);
        throw error;
    }
};

// ─────────────────────────────────────────────────────────────────
// UPDATE SUBMISSION STATUS (ADMIN USE)
// ─────────────────────────────────────────────────────────────────

export const updateOnboardingStatus = async (
    candidateId: string,
    status: "Pending" | "Approved" | "Rejected"
) => {
    try {
        const response = await fetch(
            `${API_BASE_URL}/forms/onboarding/${candidateId}/status`,
            {
                method: "PATCH",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({ status }),
            }
        );
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        return await response.json();
    } catch (error) {
        console.error("Error updating onboarding status:", error);
        throw error;
    }
};

export const updateESIStatus = async (
    submissionId: string,
    status: "Pending" | "Approved" | "Rejected"
) => {
    try {
        const response = await fetch(`${API_BASE_URL}/forms/esi/${submissionId}/status`, {
            method: "PATCH",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify({ status }),
        });
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        return await response.json();
    } catch (error) {
        console.error("Error updating ESI status:", error);
        throw error;
    }
};

export const updateEPFStatus = async (
    submissionId: string,
    status: "Pending" | "Approved" | "Rejected"
) => {
    try {
        const response = await fetch(`${API_BASE_URL}/forms/epf/${submissionId}/status`, {
            method: "PATCH",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify({ status }),
        });
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        return await response.json();
    } catch (error) {
        console.error("Error updating EPF status:", error);
        throw error;
    }
};

export const updateNominationStatus = async (
    submissionId: string,
    status: "Pending" | "Approved" | "Rejected"
) => {
    try {
        const response = await fetch(
            `${API_BASE_URL}/forms/nomination/${submissionId}/status`,
            {
                method: "PATCH",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({ status }),
            }
        );
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        return await response.json();
    } catch (error) {
        console.error("Error updating Nomination status:", error);
        throw error;
    }
};
