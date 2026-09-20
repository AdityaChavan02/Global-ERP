/**
 * Workflow Progress Calculations
 * Utilities for calculating vendor completion percentage and workflow status
 */

interface FormData {
  companyProfile?: Record<string, any>;
  bankDetails?: Record<string, any>;
  natureOfBusiness?: Record<string, any>;
  experience?: any[];
  financial?: any[];
  equipmentList?: any[];
  personnel?: any[];
  compliance?: Record<string, any>;
  escalationMatrix?: any[];
}

/**
 * Calculate completion percentage based on form sections.
 * Handles both the live VendorRegistrationForm shape and the seed/legacy data shape.
 * Returns a percentage (0-100).
 */
export function calculateCompletionPercentage(formData: FormData): number {
  if (!formData) return 0;

  let score = 0;

  // ── A · Company Profile (25 pts) ──────────────────────────────────────────
  const cp = formData.companyProfile || {};
  // Accept both form keys and legacy keys
  const cpFields = ['legalName', 'orgType', 'pan', 'email', 'mobile', 'contactPerson'];
  let cpFilled = cpFields.filter(f => cp[f] && String(cp[f]).trim() !== '').length;
  // Check GST (either legacy string or new details array)
  if ((cp.gstin && String(cp.gstin).trim() !== '') || (cp.gstDetails && cp.gstDetails.length > 0 && cp.gstDetails[0]?.gstin?.trim() !== '')) {
    cpFilled++;
  }
  // Also give credit for registeredAddress OR any address-like field
  const hasAddress = !!(cp.registeredAddress || cp.corporateAddress || cp.address);
  score += ((cpFilled + (hasAddress ? 1 : 0)) / (cpFields.length + 1)) * 25;

  // ── B · Bank Details (15 pts) ─────────────────────────────────────────────
  const bd = formData.bankDetails || {};
  const bdFields = ['bankName', 'accountNumber', 'ifscCode', 'accountName'];
  const bdFilled = bdFields.filter(f => bd[f] && String(bd[f]).trim() !== '').length;
  score += (bdFilled / bdFields.length) * 15;

  // ── C · Nature of Business (10 pts) ──────────────────────────────────────
  const nob = formData.natureOfBusiness || {};
  // Live form: civilContractor/subcontractor/etc = "Yes"
  const liveNobKeys = ['civilContractor', 'subcontractor', 'materialSupplier', 'equipment', 'consultant', 'serviceProvider', 'supplier', 'labourContractor'];
  const liveAnyChecked = liveNobKeys.some(k => nob[k] === 'Yes');
  // Seed/legacy form: primaryBusiness string
  const legacyFilled = !!(nob.primaryBusiness && String(nob.primaryBusiness).trim() !== '');
  score += (liveAnyChecked || legacyFilled) ? 10 : 0;

  // ── D · Experience Details (15 pts) ──────────────────────────────────────
  const exp = Array.isArray(formData.experience) ? formData.experience : [];
  // Accept both contractValue (live form) and value (seed)
  const expFilled = exp.filter(row =>
    row && (row.projectName?.trim() || row.clientName?.trim()) &&
    (row.contractValue?.toString().trim() || row.value?.toString().trim())
  ).length;
  score += Math.min(expFilled / 2, 1) * 15;

  // ── E · Financial Details (15 pts) ───────────────────────────────────────
  const fin = Array.isArray(formData.financial) ? formData.financial : [];
  // Accept turnover in any format (number, "₹4.2 Cr", etc.)
  const finFilled = fin.filter(row =>
    row && row.turnover !== undefined && row.turnover !== null && String(row.turnover).trim() !== ''
  ).length;
  score += Math.min(finFilled / 2, 1) * 15;

  // ── F · Compliance Documents (15 pts) ────────────────────────────────────
  const comp = formData.compliance || {};
  const compKeys = Object.keys(comp);
  if (compKeys.length > 0) {
    const compFilled = compKeys.filter(k => comp[k] === true || comp[k] === 'Yes').length;
    score += (compFilled / compKeys.length) * 15;
  }

  // ── G · Escalation Matrix (5 pts) ────────────────────────────────────────
  const esc = Array.isArray(formData.escalationMatrix) ? formData.escalationMatrix : [];
  const escFilled = esc.filter(row => row?.nameOfPerson?.trim()).length;
  score += Math.min(escFilled / 2, 1) * 5;

  return Math.min(Math.round(score), 100);
}

/**
 * Get workflow status badge color based on completion and status
 */
export function getStatusBadgeColor(
  status: string,
  completionPercentage: number
): { bg: string; text: string; border: string } {
  switch (status?.toLowerCase()) {
    case 'approved':
      return { bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200' };
    case 'submitted':
      return { bg: 'bg-blue-50', text: 'text-blue-700', border: 'border-blue-200' };
    case 'draft':
      if (completionPercentage >= 75) {
        return { bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200' };
      }
      return { bg: 'bg-gray-50', text: 'text-gray-600', border: 'border-gray-200' };
    case 'correction required':
      return { bg: 'bg-orange-50', text: 'text-orange-700', border: 'border-orange-200' };
    case 'rejected':
      return { bg: 'bg-red-50', text: 'text-red-700', border: 'border-red-200' };
    case 'expired':
      return { bg: 'bg-red-50', text: 'text-red-700', border: 'border-red-200' };
    case 'blacklisted':
      return { bg: 'bg-red-100', text: 'text-red-800', border: 'border-red-300' };
    default:
      return { bg: 'bg-gray-50', text: 'text-gray-600', border: 'border-gray-200' };
  }
}

/**
 * Format time since last update
 * e.g., "2 minutes ago", "just now", "15 seconds ago"
 */
export function formatTimeSinceUpdate(timestamp: string | undefined): string {
  if (!timestamp) return 'Never';

  try {
    const lastUpdate = new Date(timestamp).getTime();
    const now = new Date().getTime();
    const diffMs = now - lastUpdate;
    const diffSeconds = Math.floor(diffMs / 1000);

    if (diffSeconds < 10) return 'Just now';
    if (diffSeconds < 60) return `${diffSeconds} seconds ago`;

    const diffMinutes = Math.floor(diffSeconds / 60);
    if (diffMinutes < 60) return `${diffMinutes} minute${diffMinutes > 1 ? 's' : ''} ago`;

    const diffHours = Math.floor(diffMinutes / 60);
    if (diffHours < 24) return `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`;

    const diffDays = Math.floor(diffHours / 24);
    return `${diffDays} day${diffDays > 1 ? 's' : ''} ago`;
  } catch (err) {
    return 'Unknown';
  }
}

/**
 * Determine if vendor is actively editing (updated within last 5 minutes)
 */
export function isActivelyEditing(lastUpdatedAt: string | undefined): boolean {
  if (!lastUpdatedAt) return false;

  try {
    const lastUpdate = new Date(lastUpdatedAt).getTime();
    const now = new Date().getTime();
    const diffMs = now - lastUpdate;
    const fiveMinutesMs = 5 * 60 * 1000;

    return diffMs < fiveMinutesMs;
  } catch (err) {
    return false;
  }
}
