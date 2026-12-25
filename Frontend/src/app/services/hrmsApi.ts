/* src/app/services/hrmsApi.ts */
import { request, ApiResponse, API_BASE, refreshOnce } from "./apiClient";

export interface HrmsEmployee {
  EMPNO: string;
  name: string;
  photoDataUrl?: string | null;
  designation?: string | null;
  department?: string | null;
  dateOfJoining?: string | null;
  status?: "ACTIVE" | "ON_LEAVE" | "EXITED";
  employmentType?: "PERMANENT" | "PROBATION" | "INTERN" | "APPRENTICE" | "CONTRACT" | "FIXED_TERM" | "TRAINEE";
  workMode?: "OFFICE" | "ONSITE" | "REMOTE";
  employeeClass?: "OFFICE_STAFF" | "OPERATOR" | "HOUSEKEEPING" | string | null;
  customShiftStart?: string | null;
  customShiftEnd?: string | null;
  shiftPattern?: "SINGLE" | "DOUBLE" | string | null;
  presentEmail?: string | null;
  presentMobile?: string | null;
  reportingManagerId?: string | null;
  aadhaar?: string | null;
  panNo?: string | null;
  gender?: "MALE" | "FEMALE" | "OTHER" | null;
}

export interface SalaryStructure {
  id: string;
  employeeId: string;
  ctcAnnual: number;
  basicAnnual: number;
  hraAnnual: number;
  conveyanceAnnual: number;
  medicalAnnual: number;
  flexiAnnual: number;
  grossAnnual: number;
  ptAnnual: number;
  pfEmployeeAnnual: number;
  pfEmployerAnnual: number;
  gratuityAnnual: number;
  esiApplicable: boolean;
  esiEmployeeAnnual: number;
  esiEmployerAnnual: number;
  netAnnual: number;
  effectiveFrom: string;
  effectiveTo: string | null;
  revisionReason: string | null;
  createdBy: string | null;
}

export type NotificationCategory = "mentions" | "approvals" | "reminders" | "tasks" | "system";

export interface HrmsNotification {
  id: string;
  type: string;
  category: NotificationCategory;
  /** true when the panel can offer an inline Approve / Reject for this row. */
  quickDecidable?: boolean;
  title: string;
  body: string;
  severity: "info" | "warning" | "critical";
  requiresAction: boolean;
  relatedEntityType: string | null;
  relatedEntityId: string | null;
  createdAt: string;
  readAt: string | null;
  actionTakenAt: string | null;
}

export type LeaveType =
  | "CL"
  | "UNPAID"
  | "SL"
  | "EL"
  | "COMP_OFF"
  | "MATERNITY"
  | "PATERNITY"
  | "PMS"
  | "MISCARRIAGE"
  | "PROBATION"
  | "BIRTHDAY_BONUS"
  | "ANNIVERSARY_BONUS";

export const LEAVE_TYPE_LABELS: Record<LeaveType, string> = {
  CL: "Earned Leave",
  SL: "Sick Leave",
  EL: "Earned Leave",
  COMP_OFF: "Comp-Off",
  MATERNITY: "Maternity Leave",
  PATERNITY: "Paternity Leave",
  PMS: "Female PMS Leave",
  MISCARRIAGE: "Miscarriage Leave",
  PROBATION: "Probation Leave",
  BIRTHDAY_BONUS: "Birthday Bonus Leave",
  ANNIVERSARY_BONUS: "Anniversary Bonus Leave",
  UNPAID: "Unpaid Leave",
};

export interface LeaveBalance {
  id: string;
  employeeId: string;
  leaveType: LeaveType;
  accrued: number;
  used: number;
  pending: number;
  carriedForward: number;
  expiryDate: string | null;
}

export interface LeaveApplication {
  id: string;
  employeeId: string;
  leaveType: LeaveType;
  startDate: string;
  endDate: string;
  halfDay: boolean;
  reason: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";
  approvalRequestId: string | null;
  isPlannedOverride: boolean;
  compOffCreditId: string | null;
  appliedAt: string;
  decidedAt: string | null;
}

export interface CompOffCredit {
  id: string;
  employeeId: string;
  earnedDate: string;
  status: "PENDING_WORK_APPROVAL" | "CREDITED" | "USED" | "EXPIRED";
  expiryDate: string | null;
  workApprovalRequestId: string | null;
  usedInApplicationId: string | null;
}

export interface OrgLeaveOverviewRow {
  empNo: string;
  name: string;
  department: string | null;
  designation: string | null;
  balances: Record<string, number>;
  totalLeft: number;
  onLeaveToday: boolean;
  pendingApplications: number;
}

export interface LeaveSheetRow {
  empNo: string;
  name: string;
  department: string | null;
  joiningDate: string | null;
  workingYears: number | null;
  generated: number[];
  generatedTotal: number;
  utilised: number[];
  utilisedTotal: number;
  previousYearLabel: string;
  previousYear: number;
  thisYearLabel: string;
  thisYear: number;
  previousPlusThis: number;
  balance: number;
}

export interface LeaveSheet {
  fyStart: number;
  fyLabel: string;
  months: { year: number; month: number; label: string }[];
  rows: LeaveSheetRow[];
  totals: { generated: number[]; generatedTotal: number; utilised: number[]; utilisedTotal: number; balance: number };
}

export interface ArrearsMonth {
  year: number; month: number; opening: number; earned: number; manualCredit: number;
  absences: number; adjusted: number; closing: number;
}

export interface ArrearsRow extends ArrearsMonth {
  empNo: string;
  name: string;
  department: string | null;
  months: ArrearsMonth[];
}

export interface ArrearsResponse {
  success: boolean;
  month: number;
  year: number;
  financialYear: string;
  rows: ArrearsRow[];
  credits: { id: string; employeeId: string; workDate: string; days: number; note: string | null }[];
}

export interface PayslipMailItem {
  empNo: string; name: string; department: string; contractWorker: boolean;
  route: "INDIVIDUAL" | "DEPARTMENT" | "BLOCKED"; recipient: string | null; reason: string; alreadySent: boolean;
  reviewed: boolean; netPayable: number; paidDays: number;
}
export interface PayslipMailPlan {
  month: number; year: number; scope: string[];
  confirmation: { required: boolean; confirmed: boolean; confirmedBy: string | null; confirmedAt: string | null; confirmerEmpno: string };
  items: PayslipMailItem[];
  individual: PayslipMailItem[];
  departments: { department: string; email: string; items: PayslipMailItem[] }[];
  blocked: PayslipMailItem[];
  review: { done: number; total: number };
}

export interface OrgLeaveApplicationRow {
  id: string;
  empNo: string;
  employeeName: string;
  department: string | null;
  leaveType: LeaveType;
  startDate: string;
  endDate: string;
  halfDay: boolean;
  reason: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";
  stage: "MANAGER" | "HR" | "MANAGEMENT_OVERRIDE" | "DIRECTOR" | null;
  appliedAt: string;
}

export type PendingApprovalItem =
  | {
      approvalRequestId: string;
      entityType: "LEAVE_APPLICATION";
      canDecide?: boolean;
      applicantId: string;
      applicantName: string;
      stage: "MANAGER" | "HR" | "MANAGEMENT_OVERRIDE" | "DIRECTOR";
      createdAt: string;
      leaveApplication: LeaveApplication;
    }
  | {
      approvalRequestId: string;
      entityType: "COMP_OFF_WORK_REQUEST";
      applicantId: string;
      applicantName: string;
      stage: "MANAGER" | "HR" | "MANAGEMENT_OVERRIDE" | "DIRECTOR";
      createdAt: string;
      canDecide?: boolean;
      compOffCredit: CompOffCredit;
    };

export interface PolicyConfigRow {
  key: string;
  value: unknown;
  description: string | null;
  effectiveFrom: string;
  updatedBy: string | null;
  updatedAt: string;
}

export type HolidayType = "GOVT" | "OPTIONAL" | "COMPANY";

export interface Holiday {
  id: string;
  date: string;
  name: string;
  type: HolidayType;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  date: string;
  punchIn: string | null;
  punchOut: string | null;
  /** Second pair for full-day (day + night shift) workers. */
  punchIn2?: string | null;
  punchOut2?: string | null;
  /** "Device" or "Phone": where the punch was made. */
  inVia?: string | null;
  outVia?: string | null;
  /** Day, Night or Day + Night, from how the person punched that day. */
  shiftKind?: string | null;
  hoursWorked: number | null;
  isLate: boolean;
  isShortHours: boolean;
  isRedDay: boolean;
  penalty: "NONE" | "HALF_DAY" | "FULL_DAY";
}

