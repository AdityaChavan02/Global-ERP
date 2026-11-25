/* src/app/services/adminApi.ts */
import { request } from './apiClient';

/**
 * API services for Admin Department
 */

export function getAdminDashboard() {
  return request('/admin/dashboard');
}

export interface OnboardingSubmissionData {
  id?: string;
  name: string;
  email: string;
  department?: string;
  formData: any;
  status?: string;
  submittedAt?: string;
}

export interface EmployeeData {
  EMPNO: string;
  name: string;
  email?: string;
  createdBy?: string;
  updatedBy?: string;
  nationality?: string;
  reportingManager?: string;
  department?: string;
  dateOfBirth?: string;
  grade?: string;
  maritalStatus?: string;
  designation?: string;
  panNo?: string;
  bloodGroup?: string;
  aadhaar?: string;
  weddingAnniversary?: string;
  presentAddress?: string;
  presentTelephone?: string;
  presentMobile?: string;
  presentEmail?: string;
  permanentAddress?: string;
  permanentTelephone?: string;
  permanentMobile?: string;
  permanentEmail?: string;
  emergencyContactPerson?: string;
  emergencyMobile?: string;
  emergencyAddress?: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankIfscCode?: string;
  uanNumber?: string;
  insuranceNo?: string;
  workMode?: "OFFICE" | "ONSITE" | "REMOTE";
  employeeClass?: string;
  family?: any;
  education?: any;
  training?: any;
  employment?: any;
  languages?: any;
  references?: any;
  documents?: any;
  computerProficiency?: string;
  specialTraining?: string;
  thesisProject?: string;
  otherInfo?: string;
  passportNo?: string;
  passportIssueDate?: string;
  passportExpiry?: string;
  passportIssuedAt?: string;
  licenseNo?: string;
  licenseIssueDate?: string;
  licenseExpiry?: string;
  licenseIssuedAt?: string;
  hobbies?: string;
  crimeConvicted?: string;
  crimeDetails?: string;
  majorIllness?: string;
  illnessDetails?: string;
  appliedBefore?: string;
  appliedForPosition?: string;
  place?: string;
  date?: string;
  photoDataUrl?: string;
  ctcPA?: string;
  ctcBreakdown?: any;
  dateOfJoining?: string | null;
  status?: string;
  created_at?: string;
  updated_at?: string;
}

