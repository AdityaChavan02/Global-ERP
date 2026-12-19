import { request } from "./apiClient";

export type CandidateStage =
  | "Applied" | "Screening" | "Interviewing" | "Offer" | "Onboarding" | "Hired" | "Rejected" | "Withdrawn";

export interface InterviewRound {
  id: string;
  candidateId: string;
  roundNumber: number;
  kind: string | null;
  interviewerEmpno: string | null;
  interviewerName: string | null;
  interviewerEmail: string | null;
  scheduledAt: string | null;
  mode: string | null;
  status: "Locked" | "Pending" | "Scheduled" | "Completed" | "Cleared" | "Rejected" | "Cancelled";
  outcome: "Selected" | "Hold" | "Rejected" | null;
  feedbackSubmissionId: string | null;
  remarks?: string | null;
}

export interface RecruitmentFormSubmission {
  id: string;
  candidateId: string;
  formType: "interview_application" | "interview_feedback";
  roundId: string | null;
  token: string;
  recipientEmail: string;
  recipientName: string | null;
  status: "Sent" | "Opened" | "Submitted" | "Expired";
  formData: Record<string, unknown> | null;
  sentAt: string;
  submittedAt: string | null;
}

export type RoleStatus = "JD Pending" | "Open" | "On Hold" | "Filled" | "Closed";

/** Job-description request fields on a role. Present once HR has asked a
 * person for the JD; the role sits at "JD Pending" until they upload it. */
export interface RoleJd {
  jdRequestedFrom: string | null;
  jdRequestedFromName: string | null;
  jdRequestNote: string | null;
  jdRequestedAt: string | null;
  jdFileUrl: string | null;
  jdFileName: string | null;
  jdSubmittedAt: string | null;
}

export interface RecruitmentRole extends RoleJd {
  id: string;
  title: string;
  department: string | null;
  headcount: number;
  status: RoleStatus;
  targetStartDate: string | null;
  notes: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  filledAt?: string | null;
  candidateCount: number;
  activeCount: number;
  hiredCount: number;
hiringType?: string | null;  contractMonths?: number | null;  probationMonths?: number | null;
  workMode?: string | null; workLocation?: string | null; workingHours?: string | null; ctcMin?: number | null; ctcMax?: number | null;
  roleSummary?: string | null; responsibilities?: string | null; requirements?: string | null;
  byStage: Record<string, number>;
}

export interface RecruitmentCandidate {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  roleId: string | null;
  positionTitle: string;
  department: string | null;
  source: string | null;
  stage: CandidateStage;
  expectedCtc: string | null;
  offeredCtc: string | null;
  notes: string | null;
  onboardingCandidateId: string | null;
  employeeId: string | null;
  cvUrl: string | null;
  cvFileName: string | null;
  applicationDecision: "Approved" | "Rejected" | null;
  applicationDecisionNote: string | null;
  applicationDecisionAt: string | null;
  finalApprovalEmpno: string | null;
  finalApprovalStatus: "Pending" | "Approved" | "Rejected" | null;
  finalApprovalAt: string | null;
  createdAt: string;
  updatedAt: string;
  rounds: InterviewRound[];
  submissions: RecruitmentFormSubmission[];
  notesLog?: { id: string; note: string; authorName: string | null; authorEmpno: string | null; createdAt: string }[];
  briefSentAt?: string | null; briefAcceptedAt?: string | null; briefDeclinedAt?: string | null;
  hiringType?: string | null;
}

export interface RecruitmentStats {
  byStage: { stage: string; count: number }[];
  interviewsScheduled: number;
  interviewsConducted: number;
  applicationsSubmitted: number;
  feedbackSubmitted: number;
}

const j = (body: unknown) => ({ method: "POST", body: JSON.stringify(body) });

export interface RecruitmentRoleDetail extends Omit<RecruitmentRole, "candidateCount" | "activeCount" | "hiredCount" | "byStage"> {
  candidates: RecruitmentCandidate[];
}