export interface GraceWindow { policy: number; corrections: number; total: number; lateMinutes: number }
export interface ManagementInsights {
  asOf: string;
  headcount: { total: number; company: number; contractWorkers: number; byDepartment: { department: string; count: number }[] };
  attendanceToday: { present: number; late: number };
  attendanceThisMonth: { department: string; presentDays: number; lateDays: number; penalisedDays: number; lateRate: number; avgHours: number | null }[];

  lateTrend: { month: string; lateRate: number }[];
  payroll: { month: string; people: number; gross: number; net: number; lossOfPayDays: number; previousGross: number | null } | null;
  payrollTrend: { month: string; gross: number }[];
  grace: { thisMonth: GraceWindow; thisQuarter: GraceWindow; thisYear: GraceWindow; lastThreeYears: GraceWindow; byMonth: { month: string; policy: number; corrections: number }[] };
  defaulters: { empNo: string; name: string; department: string; lateMonth: number; late90: number; penalised90: number; corrections90: number }[];
  corrections: { id: string; empNo: string; name: string; department: string; date: string; status: string; reason: string; raisedBy: string; decidedBy: string | null; hrRemark: string | null }[];
  openIssues: { id: string; subject: string; category: string; status: string; raisedBy: string; department: string; ageDays: number; overdue: boolean }[];
  recruitment: {
    openRoles: number;
    funnel: { stage: string; count: number }[];
    roles: { id: string; title: string; department: string; headcount: number; status: string; daysOpen: number; candidates: number }[];
    stalled: { id: string; name: string; stage: string; role: string; idleDays: number }[];
  };
  documents: {
    required: string[]; peopleComplete: number; peopleTotal: number; percentComplete: number;
    missing: { empNo: string; name: string; department: string; missing: string[] }[];
    onboardingPending: { id: string; name: string; department: string; waitingDays: number }[];
  };
  performance: { period: string; reviewed: number; eligible: number; trend: { month: string; average: number | null; reviews: number }[]; byDepartment: { department: string; average: number | null; reviews: number }[] };
  waitingOnHr: { leaveRequests: number; attendanceCorrections: number; correctionsWithHr: number; onboardingForms: number; exitCases: number };
  contractors: { name: string; workers: number; manDays: number; otHours: number; billed: number }[];
}

export interface ManagementDeep {
  asOf: string;
  payMonths: { month: string; people: number; gross: number; net: number; deductions: number; employerCost: number; overtime: number; advances: number; lopAmount: number; lopDays: number }[];
  payroll: null | {
    month: string;
    byDepartment: { department: string; people: number; gross: number; net: number; avg: number; share: number; changePct: number | null }[];
    bands: { band: string; people: number }[];
    deductionsSplit: { name: string; value: number }[];
    staffOnRoll: number; paidThisRun: number; unpaidOnRoll: number; employerStatutory: number; annualRunRate: number;
  };
  corrections: { byMonth: { month: string; approved: number; rejected: number; open: number }[]; byDepartment: { department: string; count: number }[]; avgDecisionDays: number | null; approvalRate: number | null; oldestOpenDays: number; openNow: number };
  documents: { byType: { name: string; have: number; total: number }[]; byDepartment: { department: string; total: number; complete: number; percent: number }[] };
  recruitment: {
    conversion: { stage: string; reachedPct: number; reached: number }[];
    avgDaysOpen: number | null; avgDaysToFill: number | null; hiredLast90: number; offersWaiting: number; rejectedOrLeft: number; rolesWithNobody: number; openOver30: number;
    bySource: { name: string; value: number }[]; openPositionsByDepartment: { department: string; positions: number }[];
  };
  performance: {
    period: string; dimensions: { name: string; value: number | null }[]; distribution: { rating: number; count: number }[];
    coverage: { department: string; total: number; reviewed: number; percent: number }[];
  };
  contractors: {
    daysElapsed: number; daysInMonth: number;
    perContractor: { name: string; workers: number; manDays: number; billed: number; lastMonthBilled: number; projected: number; costPerManDay: number; otSharePct: number; daysPerWorker: number; otHours: number }[];
    trend: { month: string; billed: number }[];
  };
}

export interface PerformanceRow {
  empNo: string; name: string; department: string; designation: string;
  score: number | null; band: "Excellent" | "Good" | "Needs attention" | "Concern" | null;
  basis: "full" | "attendance only" | "too early" | "no punches";
  components: { attendance: number | null; punctuality: number | null; fullDays: number | null; review: number | null };
  facts: { present: number; absent: number; halfDays: number; leave: number; late: number; shortDays: number; reviews: number };
}
export interface ScoreFormulaPart { key: string; label: string; weight: number; how: string }

export interface DepartmentPerson { empNo: string; name: string; designation: string; daysPresent: number; lateDays: number; deductionDays: number; corrections: number; avgHours: number | null }
export interface EmployeeInsightDetail {
  score?: PerformanceRow | null;
  employee: { empNo: string; name: string; department: string; designation: string };
  lateDays: { date: string; punchIn: string | null; deduction: string }[];
  corrections: { date: string; status: string; reason: string; hrRemark: string | null }[];
  reviews: { period: string; quality: number; ownership: number; teamwork: number; initiative: number; comment: string | null }[];
}
export interface TeamReviewRow {
  EMPNO: string; name: string; designation: string | null; department: string | null;
  review: { quality: number; ownership: number; teamwork: number; initiative: number; comment: string | null } | null;
  computed?: PerformanceRow | null;
}

export interface HrDashOverview {
  success: boolean; asOf: string;
  people: { total: number; onLeaveToday: number; joinedThisMonth: number; exitsThisMonth: number; byDepartment: { department: string; n: number }[]; byType: { type: string; n: number }[] };
  today: { present: number; late: number; notPunchedYet: number; onLeave: number };
  waiting: { leave: number; regularisation: number; lateStay: number; requisitions: number; issues: number; overdueIssues: number };
  hiring: { openRoles: number; openPositions: number; vacanciesWaitingHr: number; candidatesByStage: { stage: string; n: number }[] };
  development: { planYear: string; trainings: number; trainingsDone: number; inductionsInProgress: number; appraisalCycle: string | null; appraisals: { status: string; n: number }[] };
  compliance: { replacementOverdue: number; nonComplianceDays30: number };
  upcoming: { probationEnding: number; birthdaysThisWeek: number };
}
export interface HrDashDetailRow { id: string; title: string; sub?: string; tag?: string; link?: string }
export interface HrDashDetail { success: boolean; title: string; note?: string; moduleLink?: { label: string; path: string }; rows: HrDashDetailRow[]; count: number }
export interface AccessModule { key: string; label: string; group: string; description: string; restricted?: boolean }
export interface AccessGrant { level: "view" | "edit"; scope: "ALL" | "BELOW" }
export type AccessGrantMap = Record<string, AccessGrant>;
/** What a person's own record holds per module: a grant, or "none" to take the module away. */
export type AccessOwnMap = Record<string, AccessGrant | "none">;
export interface AccessPack { key: string; label: string; description: string }
export interface AccessRegistry { modules: AccessModule[]; groups: string[]; roles: { key: string; label: string }[]; packs?: AccessPack[]; departments: string[] }
export interface AccessTemplates {
  roles: { key: string; label: string; customised: boolean; grants: AccessGrantMap }[];
  departments: { key: string; grants: AccessGrantMap }[];
}
export interface AccessUserRow { id: number; empNo: string; name: string; department: string | null; designation: string | null; role: string; packs?: string[]; hrDepartment: boolean; own: number; locked: boolean }
export interface AccessUserDetail {
  user: { id: number; empNo: string; name: string; department: string | null; designation: string | null; role: string; packs?: string[]; hrDepartment: boolean; locked: boolean };
  own: AccessOwnMap;
  effective: Record<string, AccessGrant & { source: string }>;
}
export interface AccessAuditRow { id: string; action: string; employeeName: string | null; targetEmpno: string | null; targetName: string | null; recordId: string | null; previousValue: unknown; newValue: unknown; createdAt: string }