// Submits candidate's onboarding form to the backend
export function submitOnboardingForm(data: {
  name: string;
  email: string;
  department?: string;
  role?: string;
  formData: any;
}): Promise<{ message: string; submission: OnboardingSubmissionData }> {
  return request('/forms/onboarding/submit', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

// Admin gets all candidate onboarding submissions
export function getOnboardingSubmissions(): Promise<OnboardingSubmissionData[]> {
  return request('/forms/onboarding');
}

// Admin gets a single onboarding submission by ID
export function getOnboardingSubmissionById(id: string): Promise<OnboardingSubmissionData> {
  return request(`/forms/onboarding/${id}`);
}

// Admin approves candidate, assigns EMPNO, and creates Master Employee
export function approveOnboardingForm(
  submissionId: string,
  EMPNO: string,
  opts?: { systemRole?: string; loginEmail?: string },
): Promise<{
  message: string;
  employee: EmployeeData;
  login?: { email: string; personalEmail: string | null; role: string; tempPassword: string } | null;
}> {
  return request('/employee/approve', {
    method: 'POST',
    body: JSON.stringify({
      submissionId,
      EMPNO,
      ...(opts?.systemRole ? { systemRole: opts.systemRole } : {}),
      ...(opts?.loginEmail ? { loginEmail: opts.loginEmail } : {}),
    }),
  });
}

// Admin gets all active master employees
export function getEmployees(): Promise<EmployeeData[]> {
  return request('/employees');
}

export interface HrDashboardStats {
  total: number;
  active: number;
  onLeave: number;
  exited: number;
  joinedThisMonth: number;
  exitedThisMonth: number;
  pendingOnboarding: number;
  byDepartment: { department: string; count: number }[];
  byEmploymentType: { type: string; count: number }[];
  byGender: { gender: string; count: number }[];
}

// HR Dashboard headcount + pipeline aggregates. HR department only.
export function getHrDashboardStats(): Promise<{ success: boolean; data: HrDashboardStats }> {
  return request('/employees/stats');
}

export function getEmployeesPaged(params?: {
  search?: string; department?: string; designation?: string; company?: string; employmentType?: string;
  employeeClass?: string; level?: string; workMode?: string; includeExited?: boolean; limit?: number; offset?: number;
}) {
  const qs = new URLSearchParams();
  if (params?.search) qs.set('search', params.search);
  if (params?.department) qs.set('department', params.department);
  if (params?.designation) qs.set('designation', params.designation);
  if (params?.company) qs.set('company', params.company);
  if (params?.employmentType) qs.set('employmentType', params.employmentType);
  if (params?.employeeClass) qs.set('employeeClass', params.employeeClass);
  if (params?.level) qs.set('level', params.level);
  if (params?.workMode) qs.set('workMode', params.workMode);
  if (params?.includeExited) qs.set('includeExited', 'true');
  if (typeof params?.limit === 'number') qs.set('limit', String(params.limit));
  if (typeof params?.offset === 'number') qs.set('offset', String(params.offset));

  return request(`/employees${qs.toString() ? `?${qs.toString()}` : ''}`);
}

// Values for the Employee Master filters, taken from the data itself (departments, companies, levels).
export function getEmployeeFilterOptions(): Promise<{
  success: boolean;
  data: {
    departments: string[];
    employeeClasses: string[];
    companies: { value: string; label: string }[];
    levels: { value: string; label: string }[];
  };
}> {
  return request('/employees/filter-options');
}

export function getNextEmployeeNumber(): Promise<{ success: boolean; data: { empno: string } }> {
  return request('/employees/next-empno');
}

// Add an employee by hand. The biometric code links the person to the eSSL device.
export function createEmployeeManually(body: Record<string, unknown>): Promise<{
  success: boolean;
  message: string;
  data: { EMPNO: string; name: string };
  biometricCode: string | null;
  login: { email: string; role: string; tempPassword: string } | null;
  reconciled: { reResolved: number; foldedDays: number } | null;
}> {
  return request('/employees', { method: 'POST', body: JSON.stringify(body) });
}

// Distinct designations across the employee master, for filter dropdowns
export function getDesignations(): Promise<{ success: boolean; data: string[] }> {
  return request('/employees/designations');
}

// Fetches a single employee record by EMPNO
export function getEmployeeByEmpNo(empNo: string): Promise<EmployeeData> {
  return request(`/employee/${empNo}`);
}

// Updates an employee record by EMPNO
export function updateEmployee(empNo: string, data: Partial<EmployeeData>): Promise<{
  message: string;
  employee: EmployeeData;
}> {
  return request(`/employee/${empNo}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
}

// Deletes an employee record by EMPNO
export function deleteEmployee(empNo: string): Promise<{ message: string }> {
  return request(`/employee/${empNo}`, {
    method: 'DELETE',
  });
}

export interface OfferLetterData {
  id?: number;
  candidate_name: string;
  candidate_email: string;
  department: string;
  designation: string;
  annual_ctc: string;
  joining_date: string;
  offer_letter_number?: string;
  generated_pdf_url?: string;
  sent_status?: boolean;
  sent_at?: string;
  created_by?: string;
  created_at?: string;
  updated_at?: string;
}

export function getOfferLetters(): Promise<{ success: boolean; data: OfferLetterData[] }> {
  return request('/offer-letters');
}

export function createOfferLetter(data: Partial<OfferLetterData>): Promise<{ success: boolean; data: OfferLetterData }> {
  return request('/offer-letters', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export function updateOfferLetterStatus(id: number, sent_status: boolean, sent_at?: string): Promise<{ success: boolean; data: OfferLetterData }> {
  return request(`/offer-letters/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ sent_status, sent_at }),
  });
}

