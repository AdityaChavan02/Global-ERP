/* src/app/services/procurementApi.ts */
import { request } from './apiClient';

/**
 * API services for Procurement Department
 */


export interface VendorRegistrationLinkRequest {
  vendorEmail: string;
  vendorCompany: string;
  deadline: string;
  link?: string;
  requestId?: string;
  formToken?: string;
  sendEmail?: boolean;
  reason?: string;
  isUpdate?: boolean;
  originalVendorId?: string;
}

export function sendVendorRegistrationLink(payload: VendorRegistrationLinkRequest) {
  return request('/mail/procurement/vendor-registration-link', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// Resend vendor registration link (admin note optional)
export function resendVendorLink(payload: VendorRegistrationLinkRequest) {
  return request('/procurement/vendors/resend', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function getOnboardingVendors() {
  return request('/procurement/onboarding-vendors');
}

export function rejectVendor(requestId: string, rejectionReason: string, rejectedBy?: string) {
  return request(`/procurement/vendors/${requestId}/reject`, {
    method: 'POST',
    body: JSON.stringify({ rejectionReason, rejectedBy }),
  });
}

export function approveVendor(requestId: string, approvedBy?: string) {
  return request(`/procurement/vendors/${requestId}/approve`, {
    method: 'POST',
    body: JSON.stringify({ approvedBy }),
  });
}

export function reapproveVendor(requestId: string, reapprovalReason: string, approvedBy?: string) {
  return request(`/procurement/vendors/${requestId}/reapprove`, {
    method: 'POST',
    body: JSON.stringify({ reapprovalReason, approvedBy }),
  });
}

export function requestCorrectionFromVendor(requestId: string, correctionReason: string, vendorEmail: string) {
  return request(`/procurement/vendors/${requestId}/request-correction`, {
    method: 'POST',
    body: JSON.stringify({ correctionReason, vendorEmail }),
  });
}

export function updateVendorMaster(vendorId: string, formData: Record<string, unknown>) {
  return request(`/procurement/vendors/master/${vendorId}`, {
    method: 'PATCH',
    body: JSON.stringify({ formData }),
  });
}

export function blacklistVendor(requestId: string, blacklistReason: string) {
  return request(`/procurement/vendors/${requestId}/blacklist`, {
    method: 'POST',
    body: JSON.stringify({ blacklistReason }),
  });
}

export function getMasterVendors(params?: Record<string, any>) {
  let url = '/procurement/vendors/master';
  if (params) {
    const query = new URLSearchParams(params as Record<string, string>).toString();
    if (query) url += `?${query}`;
  }
  return request(url);
}

export function getBlacklistedVendors() {
  return request('/procurement/vendors/blacklisted');
}

// ─────────────────────────────────────────
// GST VERIFICATION API
// ─────────────────────────────────────────

export function startGSTVerification() {
  return request('/gst/verify/start', {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export interface GSTCaptchaVerifyRequest {
  sessionId: string;
  gstin: string;
  captcha: string;
}

export function verifyCaptchaAndFetchGST(payload: GSTCaptchaVerifyRequest) {
  return request('/gst/verify/captcha', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export const getAllVendorAuditLogs = async () => {
  const res = await fetch(`/api/procurement/audit-logs`, {
    headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
  });
  if (!res.ok) throw new Error('Failed to fetch audit logs');
  return res.json();
};