export interface AttendanceRegularisation {
  id: string;
  employeeId: string;
  date: string;
  requestedPunchIn: string | null;
  requestedPunchOut: string | null;
  note: string;
  status: "PENDING" | "FORWARDED" | "APPROVED" | "REJECTED";
  approverEmpno: string | null;
  hodReason?: string | null;
  raisedBy?: string | null;
  decidedAt: string | null;
  decisionRemark: string | null;
  createdAt: string;
  employee?: { name: string; EMPNO: string; department: string | null };
}

export interface AttendanceSummary {
  month: string;
  totalDaysRecorded: number;
  redDays: number;
  halfDayPenalties: number;
  fullDayPenalties: number;
  totalHoursWorked: number;
}

export interface PolicyDocument {
  id: string;
  title: string;
  version: number;
  filename: string;
  downloadURL: string;
  contentHash: string;
  isActive: boolean;
  effectiveDate: string | null;
  uploadedBy: string | null;
  createdAt: string;
  /** Present on the HR "all documents" list: how many currently-active
   *  employees have signed this version, out of how many are required to. */
  signedCount?: number;
  totalRequired?: number;
}

export interface PolicyDocumentWithStatus extends PolicyDocument {
  acknowledged: boolean;
  acknowledgedAt: string | null;
}

export interface PolicyAcknowledgment {
  id: string;
  policyDocumentId: string;
  employeeId: string;
  contentHashAtAcceptance: string;
  signatureName: string | null;
  acknowledgedAt: string;
  ipAddress: string | null;
  userAgent: string | null;
}

export interface PolicyAcknowledgmentAuditRow extends PolicyAcknowledgment {
  employee: { name: string; department: string | null };
  policyDocument: { title: string; version: number; contentHash: string };
}

export type WorkMode = "OFFICE" | "ONSITE" | "REMOTE";
export const WORK_MODE_LABELS: Record<WorkMode, string> = { OFFICE: "Office", ONSITE: "Onsite", REMOTE: "Remote" };

export type SystemRole = "EMPLOYEE" | "HR" | "ADMIN" | "JUNIOR" | "TEAM_LEADER" | "SENIOR_MANAGER" | "MANAGEMENT" | "SYSTEM_ADMIN";
export const ROLE_LABELS: Record<SystemRole, string> = {
  EMPLOYEE: "Employee",
  HR: "Manager (HR)",
  ADMIN: "Admin",
  JUNIOR: "Junior",
  TEAM_LEADER: "Manager",
  SENIOR_MANAGER: "Senior",
  MANAGEMENT: "Senior (Management)",
  SYSTEM_ADMIN: "System Admin",
};

export type AttendanceSource = "manual" | "device" | "mixed";
export const ATTENDANCE_SOURCE_LABELS: Record<AttendanceSource, string> = {
  manual: "Manual",
  device: "Device",
  mixed: "Mixed",
};

export interface OrgAttendanceOverviewRow {
  empNo: string;
  name: string;
  department: string | null;
  designation: string | null;
  workMode: WorkMode;
  employmentType?: string;
  contractorId?: string | null;
  contractorName?: string | null;
  isContractor?: boolean;
  companyGroup?: string;
  role: SystemRole | null;
  punchInToday: string | null;
  inViaToday?: "Phone" | "Device" | null;
  outViaToday?: "Phone" | "Device" | null;
  /** Last day this person was punched in (YYYY-MM-DD), or null if never. */
  lastPunchDate?: string | null;
  punchOutToday: string | null;
  punchIn2Today?: string | null;
  punchOut2Today?: string | null;
  hoursWorkedToday?: number | null;
  /** "manual" | "device" | "mixed" | null - how today's punch was recorded. */
  attendanceSourceToday: AttendanceSource | null;
  isRedDayToday: boolean;
  /** True if punched in today after the shift start + grace window. */
  isLateToday: boolean;
  /** Minutes past the shift start time (not the grace deadline) - null when not late / not punched in. */
  lateMinutesToday: number | null;
  /** Signed minutes vs. shift start: negative = early, 0 = exact, positive = late. Null when not punched in. */
  minutesFromShiftStart: number | null;
  redDaysThisMonth: number;
  penaltiesThisMonth: number;
  lateDaysThisMonth: number;
  absentDaysThisMonth: number;
  complianceScore: number;
  targetDate?: string;
}

export type ReimbursementBillTo = "PROJECT" | "OFFICE" | "MISC";
export type ReimbursementExpenseCategory = "TRAVEL_CONVEYANCE" | "ACCOMMODATION_REFRESHMENT" | "OTHER";
export type ReimbursementStatus = "PENDING_APPROVAL" | "APPROVED" | "REJECTED";

export const REIMBURSEMENT_EXPENSE_CATEGORY_LABELS: Record<ReimbursementExpenseCategory, string> = {
  TRAVEL_CONVEYANCE: "Travel / Conveyance",
  ACCOMMODATION_REFRESHMENT: "Accommodation / Refreshment",
  OTHER: "Other",
};

export interface ReimbursementFile {
  id: string;
  name: string;
  url: string;
  kind: string;
}

export interface Reimbursement {
  id: string;
  employeeId: string;
  submittedByRole: string;
  billTo: ReimbursementBillTo;
  projectId: string | null;
  expenseCategory: ReimbursementExpenseCategory;
  description: string;
  amount: number;
  status: ReimbursementStatus;
  approverEmpno: string;
  employeeSignedAt: string | null;
  approverSignedAt: string | null;
  rejectReason: string | null;
  pdfUrl: string | null;
  createdAt: string;
  decidedAt: string | null;
  files: ReimbursementFile[];
  employee?: { name: string; department: string | null; designation?: string | null };
  approver?: { name: string; designation: string | null };
}

export interface SeniorManagementApprover {
  empNo: string;
  name: string;
  designation: string | null;
}

export interface ComplianceDetail {
  month: string;
  timeframe?: string;
  complianceScore: number;
  timeframeComplianceScore?: number;
  presentDays: number;
  lateDays: number;
  graceLateDays?: number;
  shortLeaveDays?: number;
  absentDays: number;
  redDays: number;
  halfDayPenalties: number;
  fullDayPenalties: number;
  todayPunchIn?: string | null;
  todayPunchOut?: string | null;
  todayHoursWorked?: number | null;
  heatStrip: {
    date: string;
    shiftReview?: "day" | "night" | null;
    reviewNote?: string | null;
    status: "FUTURE" | "WEEKEND" | "OFF_UNPAID" | "HOLIDAY" | "ON_LEAVE" | "ON_LEAVE_UNPAID" | "ABSENT" | "LATE" | "GRACE_LATE" | "SHORT_LEAVE" | "NO_PUNCH_OUT" | "PRESENT";
    punchIn?: string | null;
    punchOut?: string | null;
    inVia?: "Phone" | "Device" | null;
    outVia?: "Phone" | "Device" | null;
    hoursWorked?: number | null;
    isLate?: boolean;
    penalty?: string;
  }[];
  barCounts: { present: number; late: number; absent: number };
  trend: { month: string; score: number }[];
}

export interface ExportAttendanceRecord {
  employeeId: string;
  employeeName: string;
  department: string;
  company: string;
  employmentType: string;
  date: string;
  rawDate: string;
  dayOfWeek: string;
  punchIn: string | null;
  punchOut: string | null;
  punchIn2?: string | null;
  punchOut2?: string | null;
  hoursWorked: number | null;
  overtimeHours: number;
  isLate: boolean;
  isShortHours: boolean;
  isRedDay: boolean;
  penalty: string;
  status: string;
  shiftName: string;
}

export interface OrgDashboardStats {
  total: number;
  present: number;
  absent: number;
  onLeave: number;
  lateArrivals: number;
  earlyOut: number;
  lateComers: { empNo: string; name: string; count: number }[];
  headcountByGender: { MALE: number; FEMALE: number; OTHER: number; UNSPECIFIED: number };
  absentToday: { empNo: string; name: string; department: string | null }[];
}

export type EmployeeDocumentType =
  | "ID_PROOF"
  | "ADDRESS_PROOF"
  | "EDUCATIONAL_CERTIFICATE"
  | "EXPERIENCE_LETTER"
  | "PAN_CARD"
  | "AADHAAR_CARD"
  | "PASSPORT"
  | "BANK_DOCUMENT"
  | "OFFER_LETTER"
  | "APPOINTMENT_LETTER"
  | "OTHER";

