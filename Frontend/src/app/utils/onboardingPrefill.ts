import { getOnboardingSubmission } from "../services/formSubmissionApi";

/**
 * A candidate gives most of their details once, on the onboarding form. The ESI, EPF and nomination forms
 * ask for the same things again, so they start filled from it. Only empty boxes are filled, and the candidate
 * can change anything.
 */

type Loose = Record<string, any>;

export async function fetchOnboardingForm(candidateId: string): Promise<Loose | null> {
  try {
    const res = await getOnboardingSubmission(candidateId);
    const f = res?.data?.formData ?? res?.formData ?? null;
    return f && typeof f === "object" && Object.keys(f).length > 0 ? f : null;
  } catch {
    return null;
  }
}

const relOf = (f: Loose, rel: string) =>
  (Array.isArray(f.family) ? f.family : []).find((m: Loose) => String(m?.relationship ?? "").toLowerCase().startsWith(rel));

const fatherOrHusband = (f: Loose): string => {
  const married = String(f.maritalStatus ?? "").toLowerCase() === "married";
  const spouse = relOf(f, "spouse") ?? relOf(f, "wife") ?? relOf(f, "husband");
  const father = relOf(f, "father");
  return String((married && spouse?.name) || father?.name || spouse?.name || "").trim();
};

/** Only keeps keys whose current value is empty. */
export function fillEmpty<T extends Loose>(current: T, incoming: Loose): T {
  const out: Loose = { ...current };
  for (const [k, v] of Object.entries(incoming)) {
    const cur = out[k];
    const empty = cur == null || cur === "" || (Array.isArray(cur) && cur.every((x) => x === "" || x == null));
    if (empty && v != null && v !== "") out[k] = v;
  }
  return out as T;
}

const dobParts = (iso: string | undefined) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? "");
  return m ? { dd: m[3], mm: m[2], yyyy: m[1], yy: m[1].slice(2) } : null;
};

export function esiFromOnboarding(f: Loose): Loose {
  const d = dobParts(f.dateOfBirth);
  const ms = String(f.maritalStatus ?? "").toLowerCase();
  return {
    name: f.name,
    fatherHusbandName: fatherOrHusband(f),
    dobDD: d?.dd, dobMM: d?.mm, dobYY: d?.yyyy,
    maritalStatus: ms === "married" ? "M" : ms === "widowed" ? "W" : ms ? "U" : "",
    presentAddress: f.presentAddress,
    presentEmail: f.presentEmail,
    permanentAddress: f.permanentAddress || f.presentAddress,
    permanentEmail: f.permanentEmail || f.presentEmail,
  };
}

export function epfFromOnboarding(f: Loose): Loose {
  const d = dobParts(f.dateOfBirth);
  const ms = String(f.maritalStatus ?? "").toLowerCase();
  return {
    memberName: f.name,
    relationName: fatherOrHusband(f),
    dob: d ? { day: d.dd, month: d.mm, year: d.yyyy } : undefined,
    maritalStatus: ms,
    email: f.presentEmail,
    mobile: f.presentMobile,
    aadhar: f.aadhaar,
    pan: f.panNo,
    passportNo: f.passportNo,
    empCode: f.employeeNumber,
  };
}

export function nominationFromOnboarding(f: Loose): Loose {
  return {
    name: f.name,
    fatherHusbandName: fatherOrHusband(f),
    dob: f.dateOfBirth,
    maritalStatus: f.maritalStatus,
    addrPermanent: f.permanentAddress || f.presentAddress,
    addrTemporary: f.presentAddress,
  };
}
