// Printable company documents for the HR forms - exit checklist / handover /
// no dues / full & final settlement / exit interview, and IT asset issuance.
// Kept separate from hrDocumentBuilders.ts (the statutory facsimiles).
// Consumed by generatePdfFromHtml() via the DownloadPdfButton.

import { ENGINEERING_CLUSTER_LOGO } from "../lib/docTemplates/companyLogos";
import { COMPANY_INFO } from "../lib/docTemplates/companyInfo";

type Val = string | number | boolean | null | undefined;
type Obj = Record<string, unknown>;

const esc = (v: Val) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
const yn = (v: unknown): string => (v === true || v === "Yes" ? "Yes" : v === false || v === "No" ? "No" : v ? esc(v as Val) : "-");
const obj = (v: unknown): Obj => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});
const arr = (v: unknown): Obj[] => (Array.isArray(v) ? (v as Obj[]) : []);
const g = (o: Obj, k: string): Val => o[k] as Val;

export interface DocSection {
  heading?: string;
  rows?: { label: string; value: Val }[];
  table?: { head: string[]; body: Val[][] };
  text?: string;
}

const CO = COMPANY_INFO.name;
const ADDR = COMPANY_INFO.addressLines[0];

export function buildFormDoc(title: string, sections: DocSection[]): string {
  const cell = (c: Val) => (c === true ? "Yes" : c === false ? "No" : esc(c));
  const body = sections.map((s) => {
    let out = "";
    if (s.heading) out += `<h2>${esc(s.heading)}</h2>`;
    if (s.text) out += `<p>${esc(s.text)}</p>`;
    if (s.rows?.length) {
      out += `<table class="kv">${s.rows.map((r) => `<tr><th>${esc(r.label)}</th><td>${cell(r.value)}</td></tr>`).join("")}</table>`;
    }
    if (s.table) {
      out += `<table class="grid"><thead><tr>${s.table.head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${s.table.body
        .map((row) => `<tr>${row.map((c) => `<td>${cell(c)}</td>`).join("")}</tr>`)
        .join("")}</tbody></table>`;
    }
    return `<section>${out}</section>`;
  }).join("");

  return `<!doctype html><html><head><meta charset="utf-8"><style>
    * { box-sizing: border-box; }
    body { font-family: "Segoe UI", Helvetica, Arial, sans-serif; color: #1f2937; margin: 0; padding: 0; font-size: 12px; line-height: 1.55; background: #fff; }
    .page { padding: 0 40px 28px; }
    .band { background: #1a448c; color: #fff; padding: 18px 40px; display: flex; align-items: center; justify-content: space-between; }
    .band img { height: 38px; background: #fff; border-radius: 6px; padding: 4px 8px; }
    .band .co { text-align: right; font-size: 13px; font-weight: 600; letter-spacing: .02em; }
    .band .addr { font-size: 9px; font-weight: 400; color: #dbe6fb; margin-top: 2px; max-width: 46ch; }
    .titlebar { margin: 22px 0 6px; padding-bottom: 10px; border-bottom: 2px solid #1a448c; }
    h1 { font-size: 18px; margin: 0; color: #1a448c; letter-spacing: .01em; }
    h2 { font-size: 11px; margin: 0 0 8px; padding: 6px 10px; color: #1a448c; background: #eef3fb; border-left: 4px solid #1a448c; border-radius: 3px; text-transform: uppercase; letter-spacing: .06em; }
    section { margin: 16px 0 6px; page-break-inside: avoid; }
    p { margin: 4px 0; }
    table { border-collapse: collapse; width: 100%; margin: 2px 0 8px; }
    table.kv th { text-align: left; width: 30%; font-weight: 600; color: #6b7280; vertical-align: top; padding: 5px 10px 5px 10px; border-bottom: 1px solid #eef0f4; }
    table.kv td { padding: 5px 0; border-bottom: 1px solid #eef0f4; color: #111827; }
    table.grid th { background: #1a448c; color: #fff; font-weight: 600; text-align: left; padding: 6px 8px; font-size: 11px; }
    table.grid td { border-bottom: 1px solid #e5e7eb; padding: 6px 8px; text-align: left; vertical-align: top; }
    table.grid tbody tr:nth-child(even) td { background: #f7f9fc; }
    .foot { margin-top: 26px; padding-top: 10px; border-top: 1px solid #e5e7eb; font-size: 9px; color: #9ca3af; text-align: center; }
  </style></head><body>
    <div class="band"><img src="${ENGINEERING_CLUSTER_LOGO}" alt="${COMPANY_INFO.name}" /><div class="co">${CO}<div class="addr">${ADDR}</div></div></div>
    <div class="page">
      <div class="titlebar"><h1>${esc(title)}</h1></div>
      ${body}
      <div class="foot">${CO} | Confidential HR document | Generated ${new Date().toLocaleString("en-IN")}</div>
    </div>
  </body></html>`;
}