export const DOCUMENT_TYPE_LABELS: Record<EmployeeDocumentType, string> = {
  ID_PROOF: "ID Proof",
  ADDRESS_PROOF: "Address Proof",
  EDUCATIONAL_CERTIFICATE: "Educational Certificate",
  EXPERIENCE_LETTER: "Experience Letter",
  PAN_CARD: "PAN Card",
  AADHAAR_CARD: "Aadhaar Card",
  PASSPORT: "Passport",
  BANK_DOCUMENT: "Bank Document",
  OFFER_LETTER: "Offer Letter",
  APPOINTMENT_LETTER: "Appointment / Contract Letter",
  OTHER: "Other",
};

export type DocumentClassification = "COMPANY" | "PERSONAL";

export interface EmployeeDocument {
  id: string;
  employeeId: string;
  documentType: EmployeeDocumentType;
  filename: string;
  downloadURL: string;
  size: number;
  mimeType: string;
  uploadedBy: string | null;
  createdAt: string;
  classification: DocumentClassification | null;
  reason: string | null;
  sourceHrDocumentId: string | null;
  verification?: "VERIFIED" | "REJECTED" | null;
  verifyNote?: string | null;
  employee?: { name: string; department: string | null };
}

export interface HrDocument {
  id: string;
  filename: string;
  downloadURL: string;
  size: number;
  mimeType: string;
  documentType: EmployeeDocumentType;
  assignedToAll: boolean;
  assignedTo: string[];
  uploadedBy: string | null;
  createdAt: string;
}

export interface HrDocumentDetail extends HrDocument {
  assignedEmployees: { EMPNO: string; name: string }[] | null;
  assignedCount: number;
}

async function uploadDocumentRequest(url: string, file: File, documentType: EmployeeDocumentType, reason?: string): Promise<ApiResponse<EmployeeDocument>> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("documentType", documentType);
  if (reason) formData.append("reason", reason);

  const getHeaders = () => {
    const headers: Record<string, string> = {};
    const token = typeof localStorage !== 'undefined' ? (localStorage.getItem("token") || localStorage.getItem("access_token")) : null;
    if (token) headers["Authorization"] = `Bearer ${token}`;
    return headers;
  };

  let response = await fetch(`${API_BASE}${url}`, {
    method: "POST",
    body: formData,
    credentials: "same-origin",
    headers: getHeaders(),
  });

  if (response.status === 401) {
    const ok = await refreshOnce();
    if (ok) {
      response = await fetch(`${API_BASE}${url}`, {
        method: "POST",
        body: formData,
        credentials: "same-origin",
        headers: getHeaders(),
      });
    }
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data?.message ?? data?.error ?? `Upload failed (${response.status})`);
  }
  return data as ApiResponse<EmployeeDocument>;
}

export type GrievanceStatus = "OPEN" | "ASSIGNED" | "IN_PROGRESS" | "RESOLVED" | "CLOSED";

export interface Grievance {
  id: string;
  employeeId: string;
  subject: string;
  description: string;
  status: GrievanceStatus;
  category: string | null;
  attachmentUrls: string[];
  resolution: string | null;
  slaDeadline: string;
  createdAt: string;
  resolvedAt: string | null;
  assigneeEmpno: string | null;
  employee?: { name: string; EMPNO: string };
  assignee?: { name: string; EMPNO: string } | null;
}

export interface AdvanceAccount { given: number; repaid: number; left: number; history: { date: string; kind: "GIVEN" | "REPAID"; amount: number; note: string }[] }

export interface EmiPlan { id: string; employeeId: string; lender: string; loanRef: string | null; monthlyAmount: number; startMonth: string; installments: number | null; active: boolean; note: string | null; dueThisMonth?: number }
export interface MyAdvanceEmi {
  month: string; closed: boolean; dayRate: number; showAdvance: boolean; showEmi: boolean;
  advance: AdvanceAccount & { salaryThisMonth: number };
  balances: { leaveDays: number; arrearDays: number };
  emi: { plans: EmiPlan[]; paid: number; thisMonth: number };
  choices: { kind: "SALARY" | "LEAVE" | "ARREAR"; amount: number; dayRate: number; at: string }[];
}
export interface DsiPost { category: string | null; imageCount: number; id: string; employeeId: string; name: string; title: string; problem: string; improvement: string; beforeImages: string[]; afterImages: string[]; createdAt: string; editedAt: string | null; canEdit: boolean; editableUntil: string }
export interface DsiInput { category: string; title: string; problem: string; improvement: string; beforeImages: string[]; afterImages: string[] }
export interface FeatureNotice { id: string; title: string; body: string; steps: string[] }

export interface AdvanceDeductionRow {
  left?: number;
  given?: number;
  repaid?: number;
  deductAmount?: number;
  empNo: string;
  name: string;
  department: string;
  designation: string;
  employeeClass: string;
  amount: number;
  note: string;
  showOnPayslip?: boolean;
  deductFromPayslip?: boolean;
}