export const recruitmentApi = {
  listRoles: () => request<{ success: boolean; roles: RecruitmentRole[] }>(`/recruitment/roles`),
  listRoleTitles: () => request<{ success: boolean; titles: string[] }>(`/recruitment/role-titles`),
  addRoleTitle: (title: string) => request<{ success: boolean; title: string; existed: boolean }>(`/recruitment/role-titles`, { method: "POST", body: JSON.stringify({ title }) }),
  getRole: (id: string) => request<{ success: boolean; role: RecruitmentRoleDetail }>(`/recruitment/roles/${id}`),
  createRole: (body: {
    title: string; department?: string; headcount?: number; status?: RoleStatus; targetStartDate?: string; notes?: string;
    jdRequestFromEmpno?: string; jdRequestFromName?: string; jdRequestNote?: string;
    hiringType?: string; contractMonths?: number; probationMonths?: number;
    workMode?: string; workLocation?: string; workingHours?: string; ctcMin?: number; ctcMax?: number; roleSummary?: string; responsibilities?: string; requirements?: string;
  }) =>
    request<{ success: boolean; role: RecruitmentRole }>(`/recruitment/roles`, j(body)),
  updateRole: (id: string, body: Partial<Pick<RecruitmentRole, "title" | "department" | "headcount" | "status" | "targetStartDate" | "notes">> & Record<string, unknown>) =>
    request<{ success: boolean; role: RecruitmentRole }>(`/recruitment/roles/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  requestJd: (id: string, body: { fromEmpno: string; fromName?: string; note?: string }) =>
    request<{ success: boolean; role: RecruitmentRole }>(`/recruitment/roles/${id}/request-jd`, j(body)),
  listCandidates: (params: { stage?: string; search?: string; roleId?: string } = {}) => {
    const qs = new URLSearchParams();
    if (params.stage && params.stage !== "All") qs.set("stage", params.stage);
    if (params.search?.trim()) qs.set("search", params.search.trim());
    if (params.roleId) qs.set("roleId", params.roleId);
    return request<{ success: boolean; candidates: RecruitmentCandidate[] }>(
      `/recruitment/candidates${qs.toString() ? `?${qs}` : ""}`,
    );
  },
  getCandidate: (id: string) =>
    request<{ success: boolean; candidate: RecruitmentCandidate }>(`/recruitment/candidates/${id}`),
  createCandidate: (body: {
    name: string; email: string; roleId?: string; positionTitle?: string;
    department?: string; source?: string; phone?: string; expectedCtc?: string; notes?: string;
  }) => request<{ success: boolean; candidate: RecruitmentCandidate }>(`/recruitment/candidates`, j(body)),
  updateCandidate: (id: string, body: Partial<Pick<RecruitmentCandidate,
    "name" | "email" | "phone" | "roleId" | "positionTitle" | "department" | "source" | "stage" | "expectedCtc" | "offeredCtc" | "notes">>) =>
    request<{ success: boolean; candidate: RecruitmentCandidate }>(`/recruitment/candidates/${id}`, {
      method: "PATCH", body: JSON.stringify(body),
    }),
  sendApplicationForm: (body: { candidateId?: string; name?: string; email?: string; positionTitle?: string; department?: string; source?: string }) =>
    request<{ success: boolean; submission: RecruitmentFormSubmission; emailed: boolean; url: string; error?: string }>(
      `/recruitment/candidates/application-form`, j(body),
    ),
  listInterviewers: () =>
    request<{ success: boolean; data: { empNo: string; name: string; department: string | null; designation: string | null; email: string; level: string }[] }>(`/recruitment/interviewers`),
  sendRoleBrief: (id: string) =>
    request<{ success: boolean; candidate: RecruitmentCandidate; emailed: boolean; url: string; error?: string }>(`/recruitment/candidates/${id}/role-brief`, j({})),
  addRound: (id: string, kind?: string) =>
    request<{ success: boolean; candidate: RecruitmentCandidate; error?: string }>(`/recruitment/candidates/${id}/rounds`, j({ kind })),
  removeRound: (id: string, n: number) =>
    request<{ success: boolean; candidate: RecruitmentCandidate; error?: string }>(`/recruitment/candidates/${id}/rounds/${n}`, { method: "DELETE" }),
  updateRound: (id: string, n: number, body: { kind?: string; remarks?: string }) =>
    request<{ success: boolean; candidate: RecruitmentCandidate; error?: string }>(`/recruitment/candidates/${id}/rounds/${n}`, { method: "PATCH", body: JSON.stringify(body) }),
  addNote: (id: string, note: string) =>
    request<{ success: boolean; candidate: RecruitmentCandidate; error?: string }>(`/recruitment/candidates/${id}/notes`, j({ note })),
  deleteNote: (id: string, noteId: string) =>
    request<{ success: boolean; candidate: RecruitmentCandidate; error?: string }>(`/recruitment/candidates/${id}/notes/${noteId}`, { method: "DELETE" }),
  scheduleRound: (id: string, n: number, body: {
    interviewerEmpno?: string; interviewerName?: string; interviewerEmail?: string; scheduledAt?: string; mode?: string;
  }) => request<{ success: boolean; round: InterviewRound }>(`/recruitment/candidates/${id}/rounds/${n}/schedule`, j(body)),
  setRoundOutcome: (id: string, n: number, outcome: "Selected" | "Hold" | "Rejected") =>
    request<{ success: boolean; candidate: RecruitmentCandidate }>(`/recruitment/candidates/${id}/rounds/${n}/outcome`, j({ outcome })),
  sendFeedbackForm: (id: string, n: number, body: { interviewerEmail?: string; interviewerName?: string }) =>
    request<{ success: boolean; submission: RecruitmentFormSubmission; emailed: boolean; url: string; error?: string }>(
      `/recruitment/candidates/${id}/rounds/${n}/feedback-form`, j(body),
    ),
  requestFinalApproval: (id: string, approverEmpno: string) =>
    request<{ success: boolean; candidate: RecruitmentCandidate }>(`/recruitment/candidates/${id}/final-approval`, j({ approverEmpno })),
  decideFinalApproval: (id: string, decision: "Approved" | "Rejected") =>
    request<{ success: boolean; candidate: RecruitmentCandidate }>(`/recruitment/candidates/${id}/decide-final-approval`, j({ decision })),
  startOnboarding: (id: string, body?: { offeredCtc?: string; joiningDate?: string; designation?: string; annualCtc?: string; reportingTo?: string; workLocation?: string }) =>
    request<{ success: boolean; candidate: RecruitmentCandidate; candidatePortalUrl: string; emailed: boolean }>(`/recruitment/candidates/${id}/start-onboarding`, j(body ?? {})),
  stats: () => request<{ success: boolean; stats: RecruitmentStats }>(`/recruitment/stats`),
  listSubmissions: (params: { formType?: string; status?: string } = {}) => {
    const qs = new URLSearchParams();
    if (params.formType) qs.set("formType", params.formType);
    if (params.status) qs.set("status", params.status);
    return request<{ success: boolean; submissions: FormSubmissionLogRow[] }>(
      `/recruitment/submissions${qs.toString() ? `?${qs}` : ""}`,
    );
  },
  getSubmission: (id: string) =>
    request<{ success: boolean; submission: SubmissionDetail; error?: string }>(`/recruitment/submissions/${id}`),
  saveHrReview: (id: string, hrReview: Record<string, unknown>) =>
    request<{ success: boolean; hrReview: Record<string, unknown>; error?: string }>(
      `/recruitment/submissions/${id}/hr-review`, { method: "PATCH", body: JSON.stringify({ hrReview }) },
    ),
};

// ── Requester side: /api/recruitment-requests (any signed-in employee) ──────
// Used by the person HR asked for a JD, and by the person who reviews the
// interview applications for a role they own.

export interface JdRequestRow {
  id: string;
  title: string;
  department: string | null;
  status: RoleStatus;
  notes: string | null;
  jdRequestNote: string | null;
  jdRequestedAt: string | null;
  jdFileUrl: string | null;
  jdFileName: string | null;
  jdSubmittedAt: string | null;
}

export interface ApplicationReviewRow {
  id: string;
  name: string;
  email: string;
  positionTitle: string;
  department: string | null;
  roleId: string | null;
  cvUrl: string | null;
  cvFileName: string | null;
  stage: string;
  updatedAt: string;
  applicationDecision: "Approved" | "Rejected" | null;
  applicationDecisionNote: string | null;
  applicationDecisionAt: string | null;
}

export interface ApplicationReviewDetail {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  positionTitle: string;
  department: string | null;
  source: string | null;
  stage: string;
  cvUrl: string | null;
  cvFileName: string | null;
  applicationDecision: "Approved" | "Rejected" | null;
  applicationDecisionNote: string | null;
  applicationDecisionAt: string | null;
  role: { id: string; title: string; department: string | null } | null;
  application: { status: string; formData: Record<string, unknown> | null; submittedAt: string | null } | null;
}

export const recruitmentRequestsApi = {
  list: () =>
    request<{ success: boolean; jdRequests: JdRequestRow[]; applications: ApplicationReviewRow[] }>(
      `/recruitment-requests`,
    ),
  submitJd: (roleId: string, body: { fileUrl: string; fileName?: string }) =>
    request<{ success: boolean; role: JdRequestRow; error?: string }>(
      `/recruitment-requests/roles/${roleId}/jd`, j(body),
    ),
  getApplication: (candidateId: string) =>
    request<{ success: boolean; candidate: ApplicationReviewDetail; error?: string }>(
      `/recruitment-requests/candidates/${candidateId}`,
    ),
  decide: (candidateId: string, body: { decision: "Approved" | "Rejected"; note?: string }) =>
    request<{ success: boolean; error?: string }>(
      `/recruitment-requests/candidates/${candidateId}/decision`, j(body),
    ),
};

export interface SubmissionDetail {
  id: string;
  candidateId: string;
  candidate: { id: string; name: string; email: string; positionTitle: string; department: string | null };
  formType: "interview_application" | "interview_feedback";
  roundNumber: number | null;
  recipientEmail: string;
  recipientName: string | null;
  status: "Sent" | "Opened" | "Submitted" | "Expired";
  formData: Record<string, unknown> | null;
  hrReview: Record<string, unknown> | null;
  sentAt: string;
  submittedAt: string | null;
}

export interface FormSubmissionLogRow {
  id: string;
  candidateId: string;
  candidateName: string;
  positionTitle: string;
  formType: "interview_application" | "interview_feedback";
  roundNumber: number | null;
  recipientEmail: string;
  recipientName: string | null;
  status: "Sent" | "Opened" | "Submitted" | "Expired";
  sentAt: string;
  submittedAt: string | null;
}

// Public (candidate / interviewer) token form
export const publicRecruitmentFormApi = {
  get: (token: string) =>
    request<{
      success: boolean;
      form: {
        formType: "interview_application" | "interview_feedback";
        status: string;
        roundNumber: number | null;
        candidate: { name: string; email: string; positionTitle: string; department: string | null };
        recipientName: string | null;
        formData: Record<string, unknown> | null;
        submittedAt: string | null;
      };
      error?: string;
    }>(`/public/recruitment-form/${token}`),
  submit: (token: string, formData: Record<string, unknown>) =>
    request<{ success: boolean; error?: string }>(`/public/recruitment-form/${token}`, j({ formData })),
};

// ── Department head's hiring: /api/recruitment-requests/hod ──────────────────

export interface HodCandidate {
  id: string; name: string; email: string; phone: string | null; stage: string; source: string | null;
  expectedCtc: string | null; hiringType: string | null; applicationDecision: string | null; finalApprovalStatus: string | null; updatedAt: string;
  rounds: { roundNumber: number; kind: string | null; status: string; outcome: string | null; scheduledAt: string | null; interviewerName: string | null }[];
}
export interface HodRole {
  id: string; title: string; department: string | null; headcount: number; status: string; targetStartDate: string | null; notes: string | null;
  jdFileUrl: string | null; jdFileName: string | null; jdSubmittedAt: string | null;
  hiringType: string | null; contractMonths: number | null; probationMonths: number | null; updatedAt: string;
  candidates: HodCandidate[];
}

export const hodHiringApi = {
  overview: () => request<{ success: boolean; isHead: boolean; department: string | null; roles: HodRole[]; titles: string[] }>(`/recruitment-requests/hod`),
  createRole: (body: { title: string; headcount?: number; targetStartDate?: string; notes?: string; hiringType?: string; contractMonths?: number; probationMonths?: number; jdFileUrl?: string; jdFileName?: string } & Record<string, unknown>) =>
    request<{ success: boolean; role?: HodRole; error?: string }>(`/recruitment-requests/hod/roles`, j(body)),
  setJd: (roleId: string, body: { fileUrl: string; fileName?: string }) =>
    request<{ success: boolean; error?: string }>(`/recruitment-requests/hod/roles/${roleId}/jd`, j(body)),
  addCandidate: (roleId: string, body: { name: string; email: string; phone?: string; source?: string; expectedCtc?: string }) =>
    request<{ success: boolean; error?: string }>(`/recruitment-requests/hod/roles/${roleId}/candidates`, j(body)),
};
