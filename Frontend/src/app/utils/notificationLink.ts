import { HrmsNotification } from "../services/hrmsApi";

// relatedEntityType -> the route that shows that entity. Kept in one place so
// the toaster, the panel and the desktop notification all deep-link the same.
export function notificationHref(n: Pick<HrmsNotification, "relatedEntityType" | "relatedEntityId"> & { type?: string }): string | null {
  const id = n.relatedEntityId ?? "";
  switch (n.relatedEntityType) {
    case "SalaryPreview":
      return "/hrms/salary-payslips";
    case "SalaryQuery":
      return "/hrms/payroll";
    case "HrForm":
      return id ? `/hrms/forms?form=${id}` : "/hrms/forms";
    case "MgmtTask":
      return "/hrms/my-mgmt-tasks";
    case "task":
      return id ? `/tasks?task=${id}` : "/tasks";
    case "channel_message":
    case "channel":
      return "/channels";
    case "hr_leave_applications":
    case "LeaveApplication":
      return "/hrms/leave";
    case "CompOffCredit":
      return "/hrms/leave";
    case "Reimbursement":
      return "/hrms/reimbursement";
    case "TravelClaim":
      return "/finance/travel-claims";
    case "ProjectBilling":
      return "/finance/billing";
    case "ProjectCollection":
      return "/finance/collections";
    case "hr_grievances":
    case "Grievance":
      return "/hrms/grievance";
    case "team_chat":
      return "/chat";
    case "Inbox":
      return "/inbox";
    case "Rules":
      return "/hrms/insights?view=policy";
    case "AttendanceRecord":
      return "/hrms/attendance/compliance";
    case "AttendanceRegularisation":
      return "/hrms/leave";
    case "OnboardingSubmission":
      return "/hrms/onboarding";
    case "PolicyDocument":
      return "/hrms/my-company-policies";
    case "RecruitmentCandidate":
      return id ? `/hrms/recruitment?candidate=${id}` : "/hrms/recruitment";
    case "RecruitmentRole":
      return id ? `/hrms/recruitment?role=${id}` : "/hrms/recruitment";
    // Requester-side notifications (JD asked of you, application to review).
    case "recruitment_role":
    case "recruitment_candidate":
      return "/hrms/recruitment-requests";
    case "Appraisal":
      // Your own review (self review, result) lives in My HR; a review waiting on you for someone else is in HR.
      return n.type === "appraisal_self" || n.type === "appraisal_done" ? "/hrms/my-performance" : "/hrms/performance";
    case "Induction":
      return n.type === "induction_started" ? "/hrms/my-induction" : "/hrms/induction";
    case "IssuedItem":
      return "/hrms/employee-records";
    case "EmployeeDocument":
      return "/hrms/my-documents";
    case "Training":
      return "/hrms/my-trainings";
    case "SalaryProposal":
      return "/hrms/salary-decisions";
    case "Asset":
      // The person it was given to sees it under their own assets; everyone else lands on the asset itself.
      return n.type === "asset_assigned" ? "/hrms/my-it-assets" : n.type === "asset_stock_low" ? "/hrms/asset-register" : `/hrms/asset-register?open=${id}`;
    case "ManpowerRequisition":
      return "/hrms/manpower";
    case "PasswordHelp":
      return "/hrms/access";
    case "ArrearRequest":
      return n.type === "arrear_head" || n.type === "arrear_hr" ? "/decisions" : "/hrms/my-arrear";
    case "LateStayGrace":
      return n.type === "late_stay_decided" ? "/hrms/my-late-stay" : "/hrms/late-stay";
    case "ExitCase":
      return "/hrms/exit/checklist";
    case "AssetAssignment":
      return "/hrms/it-assets";
    case "Reminder":
      return null;
    case "PmgProject":
      return `/pmg-projects`;
    case "PmgPremortem":
      return `/pmg-dashboard`;
    default:
      return null;
  }
}