export function sendOfferLetterEmail(data: { email: string; candidateName: string; positionTitle: string; pdfBase64: string }): Promise<{ success: boolean; message: string }> {
  return request('/mail/offer-letter', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

// ─── PAYSLIP APIs ───

export interface PayslipData {
  id?: string;
  empNo: string;
  employeeName: string;
  designation?: string;
  department?: string;
  payMonth: number;
  payYear: number;
  totalDays: number;
  lopDays: number;
  paidDays: number;
  annualCtc: number;
  basicSalary: number;
  hra: number;
  conveyance: number;
  medicalAllowance: number;
  flexiAllowance: number;
  grossEarnings: number;
  epf: number;
  pt: number;
  esi: number;
  tds: number;
  totalDeductions: number;
  employerEpf: number;
  employerEsi: number;
  netPayable: number;
  overtime?: number;
  otHours?: number;
  advance?: number;
  workedDays?: number;
  holidayDays?: number;
  weeklyOffDays?: number;
  clEarned?: number;
  arrearDays?: number;
  arrearAdjusted?: number;
  arrearBalance?: number;
  leaveAdjusted?: number;
  clTaken?: number;
  clBalance?: number;
  clAmount?: number;
  generatedBy?: string;
  generatedAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

export function generatePayslip(data: Partial<PayslipData>): Promise<{ success: boolean; data: PayslipData }> {
  return request('/payslips/generate', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export function generateBulkPayslips(payslips: Partial<PayslipData>[]): Promise<{ success: boolean; data: PayslipData[]; errors: any[]; generated: number; failed: number }> {
  return request('/payslips/generate-bulk', {
    method: 'POST',
    body: JSON.stringify({ payslips }),
  });
}

export function getPayslipsByMonth(month: number, year: number): Promise<{ success: boolean; data: PayslipData[] }> {
  return request(`/payslips?month=${month}&year=${year}`);
}

export function getCurrentPayPeriod(params?: { month?: number; year?: number }): Promise<{
  success: boolean;
  month: number;
  year: number;
  totalDays: number;
  lopByEmpNo: Record<string, number>;
  otHoursByEmpNo?: Record<string, number>;
  otEligibleByEmpNo?: Record<string, boolean>;
  advanceByEmpNo?: Record<string, number>;
  suggestedWorkedDays?: Record<string, number>;
  dayBreakdownByEmpNo?: Record<string, { worked: number; holiday: number; weeklyOff: number; leave: number; absent: number; notEmployed: number; arrearsEarned?: number; arrearsAdjusted?: number; arrearsBalance?: number; leaveAdjusted?: number }>;
  leaveByEmpNo?: Record<string, { earned: number; takenThisMonth: number; takenTotal: number; balance: number }>;
}> {
  const qs = new URLSearchParams();
  if (params?.month) qs.set("month", String(params.month));
  if (params?.year) qs.set("year", String(params.year));
  return request(`/payslips/current-period${qs.toString() ? `?${qs.toString()}` : ""}`);
}

export function getPayslipsByEmployee(empNo: string): Promise<{ success: boolean; data: PayslipData[] }> {
  return request(`/payslips/${empNo}`);
}

export function getPayslipDetail(empNo: string, month: number, year: number): Promise<{ success: boolean; data: PayslipData }> {
  return request(`/payslip/${empNo}/${month}/${year}`);
}

export function deletePayslip(empNo: string, month: number, year: number): Promise<{ success: boolean; message: string }> {
  return request(`/payslip/${empNo}/${month}/${year}`, {
    method: 'DELETE',
  });
}