export const hrmsApi = {
  // ── Grievance / Issue Management (HRMS spec 5.14 / 6.6) ──────────
  submitGrievance: (subject: string, description: string, opts?: { category?: string; attachmentUrls?: string[]; anonymous?: boolean }) =>
    request<ApiResponse<Grievance>>(`/grievances`, {
      method: "POST",
      body: JSON.stringify({ subject, description, category: opts?.category, attachmentUrls: opts?.attachmentUrls, anonymous: opts?.anonymous }),
    }),

  listMyGrievances: () => request<ApiResponse<Grievance[]>>(`/grievances/my-grievances`),

  listAllGrievances: (status?: GrievanceStatus) =>
    request<ApiResponse<Grievance[]>>(`/grievances${status ? `?status=${status}` : ""}`),

  listGrievancesAssignedToMe: () => request<ApiResponse<Grievance[]>>(`/grievances/assigned-to-me`),

  assignGrievance: (id: string, assigneeEmpno: string) =>
    request<ApiResponse<Grievance>>(`/grievances/${encodeURIComponent(id)}/assign`, { method: "PATCH", body: JSON.stringify({ assigneeEmpno }) }),

  updateGrievanceStatus: (id: string, status: GrievanceStatus, resolution?: string) =>
    request<ApiResponse<Grievance>>(`/grievances/${encodeURIComponent(id)}/status`, { method: "PATCH", body: JSON.stringify({ status, resolution }) }),

  // ── Document Center (HRMS spec 5.12 / 6.5) ───────────────────────
  uploadMyDocument: (file: File, documentType: EmployeeDocumentType, reason?: string) =>
    uploadDocumentRequest(`/documents/upload`, file, documentType, reason),

  listMyDocuments: () => request<ApiResponse<EmployeeDocument[]>>(`/documents/my-documents`),

  uploadDocumentForEmployee: (empNo: string, file: File, documentType: EmployeeDocumentType, reason?: string) =>
    uploadDocumentRequest(`/employee/${encodeURIComponent(empNo)}/documents/upload`, file, documentType, reason),

  listDocumentsForEmployee: (empNo: string) =>
    request<ApiResponse<EmployeeDocument[]>>(`/employee/${encodeURIComponent(empNo)}/documents`),

  deleteDocument: (id: string) => request<ApiResponse>(`/documents/${encodeURIComponent(id)}`, { method: "DELETE" }),

  listAllDocuments: () => request<ApiResponse<EmployeeDocument[]>>(`/documents/all`),

  classifyDocument: (id: string, classification: DocumentClassification) =>
    request<ApiResponse<EmployeeDocument>>(`/documents/${encodeURIComponent(id)}/classify`, { method: "PATCH", body: JSON.stringify({ classification }) }),

  // F6: HR uploads once, assigns to specific empnos or everyone.
  uploadHrDocument: async (params: { file: File; documentType: EmployeeDocumentType; assignedToAll: boolean; assignedTo: string[] }): Promise<ApiResponse<HrDocument>> => {
    const form = new FormData();
    form.append("file", params.file);
    form.append("documentType", params.documentType);
    form.append("assignedToAll", String(params.assignedToAll));
    if (!params.assignedToAll) form.append("assignedTo", JSON.stringify(params.assignedTo));
    const res = await fetch(`${API_BASE}/hr-documents/upload`, { method: "POST", body: form, credentials: "same-origin" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.message ?? data?.error ?? `Upload failed (${res.status})`);
    return data as ApiResponse<HrDocument>;
  },

  listHrDocuments: () => request<ApiResponse<HrDocument[]>>(`/hr-documents`),

  getHrDocumentDetail: (id: string) => request<ApiResponse<HrDocumentDetail>>(`/hr-documents/${encodeURIComponent(id)}`),

  deleteHrDocument: (id: string) => request<ApiResponse>(`/hr-documents/${encodeURIComponent(id)}`, { method: "DELETE" }),

  // ── Attendance (HRMS spec 5.9-5.11 / 6.4) ────────────────────────
  punchIn: () => request<ApiResponse<AttendanceRecord>>(`/attendance/punch-in`, { method: "POST" }),

  punchOut: () => request<ApiResponse<AttendanceRecord>>(`/attendance/punch-out`, { method: "POST" }),

  listMyAttendance: (month?: string) =>
    request<ApiResponse<AttendanceRecord[]>>(`/attendance/my-records${month ? `?month=${encodeURIComponent(month)}` : ""}`),

  getMyAttendanceSummary: (month: string) =>
    request<ApiResponse<AttendanceSummary>>(`/attendance/my-summary?month=${encodeURIComponent(month)}`),

  listAttendanceForEmployee: (empNo: string, opts?: { month?: string; from?: string; to?: string }) => {
    const params = new URLSearchParams();
    if (opts?.from && opts?.to) {
      params.set("from", opts.from);
      params.set("to", opts.to);
    } else if (opts?.month) {
      params.set("month", opts.month);
    }
    const qs = params.toString();
    return request<ApiResponse<AttendanceRecord[]>>(`/employee/${encodeURIComponent(empNo)}/attendance${qs ? `?${qs}` : ""}`);
  },

  getAttendanceSummaryForEmployee: (empNo: string, month: string) =>
    request<ApiResponse<AttendanceSummary>>(`/employee/${encodeURIComponent(empNo)}/attendance-summary?month=${encodeURIComponent(month)}`),

  getOrgAttendanceOverview: (date?: string) =>
    request<ApiResponse<OrgAttendanceOverviewRow[]>>(`/attendance/org-overview${date ? `?date=${encodeURIComponent(date)}` : ""}`),
  getOrgDashboardStats: () => request<ApiResponse<OrgDashboardStats>>(`/attendance/org-dashboard`),

  exportAttendanceRecords: (params: { from: string; to: string; companies?: string[]; employeeId?: string }) => {
    const q = new URLSearchParams();
    q.append("from", params.from);
    q.append("to", params.to);
    if (params.companies && params.companies.length > 0) q.append("companies", params.companies.join(","));
    if (params.employeeId) q.append("employeeId", params.employeeId);
    return request<ApiResponse<ExportAttendanceRecord[]>>(`/attendance/export?${q.toString()}`);
  },

  // Monthly register (HR sheet): P / A / HA / WO / PH / LV per day plus totals.
  getMonthlyRegister: (month: string, opts: { companies?: string[]; department?: string } = {}) => {
    const q = new URLSearchParams({ month });
    if (opts.companies?.length) q.append("companies", opts.companies.join(","));
    if (opts.department) q.append("department", opts.department);
    return request<ApiResponse<AttendanceRegister>>(`/attendance/register?${q.toString()}`);
  },
  getEmployeeRegister: (empNo: string, month: string) =>
    request<ApiResponse<AttendanceRegister>>(`/employee/${encodeURIComponent(empNo)}/attendance/register?month=${encodeURIComponent(month)}`),
  /** Master export: the whole month for everyone you may see, as the HR sheet in Excel. */
  downloadMasterRegister: (month: string, opts: { companies?: string[]; department?: string } = {}) => {
    const q = new URLSearchParams({ month });
    if (opts.companies?.length) q.append("companies", opts.companies.join(","));
    if (opts.department) q.append("department", opts.department);
    return downloadAuthedFile(`/attendance/register/export?${q.toString()}`, `Attendance_${month}.xlsx`);
  },
  /** Salary advances recovered in one month (HR only). */
  getAdvanceAccount: (empNo: string) => request<ApiResponse<AdvanceAccount>>(`/payroll/advances/account/${encodeURIComponent(empNo)}`),
  getMyAdvanceEmi: () => request<ApiResponse<MyAdvanceEmi | null>>(`/my-advance-emi`),
  chooseAdvanceRepayment: (kind: "SALARY" | "LEAVE" | "ARREAR", value: number) =>
    request<ApiResponse<MyAdvanceEmi>>(`/my-advance-emi/choose`, { method: "POST", body: JSON.stringify({ kind, value }) }),
  listDsi: (o: { mine?: boolean; before?: string; slim?: boolean; limit?: number; id?: string } = {}) => {
    const q = new URLSearchParams(); if (o.mine) q.set("mine", "1"); if (o.before) q.set("before", o.before); if (o.slim) q.set("slim", "1"); if (o.limit) q.set("limit", String(o.limit)); if (o.id) q.set("id", o.id);
    return request<ApiResponse<DsiPost[]> & { canSeeSummary?: boolean }>(`/dsi?${q.toString()}`);
  },
  postDsi: (b: DsiInput) => request<ApiResponse<DsiPost>>(`/dsi`, { method: "POST", body: JSON.stringify(b) }),
  editDsi: (id: string, b: DsiInput) => request<ApiResponse<DsiPost>>(`/dsi/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify(b) }),
  dsiSummary: () => request<ApiResponse<{ empNo: string; name: string; total: number; last90: number; lastAt: string }[]>>(`/dsi/summary`),
  getMyFeatures: () => request<ApiResponse<{ advanceTab: boolean; whatsNew: FeatureNotice[] }>>(`/my-features`),
  markFeatureSeen: (id: string) => request<ApiResponse<unknown>>(`/my-features/seen`, { method: "POST", body: JSON.stringify({ id }) }),
  listEmiPlans: () => request<ApiResponse<EmiPlan[]>>(`/payroll/emi-plans`),
  saveEmiPlan: (body: Partial<EmiPlan> & { employeeId: string }) =>
    request<ApiResponse<EmiPlan>>(body.id ? `/payroll/emi-plans/${encodeURIComponent(body.id)}` : `/payroll/emi-plans`, { method: body.id ? "PUT" : "POST", body: JSON.stringify(body) }),
  getMyAdvanceAccount: () => request<ApiResponse<AdvanceAccount>>(`/my-advance`),
  addAdvanceRepayment: (empNo: string, body: { amount: number; paidOn: string; note?: string }) =>
    request<ApiResponse<AdvanceAccount>>(`/payroll/advances/account/${encodeURIComponent(empNo)}`, { method: "POST", body: JSON.stringify(body) }),
  getAdvanceDeductions: (month: string) =>
    request<ApiResponse<AdvanceDeductionRow[]>>(`/payroll/advances?month=${encodeURIComponent(month)}`),
  saveAdvanceDeductions: (month: string, items: Array<{ empNo: string; amount: number; note?: string; showOnPayslip?: boolean; deductFromPayslip?: boolean; deductAmount?: number }>) =>
    request<ApiResponse<{ saved: number }>>(`/payroll/advances`, { method: "PUT", body: JSON.stringify({ month, items }) }),
  /** One Excel file for the month's payroll: register, leave and arrears, punch record, OT and advance, payroll. */
  downloadPayrollWorkbook: (month: string) =>
    downloadAuthedFile(`/payslips/workbook?month=${month}`, `Payroll_${month}.xlsx`),
  /** One Excel file for the chosen companies and month: register, punch records and overtime sheets. */
  downloadAttendanceWorkbook: (month: string, companies: string[]) => {
    const q = new URLSearchParams({ month, companies: companies.join(",") });
    return downloadAuthedFile(`/attendance/workbook/export?${q.toString()}`, `Attendance_${month}.xlsx`);
  },
  /** Individual export: one employee's month in the same layout. */
  downloadEmployeeRegister: (empNo: string, month: string) =>
    downloadAuthedFile(`/employee/${encodeURIComponent(empNo)}/attendance/register/export?month=${encodeURIComponent(month)}`, `${empNo}_Attendance_${month}.xlsx`),

  // #7b: attendance regularisation - correct a working day's punch in/out.
  createRegularisation: (input: { date: string; requestedPunchIn?: string | null; requestedPunchOut?: string | null; clearPunchIn?: boolean; clearPunchOut?: boolean; note: string }) =>
    request<ApiResponse<AttendanceRegularisation>>(`/attendance/regularisations`, { method: "POST", body: JSON.stringify(input) }),
  listMyRegularisations: () =>
    request<ApiResponse<AttendanceRegularisation[]>>(`/attendance/regularisations/mine`),
  listPendingRegularisations: () =>
    request<ApiResponse<AttendanceRegularisation[]>>(`/attendance/regularisations/pending`),
  editRegularisation: (id: string, punchIn: string, punchOut: string) =>
    request<ApiResponse<AttendanceRegularisation>>(`/attendance/regularisations/${encodeURIComponent(id)}/times`, { method: "PATCH", body: JSON.stringify({ punchIn, punchOut }) }),
  decideRegularisation: (id: string, decision: "APPROVED" | "REJECTED", remark?: string) =>
    request<ApiResponse<AttendanceRegularisation>>(`/attendance/regularisations/${encodeURIComponent(id)}/decide`, {
      method: "PATCH",
      body: JSON.stringify({ decision, remark }),
    }),
  raiseTeamRegularisation: (empNo: string, input: { date: string; requestedPunchIn?: string | null; requestedPunchOut?: string | null; clearPunchIn?: boolean; clearPunchOut?: boolean; note: string }) =>
    request<ApiResponse<AttendanceRegularisation>>(`/attendance/team/${encodeURIComponent(empNo)}/regularisation`, { method: "POST", body: JSON.stringify(input) }),
  getManagementInsights: () =>
    request<ApiResponse<ManagementInsights>>(`/insights/management`),
  getManagementDeep: () =>
    request<ApiResponse<ManagementDeep>>(`/insights/management/deep`),
  getDepartmentInsight: (name: string) =>
    request<ApiResponse<DepartmentPerson[]>>(`/insights/department/${encodeURIComponent(name)}`),
  getEmployeeInsight: (empNo: string) =>
    request<ApiResponse<EmployeeInsightDetail>>(`/insights/employee/${encodeURIComponent(empNo)}`),
  listReminderRecipients: () =>
    request<ApiResponse<{ empNo: string; name: string; department: string; role: string }[]>>(`/insights/recipients`),
  sendReminder: (input: { toEmpno: string; subject?: string; message: string }) =>
    request<ApiResponse<unknown> & { message?: string }>(`/insights/nudge`, { method: "POST", body: JSON.stringify(input) }),
  actOnIssue: (id: string, status: "IN_PROGRESS" | "RESOLVED", remark: string) =>
    request<ApiResponse<unknown> & { message?: string }>(`/insights/issues/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify({ status, remark }) }),
  getPerformanceScores: (period?: string) =>
    request<ApiResponse<PerformanceRow[]> & { period: string; formula: ScoreFormulaPart[] }>(`/insights/performance${period ? `?period=${period}` : ""}`),
  getMyPerformance: () =>
    request<ApiResponse<PerformanceRow | null> & { period: string; formula: ScoreFormulaPart[] }>(`/performance/my`),
  listTeamReviews: (period?: string) =>
    request<ApiResponse<TeamReviewRow[]> & { period: string ; formula?: ScoreFormulaPart[] }>(`/performance/team${period ? `?period=${period}` : ""}`),
  saveReview: (input: { employeeId: string; period?: string; quality: number; ownership: number; teamwork: number; initiative: number; comment?: string; discipline?: number; behaviour?: number; target?: string; targetResult?: string; achieved?: string }) =>
    request<ApiResponse<unknown>>(`/performance/reviews`, { method: "POST", body: JSON.stringify(input) }),
  hrDashboardOverview: () => request<HrDashOverview>(`/hr-dashboard/overview`),
  hrDashboardDetail: (kind: string, value?: string) =>
    request<HrDashDetail>(`/hr-dashboard/detail?kind=${encodeURIComponent(kind)}${value ? `&value=${encodeURIComponent(value)}` : ""}`),
  accessRegistry: () => request<{ success: boolean } & AccessRegistry>(`/access/registry`),
  accessTemplates: () => request<{ success: boolean } & AccessTemplates>(`/access/templates`),
  saveAccessTemplate: (kind: "ROLE" | "DEPARTMENT", key: string, grants: AccessGrantMap) =>
    request<{ success: boolean }>(`/access/templates/${kind}/${encodeURIComponent(key)}`, { method: "PUT", body: JSON.stringify({ grants }) }),
  resetAccessTemplate: (kind: "ROLE" | "DEPARTMENT", key: string) =>
    request<{ success: boolean }>(`/access/templates/${kind}/${encodeURIComponent(key)}`, { method: "DELETE" }),
  searchAccessUsers: (q: string) => request<{ success: boolean; data: AccessUserRow[] }>(`/access/users?q=${encodeURIComponent(q)}`),
  accessUser: (id: number) => request<{ success: boolean } & AccessUserDetail>(`/access/users/${id}`),
  saveAccessUser: (id: number, body: { grants?: AccessOwnMap; role?: string; packs?: string[]; hrDepartment?: boolean }) =>
    request<{ success: boolean; message?: string }>(`/access/users/${id}`, { method: "PUT", body: JSON.stringify(body) }),
  accessAudit: () => request<{ success: boolean; data: AccessAuditRow[] }>(`/access/audit`),
  listUndoableCorrections: (empNo: string) =>
    request<ApiResponse<{ id: string; date: string; requestedPunchIn: string | null; requestedPunchOut: string | null; note: string; decidedAt: string | null }[]>>(`/employee/${encodeURIComponent(empNo)}/attendance/corrections`),
  undoCorrection: (id: string, reason: string) =>
    request<ApiResponse>(`/attendance/regularisations/${encodeURIComponent(id)}/reverse`, { method: "POST", body: JSON.stringify({ reason }) }),
  createHrRegularisation: (empNo: string, input: { date: string; requestedPunchIn?: string | null; requestedPunchOut?: string | null; clearPunchIn?: boolean; clearPunchOut?: boolean; note: string }) =>
    request<ApiResponse<AttendanceRegularisation>>(`/employee/${encodeURIComponent(empNo)}/attendance/regularise`, { method: "POST", body: JSON.stringify(input) }),

  confirmShiftKind: (empNo: string, input: { date: string; to?: string; kind: "DAY" | "NIGHT"; reason: string }) =>
    request<ApiResponse<{ days: number; shift: string }>>(`/employee/${encodeURIComponent(empNo)}/attendance/confirm-shift`, { method: "POST", body: JSON.stringify(input) }),

  getEmployeeComplianceDetail: (empNo: string, month?: string, timeframe?: string) => {
    const params = new URLSearchParams();
    if (month) params.append("month", month);
    if (timeframe) params.append("timeframe", timeframe);
    const qs = params.toString();
    return request<ApiResponse<ComplianceDetail>>(`/employee/${encodeURIComponent(empNo)}/attendance-compliance${qs ? `?${qs}` : ""}`);
  },

  // ── Company Policies (tamper-evident acknowledgment) ─────────────
  listPolicyDocuments: () => request<ApiResponse<PolicyDocument[]>>(`/policy-documents`),

  listAllPolicyDocuments: () => request<ApiResponse<PolicyDocument[]>>(`/policy-documents/all`),

  getMyPolicyStatus: () => request<ApiResponse<PolicyDocumentWithStatus[]>>(`/policy-documents/my-status`),

  acknowledgePolicyDocument: (id: string, signatureName: string) =>
    request<ApiResponse<PolicyAcknowledgment>>(`/policy-documents/${encodeURIComponent(id)}/acknowledge`, {
      method: "POST",
      body: JSON.stringify({ signatureName }),
    }),

  setPolicyDocumentActive: (id: string, isActive: boolean) =>
    request<ApiResponse<PolicyDocument>>(`/policy-documents/${encodeURIComponent(id)}/active`, {
      method: "PATCH",
      body: JSON.stringify({ isActive }),
    }),

  uploadPolicyDocument: async (title: string, file: File, effectiveDate?: string): Promise<ApiResponse<PolicyDocument>> => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("title", title);
    if (effectiveDate) formData.append("effectiveDate", effectiveDate);
    const response = await fetch(`${API_BASE}/policy-documents/upload`, { method: "POST", body: formData, credentials: "same-origin" });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data?.message ?? `Upload failed (${response.status})`);
    return data as ApiResponse<PolicyDocument>;
  },

  getPolicyAcknowledgmentAudit: () => request<ApiResponse<PolicyAcknowledgmentAuditRow[]>>(`/policy-documents/audit`),

  remindPolicyDocument: (id: string) =>
    request<ApiResponse<{ unsignedCount: number; remindedNow: number }>>(`/policy-documents/${encodeURIComponent(id)}/remind`, {
      method: "POST",
    }),

  // ── Policy Configuration (HRMS spec Section 2 / 5.17) ────────────
  listPolicyConfig: () => request<ApiResponse<PolicyConfigRow[]>>(`/policy-config`),

  updatePolicyConfig: (key: string, value: unknown) =>
    request<ApiResponse>(`/policy-config/${encodeURIComponent(key)}`, { method: "PUT", body: JSON.stringify({ value }) }),

  // One Save for the whole Policy Configuration screen. Returns per-setting errors when something is not valid.
  savePolicyChanges: async (changes: { key: string; value: unknown; label?: string }[], applies?: { effectiveFrom: string; includeConfirmed?: boolean }) => {
    const r = await fetch(`${API_BASE}/policy-config`, {
      method: "PUT", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ changes, ...applies }),
    });
    const j = await r.json().catch(() => ({}));
    return {
      ok: r.ok, saved: j.saved as number | undefined, message: j.message as string | undefined, errors: (j.errors ?? {}) as Record<string, string>,
      /** "EFFECTIVE_FROM_REQUIRED": pay or attendance settings changed, so the screen must ask from which date they apply. */
      code: j.code as string | undefined,
      effects: j.effects as { months: { month: number; year: number }[]; skipped: { month: number; year: number }[] } | undefined,
    };
  },
  getMailStatus: () => request<{ success: boolean; configured: boolean; provider: string; hrSender: string | null; message: string }>(`/policy-config/mail-status`),
  // Senior management only.
  getPolicyChanges: () => request<{ success: boolean; batches: { batchId: string; changedAt: string; changedBy: string | null; changes: { key: string; label: string | null; previous: unknown; next: unknown }[] }[] }>(`/insights/policy-changes`),

  // ── Holiday calendar (F10/F3.6) ──────────────────────────────────
  listHolidays: (year?: number) =>
    request<ApiResponse<Holiday[]>>(`/holidays${year ? `?year=${year}` : ""}`),

  createHoliday: (data: { date: string; name: string; type: HolidayType }) =>
    request<ApiResponse<Holiday>>(`/holidays`, { method: "POST", body: JSON.stringify(data) }),

  deleteHoliday: (id: string) =>
    request<ApiResponse>(`/holidays/${id}`, { method: "DELETE" }),

  listEmployees: (params: { search?: string; limit?: number; offset?: number; status?: string; level?: "MANAGER" | "SENIOR"; group?: "staff" | "senior" } = {}) => {
    const qs = new URLSearchParams();
    if (params.group) qs.set("group", params.group);
    if (params.level) qs.set("level", params.level);
    if (params.search) qs.set("search", params.search);
    if (params.limit) qs.set("limit", String(params.limit));
    if (params.offset) qs.set("offset", String(params.offset));
    if (params.status) qs.set("status", params.status);
    const query = qs.toString() ? `?${qs.toString()}` : "";
    return request<ApiResponse<HrmsEmployee[]>>(`/employees${query}`);
  },

  getEmployee: (empNo: string) => request<HrmsEmployee>(`/employee/${encodeURIComponent(empNo)}`),

  revealPii: (empNo: string, field: "aadhaar" | "panNo") =>
    request<{ field: string; value: string | null }>(`/employee/${encodeURIComponent(empNo)}/reveal-pii`, {
      method: "POST",
      body: JSON.stringify({ field }),
    }),

  /** HR: a new login's first password, emailed straight to them - HR never
   *  sees the password itself. */
  sendLoginDetails: (empNo: string) =>
    request<ApiResponse<{ emailed: boolean }>>(`/employee/${encodeURIComponent(empNo)}/send-login-details`, {
      method: "POST",
    }),

  getSalaryStructure: (empNo: string, history = false) =>
    request<{ success: boolean; data: SalaryStructure | SalaryStructure[] }>(
      `/employee/${encodeURIComponent(empNo)}/salary-structure${history ? "?history=true" : ""}`
    ),

  reviseSalaryStructure: (empNo: string, ctcAnnual: number, reason?: string) =>
    request<{ success: boolean; data: SalaryStructure }>(`/employee/${encodeURIComponent(empNo)}/salary-structure`, {
      method: "POST",
      body: JSON.stringify({ ctcAnnual, reason }),
    }),

  listNotifications: (opts: { unreadOnly?: boolean; category?: NotificationCategory; limit?: number } | boolean = {}) => {
    const o = typeof opts === "boolean" ? { unreadOnly: opts } : opts;
    const qs = new URLSearchParams();
    if (o.unreadOnly) qs.set("unreadOnly", "true");
    if (o.category) qs.set("category", o.category);
    if (o.limit) qs.set("limit", String(o.limit));
    return request<ApiResponse<HrmsNotification[]>>(`/notifications${qs.toString() ? `?${qs}` : ""}`);
  },

  unreadCount: () =>
    request<{ success: boolean; count: number; byCategory: Record<NotificationCategory, number> }>(
      `/notifications/unread-count`,
    ),

  markNotificationRead: (id: string, read = true) =>
    request<ApiResponse>(`/notifications/${id}/read`, { method: "PATCH", body: JSON.stringify({ read }) }),

  markAllNotificationsRead: (category?: NotificationCategory) =>
    request<{ success: boolean; count: number }>(`/notifications/read-all`, {
      method: "POST",
      body: JSON.stringify(category ? { category } : {}),
    }),

  markNotificationActionTaken: (id: string) =>
    request<ApiResponse>(`/notifications/${id}/action-taken`, { method: "PATCH" }),

  deleteNotification: (id: string) =>
    request<ApiResponse>(`/notifications/${id}`, { method: "DELETE" }),

  quickDecideNotification: (id: string, decision: "APPROVED" | "REJECTED", remark: string) =>
    request<ApiResponse>(`/notifications/${id}/quick-decide`, { method: "PATCH", body: JSON.stringify({ decision, remark }) }),

  // ── Leave (HRMS spec 5.7 / 6.7) ──────────────────────────────────
  getMyLeaveBalances: () => request<ApiResponse<LeaveBalance[]>>(`/leave/my-balance`),

  listMyLeaveApplications: () => request<ApiResponse<LeaveApplication[]>>(`/leave/my-applications`),

  applyForLeave: (params: { leaveType: LeaveType; startDate: string; endDate: string; halfDay: boolean; halfDaySession?: "FIRST" | "SECOND"; reason?: string; compOffCreditId?: string }) =>
    request<ApiResponse<LeaveApplication>>(`/leave/apply`, { method: "POST", body: JSON.stringify(params) }),

  decideLeaveApplication: (id: string, decision: "APPROVED" | "REJECTED", reason?: string) =>
    request<ApiResponse>(`/leave/${encodeURIComponent(id)}/decide`, { method: "PATCH", body: JSON.stringify({ decision, reason }) }),

  remindLeaveApprover: (id: string, message?: string) =>
    request<ApiResponse>(`/leave/${encodeURIComponent(id)}/remind`, { method: "POST", body: JSON.stringify({ message }) }),

  // ── Comp-off (HRMS spec 5.7.4) ───────────────────────────────────
  listMyCompOffCredits: () => request<ApiResponse<CompOffCredit[]>>(`/comp-off/my-credits`),

  requestCompOffWork: (workDate: string, reason?: string) =>
    request<ApiResponse<CompOffCredit>>(`/comp-off/request-work`, { method: "POST", body: JSON.stringify({ workDate, reason }) }),

  decideCompOffWork: (id: string, decision: "APPROVED" | "REJECTED", reason?: string) =>
    request<ApiResponse>(`/comp-off/${encodeURIComponent(id)}/decide-work`, { method: "PATCH", body: JSON.stringify({ decision, reason }) }),

  // ── Approval queue (HRMS spec Section 7 / 5.7.6) ─────────────────
  listPendingApprovalQueue: () => request<ApiResponse<PendingApprovalItem[]>>(`/approvals/pending`),

  // ── Org-wide leave report (HR/Admin only) ────────────────────────
  getOrgLeaveOverview: () => request<ApiResponse<OrgLeaveOverviewRow[]>>(`/leave/org-overview`),

  getAllLeaveApplications: () => request<ApiResponse<OrgLeaveApplicationRow[]>>(`/leave/all-applications`),

  // ── Emailing payslips ─────────────────────────────────────────────
  getPayslipMailPlan: (month: number, year: number) =>
    request<{ success: boolean; plan: PayslipMailPlan; mail: { configured: boolean; message: string; payslipSender: string } }>(`/payslips/mail-plan?month=${month}&year=${year}`),
  sendPayslipMail: (body: { month: number; year: number; empNos?: string[]; resend?: boolean }) =>
    request<{ success: boolean; message?: string; report?: { sent: number; failed: number; skipped: number; mails: { kind: string; recipient: string; subject: string; count: number; ok: boolean; error?: string }[] } }>(`/payslips/send-mail`, { method: "POST", body: JSON.stringify(body) }),
  confirmPayroll: (month: number, year: number) =>
    request<ApiResponse>(`/payslips/confirm`, { method: "POST", body: JSON.stringify({ month, year }) }),
  reviewPayslip: (month: number, year: number, empNo: string) =>
    request<ApiResponse & { review?: { done: number; total: number } }>(`/payslips/review`, { method: "POST", body: JSON.stringify({ month, year, empNo }) }),
  unconfirmPayroll: (month: number, year: number) =>
    request<ApiResponse>(`/payslips/unconfirm`, { method: "POST", body: JSON.stringify({ month, year }) }),
  getPayslipMailLog: (month: number, year: number) =>
    request<ApiResponse<{ id: string; kind: string; recipient: string; subject: string; status: string; error: string | null; empNos: string[]; createdAt: string }[]>>(`/payslips/mail-log?month=${month}&year=${year}`),
  getDepartmentEmails: () =>
    request<{ success: boolean; data: { department: string; email: string }[]; knownDepartments: string[] }>(`/payslips/department-emails`),
  saveDepartmentEmails: (items: { department: string; email: string }[]) =>
    request<ApiResponse>(`/payslips/department-emails`, { method: "PUT", body: JSON.stringify({ items }) }),
  // HR only: apply leave on a person's behalf; it is approved and applied at once.
  applyLeaveForEmployee: (empNo: string, body: { leaveType: LeaveType; startDate: string; endDate: string; halfDay: boolean; halfDaySession?: "FIRST" | "SECOND"; reason?: string }) =>
    request<ApiResponse>(`/employee/${encodeURIComponent(empNo)}/leave/regularize`, { method: "POST", body: JSON.stringify(body) }),

  // HR leave sheet (generated / utilised by month, previous year, balance) and arrears (weekly offs worked).
  getLeaveSheet: (fy?: number) => request<ApiResponse<LeaveSheet>>(`/leave/sheet${fy ? `?fy=${fy}` : ""}`),
  getArrears: (month: number, year: number) => request<ArrearsResponse>(`/attendance/arrears?month=${month}&year=${year}`),
  addArrearCredit: (body: { employeeId: string; workDate: string; days: number; note?: string }) =>
    request<ApiResponse>(`/attendance/arrears/credits`, { method: "POST", body: JSON.stringify(body) }),
  deleteArrearCredit: (id: string) => request<ApiResponse>(`/attendance/arrears/credits/${encodeURIComponent(id)}`, { method: "DELETE" }),

  // -- Reimbursements (F2) --------------------------------------------
  getReimbursementApprovers: () => request<ApiResponse<SeniorManagementApprover[]>>(`/reimbursements/approvers`),

  // Reuses the existing PMG project list (F2's "bill to a project" picker),
  // rather than building a second project-listing endpoint.
  listProjectsForBillTo: () => request<{ success: boolean; projects: { projectId: string; projectName: string }[] }>(`/pmg/projects`),

  applyForReimbursement: (params: {
    billTo: ReimbursementBillTo;
    projectId?: string;
    expenseCategory: ReimbursementExpenseCategory;
    description: string;
    amount: number;
    approverEmpno: string;
    files: { name: string; url: string; kind?: string }[];
  }) => request<ApiResponse<Reimbursement>>(`/reimbursements`, { method: "POST", body: JSON.stringify(params) }),

  listMyReimbursements: () => request<ApiResponse<Reimbursement[]>>(`/reimbursements/my`),

  listReimbursementsPendingForMe: () => request<ApiResponse<Reimbursement[]>>(`/reimbursements/pending-for-me`),

  decideReimbursement: (id: string, decision: "APPROVED" | "REJECTED", rejectReason?: string) =>
    request<ApiResponse<Reimbursement>>(`/reimbursements/${encodeURIComponent(id)}/decide`, { method: "PATCH", body: JSON.stringify({ decision, rejectReason }) }),

  attachReimbursementPdf: (id: string, pdfUrl: string) =>
    request<ApiResponse<Reimbursement>>(`/reimbursements/${encodeURIComponent(id)}/pdf`, { method: "PATCH", body: JSON.stringify({ pdfUrl }) }),

  listAllReimbursements: (status?: ReimbursementStatus) =>
    request<ApiResponse<Reimbursement[]>>(`/reimbursements/all${status ? `?status=${encodeURIComponent(status)}` : ""}`),

  getReimbursementDetail: (id: string) => request<ApiResponse<Reimbursement>>(`/reimbursements/${encodeURIComponent(id)}`),

  uploadReimbursementReceipt: async (file: File): Promise<{ storagePath: string; filename: string }> => {
    const form = new FormData();
    form.append("file", file);
    form.append("folder", "reimbursements");
    const res = await fetch(`${API_BASE}/assets/storage/upload`, { method: "POST", credentials: "same-origin", body: form });
    const json = await res.json();
    if (!res.ok || !json.success) throw new Error(json?.error || "File upload failed.");
    return { storagePath: json.storagePath, filename: json.filename };
  },

  getReimbursementReceiptUrl: (storagePath: string) =>
    request<{ success: boolean; signedUrl: string }>(`/assets/storage/signed-url?path=${encodeURIComponent(storagePath)}`),
};