function exitHeaderRows(c: Obj): { label: string; value: Val }[] {
  return [
    { label: "Employee name", value: g(c, "employeeName") },
    { label: "Employee ID", value: g(c, "employeeId") },
    { label: "Designation", value: g(c, "designation") },
    { label: "Department", value: g(c, "department") },
    { label: "Date of joining", value: g(c, "dateOfJoining") },
    { label: "Last working day", value: g(c, "lastWorkingDay") },
    { label: "Reason for separation", value: g(c, "reason") },
  ];
}
const approverTable = (approvals: unknown, head: string[], keys: string[]) => ({
  head,
  body: Object.entries(obj(approvals)).map(([role, v]) => {
    const rv = obj(v);
    return [role, ...keys.map((k) => g(rv, k) ?? "")] as Val[];
  }),
});

export function buildExitChecklistDoc(c: Obj): string {
  const slice = Array.isArray(c.checklist) ? { items: c.checklist } : obj(c.checklist);
  return buildFormDoc("Employee Exit Checklist", [
    { heading: "Employee details", rows: exitHeaderRows(c) },
    {
      heading: "Exit checklist",
      table: {
        head: ["Activity", "Owner", "Done", "Remarks"],
        body: arr((slice as Obj).items).map((r) => [g(r, "activity"), g(r, "owner"), yn(r.done), g(r, "remarks") ?? ""]),
      },
    },
    { heading: "Approvals", table: approverTable((slice as Obj).approvals, ["Role", "Name", "Date"], ["name", "date"]) },
  ]);
}

export function buildHandoverDoc(c: Obj): string {
  const s = obj(c.handover);
  const sec = (key: string, label: string, head: string[]): DocSection => ({
    heading: label,
    table: { head, body: arr(s[key]).map((r) => head.map((_, i) => g(r, `c${i}`) ?? "")) },
  });
  return buildFormDoc("Employee Handover Form", [
    { heading: "Employee details", rows: exitHeaderRows(c) },
    sec("projects", "Project handover", ["Project", "Location", "Status", "Pending work", "Handed over to", "Remarks"]),
    sec("tasks", "Task / responsibility handover", ["Task", "Status", "Handed over to", "Remarks"]),
    sec("documents", "Documents handed over", ["Document", "Submitted to", "Remarks"]),
    sec("access", "System / access handover", ["System", "User ID", "Transferred to", "Remarks"]),
    { heading: "Pending issues / important notes", text: (g(s, "notes") as string) || "-" },
    { heading: "Declaration and approval", table: approverTable(s.approvals, ["Role", "Name", "Designation", "Date"], ["name", "designation", "date"]) },
  ]);
}

export function buildNoDuesDoc(c: Obj): string {
  const s = obj(c.noDues);
  return buildFormDoc("Employee No Dues Clearance Form", [
    { heading: "Employee details", rows: exitHeaderRows(c) },
    {
      heading: "Departmental clearance",
      table: {
        head: ["Department", "Cleared", "Remarks", "Authorised signatory"],
        body: Object.entries(obj(s.departments)).map(([d, v]) => { const o = obj(v); return [d, yn(o.cleared), g(o, "remarks") ?? "", g(o, "signatory") ?? ""]; }),
      },
    },
    {
      heading: "Company assets returned",
      table: {
        head: ["Item", "Returned", "N/A", "Remarks"],
        body: Object.entries(obj(s.assets)).map(([a, v]) => { const o = obj(v); return [a, yn(o.returned), yn(o.na), g(o, "remarks") ?? ""]; }),
      },
    },
    {
      heading: "Finance clearance",
      table: { head: ["Particular", "Status"], body: Object.entries(obj(s.finance)).map(([f, v]) => [f, g(obj(v), "status") ?? ""]) },
    },
    { heading: "For office use only", rows: Object.entries(obj(s.officeUse)).map(([k, v]) => ({ label: k, value: yn(v) })) },
    { heading: "Declaration and approval", table: approverTable(s.approvals, ["Role", "Name", "Date"], ["name", "date"]) },
  ]);
}

