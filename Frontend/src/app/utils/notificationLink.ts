import { HrmsNotification } from "../services/hrmsApi";

// relatedEntityType -> the route that shows that entity. Kept in one place so
// the toaster, the panel and the desktop notification all deep-link the same.
export function notificationHref(n: Pick<HrmsNotification, "relatedEntityType" | "relatedEntityId">): string | null {
  const id = n.relatedEntityId ?? "";
  switch (n.relatedEntityType) {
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
      return "/hrms/performance";
    case "Induction":
      return "/hrms/induction";
    case "IssuedItem":
      return "/hrms/employee-records";
    case "Training":
      return "/hrms/my-trainings";
    case "SalaryProposal":
      return "/hrms/salary-decisions";
    case "ManpowerRequisition":
      return "/hrms/manpower";
    case "LateStayGrace":
      return "/hrms/late-stay";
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