// ── Monthly attendance register (HR sheet layout) ──────────────────────────

export type RegisterDayCode = "P" | "A" | "HA" | "WO" | "PH" | "LV" | "";

export interface RegisterTotals {
  ha: number; pr: number; ab: number; lv: number; arrears: number; wo: number; ph: number; td: number;
}

export interface AttendanceRegister {
  year: number;
  month: number;
  daysInMonth: number;
  label: string;
  days: { key: string; day: number; dow: number; dowName: string; isWeeklyOff: boolean; holidayName: string | null }[];
  rows: {
    empNo: string;
    empCode: number | string;
    name: string;
    company: string;
    companyKey: string;
    department: string;
    designation: string;
    cells: { code: RegisterDayCode; halfLeave?: boolean }[];
    totals: RegisterTotals;
  }[];
}

/** Download a file from an authenticated endpoint (same auth as every other call) and save it. */
export async function downloadAuthedFile(url: string, fallbackName: string): Promise<void> {
  const headers = (): Record<string, string> => {
    const out: Record<string, string> = {};
    const token = typeof localStorage !== "undefined" ? (localStorage.getItem("token") || localStorage.getItem("access_token")) : null;
    if (token) out["Authorization"] = `Bearer ${token}`;
    return out;
  };
  let res = await fetch(`${API_BASE}${url}`, { credentials: "same-origin", headers: headers() });
  if (res.status === 401 && (await refreshOnce())) {
    res = await fetch(`${API_BASE}${url}`, { credentials: "same-origin", headers: headers() });
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body?.message ?? `Download failed (${res.status})`);
  }
  const disposition = res.headers.get("Content-Disposition") ?? "";
  const named = /filename="?([^";]+)"?/i.exec(disposition)?.[1];
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = objectUrl;
  a.download = named || fallbackName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(objectUrl);
}