export function buildSettlementDoc(c: Obj): string {
  const s = obj(c.settlement);
  return buildFormDoc("Full & Final Settlement Form", [
    { heading: "Employee details", rows: [...exitHeaderRows(c), { label: "Date of resignation", value: g(s, "resignationDate") }] },
    {
      heading: "Settlement details",
      table: { head: ["Particular", "Amount (INR)"], body: Object.entries(obj(s.lines)).map(([l, v]) => [l, g(obj(v), "amount") ?? ""]) },
    },
    { rows: [{ label: "Net amount payable", value: g(s, "netPayable") }, { label: "Mode of payment", value: g(s, "modeOfPayment") }] },
    {
      heading: "Department clearance",
      table: {
        head: ["Department", "Status", "Signed by"],
        body: Object.entries(obj(s.deptClearance)).map(([d, v]) => { const o = obj(v); return [d, g(o, "status") ?? "", g(o, "signature") ?? ""]; }),
      },
    },
    { heading: "Declaration and approval", table: approverTable(s.approvals, ["Role", "Name", "Date"], ["name", "date"]) },
  ]);
}

export function buildExitInterviewDoc(c: Obj): string {
  const s = obj(c.exitInterview);
  return buildFormDoc("Employee Exit Interview Form", [
    {
      heading: "Employee details",
      rows: [
        ...exitHeaderRows(c),
        { label: "Reporting manager", value: g(s, "reportingManager") },
        { label: "Interview date", value: g(s, "interviewDate") },
        { label: "Interview conducted by", value: g(s, "conductedBy") },
      ],
    },
    { heading: "Reason for leaving", text: (arr(s.reasons).length ? (s.reasons as string[]).join(", ") : "-") + (s.reasonOther ? ` (${s.reasonOther})` : "") },
    { heading: "Employee feedback", table: { head: ["Particular", "Rating"], body: Object.entries(obj(s.ratings)).map(([k, v]) => [k, v as Val]) } },
    {
      heading: "Feedback and suggestions",
      rows: [
        { label: "Enjoyed most", value: g(s, "enjoyedMost") },
        { label: "Factors influencing the decision", value: g(s, "factorsInfluencing") },
        { label: "Recommended improvements", value: g(s, "improvements") },
        { label: "Would consider rejoining", value: g(s, "wouldRejoin") },
        { label: `Would recommend ${CO}`, value: g(s, "wouldRecommend") },
        { label: "Additional comments", value: g(s, "additionalComments") },
      ],
    },
    { heading: "HR remarks", text: (g(s, "hrRemarks") as string) || "-" },
  ]);
}

const APP_LABELS: Record<string, string> = {
  fullName: "Full name", dateOfBirth: "Date of birth", mobile: "Mobile", email: "Email",
  currentLocation: "Current location", nationality: "Nationality", maritalStatus: "Marital status",
  languagesKnown: "Languages known", guardianName: "Father's / guardian's name", gender: "Gender", declaration: "Declaration accepted", signature: "Signature (typed)", currentAddress: "Current address", permanentAddress: "Permanent address",
  totalExperience: "Total experience", relevantExperience: "Relevant experience", currentCompany: "Current company",
  currentDesignation: "Current designation", noticePeriod: "Notice period", reasonForChange: "Reason for change",
  currentCtc: "Current CTC", expectedCtc: "Expected CTC", availableToJoin: "Available to join",
  willingToRelocate: "Willing to relocate", keySkills: "Key skills", certifications: "Certifications",
  majorProjects: "Major projects", keyStrengths: "Key strengths", areasForDevelopment: "Areas for development",
  careerObjective: "Career objective", whyJoin: `Why join ${CO}`, interviewerName: "Interviewer",
  recommendation: "Recommendation", recommendedPosition: "Recommended position", recommendedCtc: "Recommended CTC",
  expectedJoiningDate: "Expected joining date", strengths: "Strengths observed", concerns: "Concerns / gaps",
  comments: "Additional comments",
};
const titleCase = (k: string) => k.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase()).trim();

