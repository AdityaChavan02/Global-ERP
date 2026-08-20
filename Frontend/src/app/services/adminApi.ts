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
  accountNumber?: string;
  ifscCode?: string;
  uanNo?: string;
  insuranceNo?: string;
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
  created_at?: string;
  updated_at?: string;
}

// Submits candidate's onboarding form to the backend
export function submitOnboardingForm(data: {
  name: string;
  email: string;
  department?: string;
  formData: any;
}): Promise<{ message: string; submission: OnboardingSubmissionData }> {
  return request('/onboarding/submit', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

// Admin gets all candidate onboarding submissions
export function getOnboardingSubmissions(): Promise<OnboardingSubmissionData[]> {
  return request('/onboarding/submissions');
}

// Admin gets a single onboarding submission by ID
export function getOnboardingSubmissionById(id: string): Promise<OnboardingSubmissionData> {
  return request(`/onboarding/submission/${id}`);
}

// Admin approves candidate, assigns EMPNO, and creates Master Employee
export function approveOnboardingForm(submissionId: string, EMPNO: string): Promise<{
  message: string;
  employee: EmployeeData;
}> {
  return request('/employee/approve', {
    method: 'POST',
    body: JSON.stringify({ submissionId, EMPNO }),
  });
}

// Admin gets all active master employees
export function getEmployees(): Promise<EmployeeData[]> {
  return request('/employees');
}

export function getEmployeesPaged(params?: { search?: string; limit?: number; offset?: number }) {
  const qs = new URLSearchParams();
  if (params?.search) qs.set('search', params.search);
  if (typeof params?.limit === 'number') qs.set('limit', String(params.limit));
  if (typeof params?.offset === 'number') qs.set('offset', String(params.offset));

  return request(`/employees${qs.toString() ? `?${qs.toString()}` : ''}`);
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
