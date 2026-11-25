import { request } from "./apiClient";

export interface PipelineRow {
  id: string;
  name: string;
  email: string;
  department: string | null;
  submittedAt: string;
  stage: "Draft" | "OfferAccepted" | "Submitted" | "HrApproved" | "CeoSigned" | "CandidateSigned" | "Completed" | "Registered";
  agreementId: string | null;
  formFilled: boolean;
  /** true once HR has sent the onboarding package for this candidate. */
  onboardingStarted?: boolean;
}

export interface Agreement {
  id: string;
  onboardingId: string;
  candidateName: string;
  candidateEmail: string;
  department: string | null;
  designation: string | null;
  joiningDate: string | null;
  employeeId: string | null;
  status: "HrApproved" | "CeoSigned" | "CandidateSigned" | "Completed" | "Cancelled";
  hrApprovedBy: string | null;
  hrApprovedAt: string | null;
  ceoSignatureName: string | null;
  ceoSignedAt: string | null;
  candidateToken: string | null;
  candidateSignatureName: string | null;
  candidateSignatureIp: string | null;
  candidateSignedAt: string | null;
  companyData: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
}

export interface CeoOverview {
  agreements: {
    pending: { id: string; candidateName: string; designation: string | null; department: string | null; waitingSince: string | null }[];
    signedToDate: number;
  };
  headcount: {
    active: number;
    onLeave: number;
    joinedLast30Days: number;
    byDepartment: { department: string; count: number }[];
    byEmploymentType: { type: string; count: number }[];
  };
  projects: {
    total: number;
    totalDrawings: number;
    list: { projectId: string; projectName: string; totalDrawings: number; updatedAt: string }[];
  };
  recruitment: { openRoles: number };
}

const j = (b: unknown) => ({ method: "POST", body: JSON.stringify(b) });

export const hiringApi = {
  sendOffer: (candidateId: string, body: { annualCtc: string; joiningDate: string; designation?: string; department?: string }) =>
    request<{ success: boolean; acceptUrl: string; emailed: boolean; message?: string }>(
      `/hiring/candidates/${candidateId}/send-offer`, j(body),
    ),
  pipeline: () => request<{ success: boolean; data: PipelineRow[] }>(`/hiring/pipeline`),
  startOnboarding: (onboardingId: string) =>
    request<{ success: boolean; links: Record<string, string>; emailed: boolean; message?: string }>(
      `/hiring/onboarding/${onboardingId}/start`, j({}),
    ),
  createAgreement: (body: { onboardingId: string; empNo: string; systemRole?: string; loginEmail?: string; designation?: string; joiningDate?: string; department?: string }) =>
    request<{ success: boolean; agreement: Agreement; alreadyExists?: boolean; message?: string }>(`/hiring/agreements`, j(body)),
  listAgreements: (status?: string) =>
    request<{ success: boolean; data: Agreement[] }>(`/hiring/agreements${status ? `?status=${status}` : ""}`),
  ceoSign: (id: string, signatureName: string) =>
    request<{ success: boolean; agreement: Agreement; signUrl: string; message?: string }>(
      `/hiring/agreements/${id}/ceo-sign`, j({ signatureName }),
    ),
  setCeo: (empNo: string, isCeo: boolean) =>
    request<{ success: boolean; isCeo: boolean; message?: string }>(`/hiring/ceo`, j({ empNo, isCeo })),
  ceoOverview: () => request<{ success: boolean; data: CeoOverview; message?: string }>(`/ceo/overview`),
};

// Public token pages
export const publicHiringApi = {
  getOffer: (token: string) =>
    request<{ success: boolean; offer: { candidateName: string; department: string; designation: string; annualCtc: string; joiningDate: string; offerLetterNumber: string | null; acceptedAt: string | null; acceptanceName: string | null }; error?: string }>(
      `/public/offer/${token}`,
    ),
  acceptOffer: (token: string, name: string) =>
    request<{ success: boolean; alreadyAccepted?: boolean; error?: string }>(`/public/offer/${token}/accept`, j({ name })),
  declineOffer: (token: string, reason: string, note: string) =>
    request<{ success: boolean; error?: string }>(`/public/offer/${token}/decline`, j({ reason, note })),
  declineReasons: () => request<{ success: boolean; data: string[] }>(`/public/offer-decline-reasons`),
  getAgreement: (token: string) =>
    request<{ success: boolean; agreement: { candidateName: string; department: string | null; designation: string | null; joiningDate: string | null; status: string; ceoSignatureName: string | null; ceoSignedAt: string | null; candidateSignatureName: string | null; candidateSignedAt: string | null }; error?: string }>(
      `/public/agreement/${token}`,
    ),
  signAgreement: (token: string, name: string) =>
    request<{ success: boolean; alreadySigned?: boolean; error?: string }>(`/public/agreement/${token}/sign`, j({ name })),
  getExitInterview: (token: string) =>
    request<{ success: boolean; form: { employeeName: string; designation: string | null; department: string | null; lastWorkingDay: string | null; submitted: boolean }; error?: string }>(
      `/public/exit-interview/${token}`,
    ),
  submitExitInterview: (token: string, formData: Record<string, unknown>) =>
    request<{ success: boolean; error?: string }>(`/public/exit-interview/${token}`, j({ formData })),
};