export function buildInterviewSubmissionDoc(sub: Obj): string {
  const fd = obj(sub.formData);
  const cand = obj(sub.candidate);
  const isApp = sub.formType === "interview_application";
  const ratings = obj(fd.ratings);
  const rowArrays = Object.entries(fd).filter(([, v]) => Array.isArray(v) && (v as unknown[]).length);
  const scalars = Object.entries(fd).filter(([k, v]) => k !== "ratings" && v != null && typeof v !== "object" && String(v).trim() !== "");
  const sections: DocSection[] = [
    {
      heading: "Candidate",
      rows: [
        { label: "Name", value: g(cand, "name") },
        { label: "Position", value: g(cand, "positionTitle") },
        { label: "Department", value: g(cand, "department") },
        { label: "Form", value: isApp ? "Interview application" : "Interview feedback" },
        { label: "Round", value: g(sub, "roundNumber") },
        { label: "Submitted", value: sub.submittedAt ? new Date(sub.submittedAt as string).toLocaleString("en-IN") : "-" },
      ],
    },
  ];
  if (Object.keys(ratings).length) {
    sections.push({ heading: "Evaluation", table: { head: ["Criteria", "Rating"], body: Object.entries(ratings).map(([k, v]) => [k, v as Val]) } });
  }
  if (scalars.length) {
    sections.push({ heading: isApp ? "Responses" : "Recommendation", rows: scalars.map(([k, v]) => ({ label: APP_LABELS[k] ?? titleCase(k), value: v as Val })) });
  }
  for (const [k, v] of rowArrays) {
    sections.push({
      heading: APP_LABELS[k] ?? titleCase(k),
      table: {
        head: Object.keys(obj((v as Obj[])[0])).map(titleCase),
        body: (v as Obj[]).map((r) => Object.values(r).map((x) => x as Val)),
      },
    });
  }
  return buildFormDoc(isApp ? "Interview Application" : "Interview Feedback", sections);
}

/* ---- offer letter + employment agreement ---- */

const AGREEMENT_CLAUSES: { h: string; t: string }[] = [
  { h: "1. Position and reporting", t: "You are appointed to the position stated above and will report as directed by the Company. You may be assigned duties consistent with your role and may be transferred between locations, departments or projects as the Company requires." },
  { h: "2. Commencement and probation", t: "Your employment begins on the date of joining stated above. The first six months are a probation period, during which either party may end the employment with seven days notice. On confirmation, the notice period is sixty days." },
  { h: "3. Remuneration", t: "Your remuneration is the annual cost to company stated above, payable monthly after statutory deductions (PF, ESI, professional tax, TDS). The full salary structure is set out in Annexure 1 and may be revised by the Company from time to time." },
  { h: "4. Working hours and leave", t: `You will observe the Company's working hours, attendance and leave policy as amended from time to time. Leave is governed by the ${CO} leave policy.` },
  { h: "5. Confidentiality and intellectual property", t: "You will keep confidential all Company and client information during and after your employment. All work product, designs, drawings and inventions made in the course of your employment are the sole property of the Company." },
  { h: "6. Company property", t: "Any assets issued to you (laptop, mobile, access cards, documents) remain Company property and must be returned in good condition on separation. Loss or damage due to negligence is recoverable from you." },
  { h: "7. Conduct", t: "You will comply with the Company's code of conduct, anti-harassment policy and all applicable law. Misconduct may lead to disciplinary action up to termination without notice." },
  { h: "8. Termination", t: "After probation, either party may end the employment by sixty days written notice or salary in lieu. The Company may terminate without notice for misconduct, breach of this agreement or unsatisfactory performance. On separation you will complete the exit and no-dues process and hand over all responsibilities and property." },
  { h: "9. Governing law", t: "This agreement is governed by the laws of India and subject to the jurisdiction of the courts of Navi Mumbai, Maharashtra." },
];

export function buildOfferLetterDoc(o: {
  candidateName: string; department: string | null; designation: string | null;
  annualCtc: string; joiningDate: string | null; offerLetterNumber?: string | null;
}, ctc?: { rows: { label: string; annual: number; monthly: number; kind?: string }[] }): string {
  const sections: DocSection[] = [
    { text: `Date: ${new Date().toLocaleDateString("en-IN")}${o.offerLetterNumber ? `   Ref: ${o.offerLetterNumber}` : ""}` },
    { text: `Dear ${o.candidateName},` },
    {
      text: `We are pleased to offer you employment with ${CO} in the position of ${o.designation || "the role discussed"}${o.department ? `, ${o.department} department` : ""}, with a proposed date of joining of ${o.joiningDate || "a date to be confirmed"}.`,
    },
    {
      heading: "Offer summary",
      rows: [
        { label: "Designation", value: o.designation },
        { label: "Department", value: o.department },
        { label: "Annual cost to company", value: `INR ${o.annualCtc}` },
        { label: "Date of joining", value: o.joiningDate },
      ],
    },
  ];
  if (ctc?.rows.length) {
    sections.push({
      heading: "Annexure 1 - salary structure",
      table: {
        head: ["Component", "Annual (INR)", "Monthly (INR)"],
        body: ctc.rows.map((r) => {
          const sign = r.kind === "deduction" ? "- " : "";
          return [
            r.label,
            sign + Math.round(r.annual).toLocaleString("en-IN"),
            sign + Math.round(r.monthly).toLocaleString("en-IN"),
          ];
        }),
      },
    });
  }
  sections.push({
    text: "This offer is subject to satisfactory reference and background checks and to your acceptance below. On acceptance you will receive the onboarding pack and, following completion, your employment agreement. We look forward to welcoming you to the team.",
  });
  sections.push({ text: `For ${CO}\nHuman Resources` });
  return buildFormDoc("Offer of Employment", sections);
}

export function buildAgreementDoc(a: Obj): string {
  const g2 = (k: string) => g(a, k) as Val;
  const sections: DocSection[] = [
    { text: `This employment agreement is made between ${CO} ("the Company") and ${g2("candidateName")} ("the Employee").` },
    {
      heading: "Particulars",
      rows: [
        { label: "Employee", value: g2("candidateName") },
        { label: "Position", value: g2("designation") },
        { label: "Department", value: g2("department") },
        { label: "Date of joining", value: g2("joiningDate") },
        { label: "Annual cost to company", value: (obj(a.companyData).annualCtc as string) || "As per the offer letter" },
      ],
    },
    ...AGREEMENT_CLAUSES.map((c) => ({ heading: c.h, text: c.t })),
    {
      heading: "Signatures",
      table: {
        head: ["Party", "Name", "Signed on"],
        body: [
          ["For the Company (CEO)", g2("ceoSignatureName") || "Pending", g2("ceoSignedAt") ? new Date(String(g2("ceoSignedAt"))).toLocaleString("en-IN") : "-"],
          ["Employee", g2("candidateSignatureName") || "Pending", g2("candidateSignedAt") ? new Date(String(g2("candidateSignedAt"))).toLocaleString("en-IN") : "-"],
        ],
      },
    },
    { text: "Both signatures are typed-name electronic signatures recorded with a server timestamp and, for the Employee, the originating IP address." },
  ];
  return buildFormDoc("Employment Agreement", sections);
}

/**
 * IT Asset Issuance Record - built from what the issuance form / asset
 * register actually capture today (employee block + one asset's make /
 * model / serial / tag + current health), not the full company laptop+mobile
 * form. Pass a flat object with the keys below; missing ones render "-".
 */
export function buildAssetRecordDoc(rec: Obj): string {
  const t = "IT Asset Issuance Record";
  return buildFormDoc(t, [
    {
      heading: "Employee details",
      rows: [
        { label: "Employee name", value: g(rec, "employeeName") },
        { label: "Employee ID", value: g(rec, "empNo") },
        { label: "Department", value: g(rec, "department") },
        { label: "Designation", value: g(rec, "designation") },
        { label: "Date of joining", value: g(rec, "dateOfJoining") },
        { label: "Reporting manager", value: g(rec, "reportingManager") },
        { label: "Contact number", value: g(rec, "contactNumber") },
      ],
    },
    {
      heading: "Asset issued",
      rows: [
        { label: "Asset", value: g(rec, "assetName") },
        { label: "Make / model", value: g(rec, "modelName") },
        { label: "Serial number", value: g(rec, "serialNumber") },
        { label: "Asset tag", value: g(rec, "assetTag") },
        { label: "Date assigned", value: g(rec, "dateAssigned") },
        { label: "Notes", value: g(rec, "description") },
      ],
    },
    {
      heading: "Current status",
      rows: [
        { label: "Health", value: g(rec, "healthStatus") },
        { label: "Reason", value: g(rec, "healthReason") },
        { label: "Remarks", value: g(rec, "healthNote") },
      ],
    },
    {
      heading: "Terms and conditions of use",
      text: "The asset remains the sole property of the Company, issued for official use only. Physical damage or loss arising from the employee's negligence is recoverable from the employee. Genuine software or technical faults are rectified by the Company at its own cost. Any damage, loss or theft must be reported within 24 hours. The asset must be returned in good working condition on separation, termination or request.",
    },
    {
      heading: "Acknowledgement",
      rows: [
        { label: "Received by (employee)", value: "" },
        { label: "Date", value: "" },
        { label: "Issued by (HR / Admin)", value: "" },
        { label: "Date", value: "" },
      ],
    },
  ]);
}

export function buildAssetIssuanceDoc(rec: Obj): string {
  const f = obj(rec.issuanceForm);
  const e = obj(f.employee), l = obj(f.laptop), m = obj(f.mobile), a = obj(f.acknowledgement), r = obj(f.assetReturn);
  return buildFormDoc("IT Asset (Laptop & Mobile) Issuance Form", [
    {
      heading: "Employee details",
      rows: [
        { label: "Employee name", value: g(e, "employeeName") ?? g(rec, "employeeName") },
        { label: "Employee ID", value: g(e, "empNo") ?? g(rec, "employeeId") },
        { label: "Department", value: g(e, "department") },
        { label: "Designation", value: g(e, "designation") },
        { label: "Date of joining", value: g(e, "dateOfJoining") },
        { label: "Reporting manager", value: g(e, "reportingManager") },
        { label: "Office location", value: g(e, "officeLocation") },
        { label: "Contact number", value: g(e, "contactNumber") },
      ],
    },
    {
      heading: "Laptop details",
      rows: [
        { label: "Make and model", value: g(l, "makeModel") },
        { label: "Serial / asset tag no.", value: g(l, "serialTag") },
        { label: "Processor / RAM / storage", value: g(l, "spec") },
        { label: "Operating system", value: g(l, "os") },
        { label: "Charger provided", value: yn(l.charger) },
        { label: "Laptop bag provided", value: yn(l.bag) },
        { label: "Date of issue", value: g(l, "dateOfIssue") },
        { label: "Condition at issue", value: g(l, "condition") },
      ],
    },
    {
      heading: "Mobile phone details",
      rows: [
        { label: "Make and model", value: g(m, "makeModel") },
        { label: "IMEI no. 1", value: g(m, "imei1") },
        { label: "IMEI no. 2", value: g(m, "imei2") },
        { label: "SIM card provided", value: yn(m.sim) },
        { label: "Charger provided", value: yn(m.charger) },
        { label: "Date of issue", value: g(m, "dateOfIssue") },
        { label: "Condition at issue", value: g(m, "condition") },
      ],
    },
    {
      heading: "Terms and conditions of use",
      text: "The Asset(s) remain the sole property of the Company, issued for official use only. Physical damage or loss from the employee's negligence is recoverable from the employee. Genuine software or technical faults are rectified by the Company at its own cost. Any damage, loss or theft must be reported within 24 hours. The Asset(s) must be returned in good working condition on separation, termination or request.",
    },
    {
      heading: "Employee acknowledgement",
      rows: [
        { label: "Terms accepted", value: yn(a.accepted) },
        { label: "Employee name", value: g(a, "employeeName") },
        { label: "Employee date", value: g(a, "employeeDate") },
        { label: "Authorised signatory (HR)", value: g(a, "signatoryName") },
        { label: "Signatory date", value: g(a, "signatoryDate") },
      ],
    },
    {
      heading: "For HR use only - asset return",
      rows: [
        { label: "Date of return", value: g(r, "dateOfReturn") },
        { label: "Condition at return", value: g(r, "conditionAtReturn") },
        { label: "Damage observed", value: g(r, "damageObserved") },
        { label: "Amount recoverable", value: g(r, "amountRecoverable") },
        { label: "Verified by (HR)", value: g(r, "verifiedBy") },
      ],
    },
  ]);
}
