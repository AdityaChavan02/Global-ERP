import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { FileText, Eye, Download, ArrowLeft, Plus, Copy, Check, ExternalLink } from "lucide-react";
import OnboardingFormModal, { FormState, StoredOnboardingForm, OnboardingSubmission } from "./OnboardingFormModal";
import logo from "../../imports/image-1.png";
import {
  getAllOnboardingSubmissions,
  getAllESISubmissions,
  getAllEPFSubmissions,
  getAllNominationSubmissions,
  submitOnboardingFormToBackend,
  updateESIStatus,
  updateEPFStatus,
  updateNominationStatus
} from "../services/formSubmissionApi";
import { getEmployees, approveOnboardingForm } from "../services/adminApi";

interface AssetRow {
  assetName: string;
  assetId: string;
  dateAssigned: string;
  dateExpires: string;
  description: string;
}

interface AssetAssignment {
  id: string;
  submittedAt: string;
  employeeId: string;
  employeeName: string;
  assets: AssetRow[];
}

interface MasterRecord {
  id: string;
  savedAt: string;
  form: StoredOnboardingForm;
}

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

const escapeAttr = (value: string) => escapeHtml(value).replace(/"/g, "&quot;");

const ensureRows = <T,>(rows: T[] | undefined, length: number, factory: () => T) => {
  const safe = rows ? [...rows] : [];
  while (safe.length < length) safe.push(factory());
  return safe.slice(0, length);
};

const toFormState = (stored: StoredOnboardingForm): FormState => ({
  ...stored,
  photo: null,
  photoDataUrl: stored.photoDataUrl ?? null,
});

const formatDate = (value?: string) => value ?? "";

const buildEmployeeFormHtml = (form: StoredOnboardingForm) => {
  const family = ensureRows(form.family, 8, () => ({ relation: "", fullName: "", occupation: "", dob: "", bloodGroup: "" }));
  const education = ensureRows(form.education, 4, () => ({ course: "", institute: "", yearFrom: "", yearTo: "", grade: "" }));
  const training = ensureRows(form.training, 3, () => ({ institute: "", program: "", location: "", datesAttended: "", conductedBy: "" }));
  const employment = ensureRows(form.employment, 6, () => ({ organization: "", location: "", designation: "", ctc: "", from: "", to: "" }));
  const languages = ensureRows(form.languages, 5, () => ({ language: "", read: false, write: false, speak: false }));
  const references = ensureRows(form.references, 3, () => ({ name: "", designation: "", phone: "" }));
  const photoHtml = form.photoDataUrl
    ? `<img src="${form.photoDataUrl}" alt="Photograph" />`
    : `<span>PHOTOGRAPH</span>`;

  return `
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0"/>
<title>COMPANY Design Pvt Ltd – Employee Information Form</title>
<style>
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: Arial, sans-serif; font-size: 12.5px; color: #000; background: #fff; }
  .screen-wrapper { display: flex; flex-direction: column; align-items: center; padding: 0; gap: 0; }
  .page { width: 780px; background: #fff; border: 2px solid #000; padding: 28px 32px 36px; position: relative; box-sizing: border-box; }
  input[type="text"], input[type="date"], input[type="email"], select, textarea {
    width: 100%; border: none; outline: none; font-size: 12px;
    font-family: Arial, sans-serif; padding: 2px 2px; background: transparent; color: #000;
  }
  textarea { resize: vertical; min-height: 30px; }
  input[type="checkbox"] { cursor: pointer; }
  .header-row { display: flex; align-items: flex-start; justify-content: space-between; margin-bottom: 10px; }
  .logo-area { display: flex; flex-direction: column; gap: 2px; }
  .logo-area img { height: 34px; width: auto; object-fit: contain; }
  .logo-sub { font-size: 9.5px; color: #888; letter-spacing: 2px; }
  .company-center { text-align: center; flex: 1; padding-top: 4px; }
  .company-name { font-size: 12.5px; font-weight: bold; }
  .form-title { font-size: 21.5px; font-weight: 900; letter-spacing: 1px; margin-top: 2px; }
  .photo-box { width: 90px; height: 100px; border: 1px solid #000; display: flex; align-items: center; justify-content: center; font-size: 10.5px; text-align: center; flex-shrink: 0; position: relative; }
  .photo-box img { width: 100%; height: 100%; object-fit: cover; }
  .form-table { width: 100%; border-collapse: collapse; border: 1px solid #000; margin-bottom: 28px !important; }
  .form-table td, .form-table th { border: 1px solid #000; padding: 3px 5px; vertical-align: middle; }
  .form-table .section-head { background: #c0c0c0; text-align: center; font-weight: bold; font-size: 12.5px; letter-spacing: 0.5px; padding: 4px; }
  .form-table .label-cell { font-weight: bold; font-size: 11.5px; white-space: nowrap; width: 110px; }
  .form-table .value-cell { min-width: 80px; }
  .yellow-th { background: #ffff99; font-weight: bold; font-size: 11.5px; text-align: center; }
  .pg-title { text-align: center; font-size: 17.5px; font-weight: 900; margin-bottom: 12px; letter-spacing: 0.5px; }
  .declaration-text { font-size: 11.5px; text-align: center; font-weight: bold; margin: 8px 0 4px; padding: 0 10px; line-height: 1.6; }
  .office-table td { border: none; padding: 4px 6px; font-size: 12px; }
  .sig-line { border-bottom: 1px solid #000; display: inline-block; min-width: 160px; }
  .sig-block { text-align: center; font-size: 11.5px; margin-top: 4px; }
  .auth-block { text-align: center; font-size: 12px; margin-top: 6px; font-weight: bold; }
  .page-footer { display: flex; justify-content: space-between; font-size: 10.5px; color: #555; position: absolute; bottom: 8px; left: 32px; right: 32px; }
  @media print {
    @page {
      size: A4;
      margin: 5mm;
    }
    body {
      background: #fff !important;
      margin: 0 !important;
      padding: 0 !important;
    }
    .screen-wrapper {
      padding: 0 !important;
      gap: 0 !important;
    }
    .page {
      width: 200mm !important;
      height: 287mm !important;
      margin: 0 auto !important;
      border: 2px solid #000 !important;
      padding: 10mm 12mm 14mm 12mm !important;
      page-break-after: always !important;
      page-break-inside: avoid !important;
      box-shadow: none !important;
      box-sizing: border-box !important;
      position: relative !important;
      display: flex !important;
      flex-direction: column !important;
      justify-content: flex-start !important;
      gap: 15px !important;
    }
    .page:last-child {
      page-break-after: avoid !important;
    }
    input[type="text"], input[type="date"], input[type="email"], select, textarea {
      border-bottom: none !important;
    }
    .page-footer {
      position: absolute !important;
      bottom: 8mm !important;
      left: 12mm !important;
      right: 12mm !important;
      margin: 0 !important;
    }
    .form-table {
      margin-bottom: 12px !important;
    }
    .form-table td, .form-table th {
      padding: 3px 5px !important;
      font-size: 11px !important;
    }
  }
</style>
</head>
<body>
<div class="screen-wrapper">
  <div class="page" id="page1">
    <div class="header-row">
      <div class="logo-area">
        <img src="${logo}" alt="COMPANY logo"/>
      </div>
      <div class="company-center">
        <div class="company-name">[Company Name]</div>
        <div class="form-title">EMPLOYEE INFORMATION FORM</div>
      </div>
      <div class="photo-box">${photoHtml}</div>
    </div>

    <table class="form-table">
      <colgroup>
        <col style="width:14%"/><col style="width:26%"/><col style="width:20%"/><col style="width:26%"/><col style="width:14%"/>
      </colgroup>
      <tr>
        <td class="label-cell">Name</td>
        <td colspan="4"><input type="text" value="${escapeAttr(form.name || "")}"/></td>
      </tr>
      <tr>
        <td class="label-cell">Nationality</td>
        <td class="value-cell"><input type="text" value="${escapeAttr(form.nationality || "")}"/></td>
        <td class="label-cell">Employee Number</td>
        <td colspan="2" class="value-cell"><input type="text" value="${escapeAttr(form.employeeNumber || "")}"/></td>
      </tr>
      <tr>
        <td class="label-cell">Reporting Manager</td>
        <td class="value-cell"><input type="text" value="${escapeAttr(form.reportingManager || "")}"/></td>
        <td class="label-cell">Department</td>
        <td colspan="2" class="value-cell"><input type="text" value="${escapeAttr(form.department || "")}"/></td>
      </tr>
      <tr>
        <td class="label-cell">Date of Birth</td>
        <td class="value-cell"><input type="date" value="${escapeAttr(formatDate(form.dateOfBirth))}"/></td>
        <td class="label-cell">Grade</td>
        <td colspan="2" class="value-cell"><input type="text" value="${escapeAttr(form.grade || "")}"/></td>
      </tr>
      <tr>
        <td class="label-cell">Marital Status</td>
        <td class="value-cell"><input type="text" value="${escapeAttr(form.maritalStatus || "")}"/></td>
        <td class="label-cell">Designation</td>
        <td colspan="2" class="value-cell"><input type="text" value="${escapeAttr(form.designation || "")}"/></td>
      </tr>
      <tr>
        <td class="label-cell">PAN No.</td>
        <td class="value-cell"><input type="text" value="${escapeAttr(form.panNo || "")}"/></td>
        <td class="label-cell">Blood Group</td>
        <td colspan="2" class="value-cell"><input type="text" value="${escapeAttr(form.bloodGroup || "")}"/></td>
      </tr>
      <tr>
        <td class="label-cell">Aadhaar</td>
        <td class="value-cell"><input type="text" value="${escapeAttr(form.aadhaar || "")}"/></td>
        <td class="label-cell">Wedding Anniversary</td>
        <td colspan="2" class="value-cell"><input type="date" value="${escapeAttr(formatDate(form.weddingAnniversary))}"/></td>
      </tr>

      <tr><td colspan="5" class="section-head">ADDRESS</td></tr>
      <tr>
        <td colspan="2" class="label-cell" style="font-style:italic; font-weight:bold;">PRESENT</td>
        <td colspan="3" class="label-cell" style="font-style:italic; font-weight:bold;">PERMANENT</td>
      </tr>
      <tr>
        <td colspan="2"><textarea rows="2">${escapeHtml(form.presentAddress || "")}</textarea></td>
        <td colspan="3"><textarea rows="2">${escapeHtml(form.permanentAddress || "")}</textarea></td>
      </tr>
      <tr>
        <td class="label-cell" style="font-style:italic;">Telephone No:</td>
        <td><input type="text" value="${escapeAttr(form.presentTelephone || "")}"/></td>
        <td class="label-cell" style="font-style:italic;">Telephone No:</td>
        <td colspan="2"><input type="text" value="${escapeAttr(form.permanentTelephone || "")}"/></td>
      </tr>
      <tr>
        <td class="label-cell" style="font-style:italic;">Mobile No:</td>
        <td><input type="text" value="${escapeAttr(form.presentMobile || "")}"/></td>
        <td class="label-cell" style="font-style:italic;">Mobile No:</td>
        <td colspan="2"><input type="text" value="${escapeAttr(form.permanentMobile || "")}"/></td>
      </tr>
      <tr>
        <td class="label-cell" style="font-style:italic;">Personal Email ID –</td>
        <td><input type="email" value="${escapeAttr(form.presentEmail || "")}"/></td>
        <td class="label-cell" style="font-style:italic;">Personal Email ID –</td>
        <td colspan="2"><input type="email" value="${escapeAttr(form.permanentEmail || "")}"/></td>
      </tr>

      <tr><td colspan="5" class="section-head">EMERGENCY CONTACT DETAILS</td></tr>
      <tr>
        <td class="label-cell">Contact Person</td>
        <td><input type="text" value="${escapeAttr(form.emergencyContactPerson || "")}"/></td>
        <td class="label-cell">Mobile No.</td>
        <td colspan="2"><input type="text" value="${escapeAttr(form.emergencyMobile || "")}"/></td>
      </tr>
      <tr>
        <td class="label-cell" style="font-style:italic;">ADDRESS</td>
        <td colspan="4"><textarea rows="2">${escapeHtml(form.emergencyAddress || "")}</textarea></td>
      </tr>

      <tr><td colspan="5" class="section-head">FAMILY PARTICULARS</td></tr>
      <tr>
        <th class="yellow-th">Relation</th>
        <th class="yellow-th">Full Name</th>
        <th class="yellow-th">Occupation</th>
        <th class="yellow-th">Date of Birth</th>
        <th class="yellow-th">Blood Group</th>
      </tr>
      ${family.map((m) => `
        <tr>
          <td style="font-weight:bold; white-space:nowrap; padding:3px 5px;">${escapeHtml(m.relation || "")}</td>
          <td style="padding:2px;"><input type="text" value="${escapeAttr(m.fullName || "")}"/></td>
          <td style="padding:2px;"><input type="text" value="${escapeAttr(m.occupation || "")}"/></td>
          <td style="padding:2px;"><input type="date" value="${escapeAttr(formatDate(m.dob))}"/></td>
          <td style="padding:2px;"><input type="text" value="${escapeAttr(m.bloodGroup || "")}"/></td>
        </tr>
      `).join("")}
    </table>

    <div class="page-footer">
      <span>Confidential</span><span>Page 1 of 4</span>
    </div>
  </div>

  <div class="page" id="page2">
    <div class="pg-title">EMPLOYEE INFORMATION FORM</div>

    <table class="form-table" style="margin-bottom:10px;">
      <tr><td colspan="5" class="section-head">EDUCATIONAL QUALIFICATIONS&nbsp;<span style="font-weight:normal;">(Beginning with most recent qualification)</span></td></tr>
      <tr>
        <th class="yellow-th">Course / Degree / Specialization</th>
        <th class="yellow-th">Name and Location of Institute</th>
        <th class="yellow-th" colspan="2">Year</th>
        <th class="yellow-th">Grade / Percentage</th>
      </tr>
      <tr>
        <td></td><td></td>
        <td class="yellow-th" style="font-size:9px; width:7%;">From</td>
        <td class="yellow-th" style="font-size:9px; width:7%;">To</td>
        <td></td>
      </tr>
      ${education.map((row) => `
        <tr>
          <td><input type="text" value="${escapeAttr(row.course || "")}"/></td>
          <td><input type="text" value="${escapeAttr(row.institute || "")}"/></td>
          <td><input type="text" value="${escapeAttr(row.yearFrom || "")}"/></td>
          <td><input type="text" value="${escapeAttr(row.yearTo || "")}"/></td>
          <td><input type="text" value="${escapeAttr(row.grade || "")}"/></td>
        </tr>
      `).join("")}
    </table>

    <table class="form-table" style="margin-bottom:10px;">
      <tr><td colspan="5" class="section-head">RELEVANT TRAINING: List the various Development Programs / Professional training courses attended</td></tr>
      <tr>
        <th class="yellow-th">Institute / Organization</th>
        <th class="yellow-th">Training / Development Program attended</th>
        <th class="yellow-th">Location</th>
        <th class="yellow-th">Dates attended</th>
        <th class="yellow-th">Conducted by</th>
      </tr>
      ${training.map((row) => `
        <tr>
          <td><input type="text" value="${escapeAttr(row.institute || "")}"/></td>
          <td><input type="text" value="${escapeAttr(row.program || "")}"/></td>
          <td><input type="text" value="${escapeAttr(row.location || "")}"/></td>
          <td><input type="text" value="${escapeAttr(row.datesAttended || "")}"/></td>
          <td><input type="text" value="${escapeAttr(row.conductedBy || "")}"/></td>
        </tr>
      `).join("")}
    </table>

    <table class="form-table">
      <tr><td colspan="7" class="section-head">EMPLOYMENT HISTORY</td></tr>
      <tr>
        <th class="yellow-th">Sl No</th>
        <th class="yellow-th">Name of the Organization</th>
        <th class="yellow-th">Location</th>
        <th class="yellow-th">Designation</th>
        <th class="yellow-th">Annual CTC</th>
        <th class="yellow-th" colspan="2">Duration</th>
      </tr>
      <tr>
        <td></td><td></td><td></td><td></td><td></td>
        <td class="yellow-th" style="font-size:9px; width:8%;">To</td>
        <td class="yellow-th" style="font-size:9px; width:8%;">From</td>
      </tr>
      ${employment.map((row, idx) => `
        <tr>
          <td style="text-align:center;">${idx + 1}</td>
          <td><input type="text" value="${escapeAttr(row.organization || "")}"/></td>
          <td><input type="text" value="${escapeAttr(row.location || "")}"/></td>
          <td><input type="text" value="${escapeAttr(row.designation || "")}"/></td>
          <td><input type="text" value="${escapeAttr(row.ctc || "")}"/></td>
          <td><input type="text" value="${escapeAttr(row.to || "")}"/></td>
          <td><input type="text" value="${escapeAttr(row.from || "")}"/></td>
        </tr>
      `).join("")}
    </table>

    <div class="page-footer"><span>Confidential</span><span>Page 2 of 4</span></div>
  </div>

  <div class="page" id="page3">
    <div class="pg-title">EMPLOYEE INFORMATION FORM</div>

    <table class="form-table" style="margin-bottom:10px;">
      <tr><td colspan="4" class="section-head">PASSPORT / DRIVING DETAILS</td></tr>
      <tr>
        <th class="yellow-th" colspan="2">Passport Details</th>
        <th class="yellow-th" colspan="2">Driving License Details</th>
      </tr>
      <tr>
        <td class="label-cell" style="width:14%; font-style:italic;">Passport No.</td>
        <td style="width:36%;"><input type="text" value="${escapeAttr(form.passportNo || "")}"/></td>
        <td class="label-cell" style="width:18%; font-style:italic;">Driving License No.</td>
        <td><input type="text" value="${escapeAttr(form.licenseNo || "")}"/></td>
      </tr>
      <tr>
        <td class="label-cell" style="font-style:italic;">Issue Date</td>
        <td><input type="date" value="${escapeAttr(formatDate(form.passportIssueDate))}"/></td>
        <td class="label-cell" style="font-style:italic;">Issue Date</td>
        <td><input type="date" value="${escapeAttr(formatDate(form.licenseIssueDate))}"/></td>
      </tr>
      <tr>
        <td class="label-cell" style="font-style:italic;">Expiry Date</td>
        <td><input type="date" value="${escapeAttr(formatDate(form.passportExpiry))}"/></td>
        <td class="label-cell" style="font-style:italic;">Expiry Date</td>
        <td><input type="date" value="${escapeAttr(formatDate(form.licenseExpiry))}"/></td>
      </tr>
      <tr>
        <td class="label-cell" style="font-style:italic;">Place / Country of issue</td>
        <td><input type="text" value="${escapeAttr(form.passportIssuedAt || "")}"/></td>
        <td class="label-cell" style="font-style:italic;">Place / Country of Issue</td>
        <td><input type="text" value="${escapeAttr(form.licenseIssuedAt || "")}"/></td>
      </tr>
    </table>

    <table class="form-table" style="margin-bottom:10px;">
      <tr><td colspan="2" class="section-head">ADDITIONAL INFORMATION</td></tr>
      <tr>
        <td class="label-cell" style="font-weight:bold; width:30%;">Computer Proficiency</td>
        <td><textarea rows="2">${escapeHtml(form.computerProficiency || "")}</textarea></td>
      </tr>
      <tr>
        <td class="label-cell" style="font-weight:bold;">Special Training</td>
        <td><textarea rows="2">${escapeHtml(form.specialTraining || "")}</textarea></td>
      </tr>
      <tr>
        <td class="label-cell" style="font-weight:bold;">Thesis / Project Undertaken</td>
        <td><textarea rows="2">${escapeHtml(form.thesisProject || "")}</textarea></td>
      </tr>
      <tr>
        <td class="label-cell" style="font-weight:bold;">Any other information you would like to give</td>
        <td><textarea rows="2">${escapeHtml(form.otherInfo || "")}</textarea></td>
      </tr>
    </table>

    <table class="form-table">
      <tr><td colspan="4" class="section-head">LANGUAGES KNOWN</td></tr>
      <tr>
        <th class="yellow-th" style="width:40%;">Language</th>
        <th class="yellow-th">Read</th>
        <th class="yellow-th">Write</th>
        <th class="yellow-th">Speak</th>
      </tr>
      ${languages.map((row) => `
        <tr>
          <td><input type="text" value="${escapeAttr(row.language || "")}"/></td>
          <td style="text-align:center;"><input type="checkbox" ${row.read ? "checked" : ""} /></td>
          <td style="text-align:center;"><input type="checkbox" ${row.write ? "checked" : ""} /></td>
          <td style="text-align:center;"><input type="checkbox" ${row.speak ? "checked" : ""} /></td>
        </tr>
      `).join("")}
    </table>

    <div class="page-footer"><span>Confidential</span><span>Page 3 of 4</span></div>
  </div>

  <div class="page" id="page4">
    <div class="pg-title">EMPLOYEE INFORMATION FORM</div>

    <table class="form-table" style="margin-bottom:10px;">
      <tr><td colspan="2" class="section-head">OTHER INFORMATION</td></tr>
      <tr>
        <td class="label-cell" style="width:55%;">Hobbies &amp; Interest</td>
        <td><input type="text" value="${escapeAttr(form.hobbies || "")}"/></td>
      </tr>
      <tr>
        <td>Are you convicted for any crime?</td>
        <td style="text-align:center;">
          <label><input type="radio" ${form.crimeConvicted === "Yes" ? "checked" : ""}/> Yes</label>&nbsp;&nbsp;
          <label><input type="radio" ${form.crimeConvicted === "No" ? "checked" : ""}/> No</label>
        </td>
      </tr>
      <tr>
        <td>If 'yes', please give details</td>
        <td><input type="text" value="${escapeAttr(form.crimeDetails || "")}"/></td>
      </tr>
      <tr>
        <td>Are you suffering from any major illness?</td>
        <td style="text-align:center;">
          <label><input type="radio" ${form.majorIllness === "Yes" ? "checked" : ""}/> Yes</label>&nbsp;&nbsp;
          <label><input type="radio" ${form.majorIllness === "No" ? "checked" : ""}/> No</label>
        </td>
      </tr>
      <tr>
        <td>If 'yes', please give details</td>
        <td><input type="text" value="${escapeAttr(form.illnessDetails || "")}"/></td>
      </tr>
      <tr>
        <td>Had you applied in our company in past?</td>
        <td style="text-align:center;">
          <label><input type="radio" ${form.appliedBefore === "Yes" ? "checked" : ""}/> Yes</label>&nbsp;&nbsp;
          <label><input type="radio" ${form.appliedBefore === "No" ? "checked" : ""}/> No</label>
        </td>
      </tr>
      <tr>
        <td>If 'yes', you were interviewed for which position?</td>
        <td><input type="text" value="${escapeAttr(form.appliedForPosition || "")}"/></td>
      </tr>
    </table>

    <table class="form-table" style="margin-bottom:10px;">
      <tr><td colspan="4" class="section-head">REFERENCES ( other than relatives)</td></tr>
      <tr>
        <th class="yellow-th" style="width:6%;">S No.</th>
        <th class="yellow-th">Name &amp; Address</th>
        <th class="yellow-th">Designation &amp;Organization</th>
        <th class="yellow-th">Phone No/ E-mail</th>
      </tr>
      ${references.map((row, idx) => `
        <tr>
          <td style="text-align:center;">${idx + 1}</td>
          <td><input type="text" value="${escapeAttr(row.name || "")}"/></td>
          <td><input type="text" value="${escapeAttr(row.designation || "")}"/></td>
          <td><input type="text" value="${escapeAttr(row.phone || "")}"/></td>
        </tr>
      `).join("")}
    </table>

    <div style="text-align:center; font-size:12px; font-weight:bold; margin-bottom:6px; letter-spacing:0.5px;">DECLARATION</div>
    <div class="declaration-text">
      I hereby solemnly declare that the information furnished above, is true and if found incorrect, &nbsp; even<br/>
      after appointment, my services may be terminated without prior notice, as breach of trust.
    </div>

    <table class="office-table" style="width:100%; margin-top:10px;">
      <tr>
        <td style="width:50%;">Place :&nbsp; <span class="sig-line" style="min-width:120px;"><input type="text" value="${escapeAttr(form.place || "")}" style="width:120px;"/></span></td>
        <td style="text-align:right; padding-right:20px;">
          <div style="display:inline-block; text-align:right;">
            <span class="sig-line" style="min-width:180px;">&nbsp;</span>
          </div>
        </td>
      </tr>
      <tr>
        <td>Date :&nbsp; <span class="sig-line" style="min-width:120px;"><input type="date" value="${escapeAttr(formatDate(form.date))}" style="width:120px;"/></span></td>
        <td style="text-align:center; font-size:10px;">Signature of Applicant</td>
      </tr>
    </table>

    <table class="form-table" style="margin-top:14px;">
      <tr><td colspan="4" class="section-head">FOR OFFICE USE ONLY</td></tr>
      <tr>
        <td>Interviewed on <input type="text" style="width:100px;"/></td>
        <td colspan="3">Selected / Not Selected &nbsp; <input type="text" style="width:80px;"/></td>
      </tr>
      <tr>
        <td>Selected as <input type="text" style="width:100px;"/></td>
        <td>in <input type="text" style="width:80px;"/></td>
        <td colspan="2">Dept. <input type="text" style="width:80px;"/></td>
      </tr>
      <tr>
        <td colspan="2">Salary offered Rs. <input type="text" style="width:100px;"/></td>
        <td colspan="2">Per annum CTC. <input type="text" style="width:80px;"/></td>
      </tr>
      <tr>
        <td>Will Join on <input type="date" style="width:110px;"/></td>
        <td colspan="3">Remarks <input type="text" style="width:200px;"/></td>
      </tr>
    </table>

    <div class="auth-block" style="margin-top:20px;">Authorized Signatory</div>

    <div class="page-footer"><span>Confidential</span><span>Page 4 of 4</span></div>
  </div>
</div>
<script>
  window.onload = function() { setTimeout(function() { window.print(); }, 400); };
</script>
</body>
</html>
`;
};

export default function AdminDashboard() {
  const [tab, setTab] = useState<"onboarding" | "master" | "assets">("onboarding");
  const [onboarding, setOnboarding] = useState<OnboardingSubmission[]>([]);
  const [masterData, setMasterData] = useState<MasterRecord[]>([]);
  const [assets] = useState<AssetAssignment[]>([]);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [activeSubmission, setActiveSubmission] = useState<OnboardingSubmission | null>(null);

  // Link Generator State
  const [candidates, setCandidates] = useState<{ id: string; name: string; email: string; department: string; createdAt: string }[]>([]);
  const [esiForms, setEsiForms] = useState<any[]>([]);
  const [epfForms, setEpfForms] = useState<any[]>([]);
  const [nomForms, setNomForms] = useState<any[]>([]);

  const [newCandName, setNewCandName] = useState("");
  const [newCandEmail, setNewCandEmail] = useState("");
  const [newCandDept, setNewCandDept] = useState("");
  const [copiedLinkKey, setCopiedLinkKey] = useState<string | null>(null);
  const [generatedLinks, setGeneratedLinks] = useState<{
    portal: string;
    onboarding: string;
    esi: string;
    epf: string;
    nomination: string;
  } | null>(null);
  const [emailSending, setEmailSending] = useState(false);
  const [emailSent, setEmailSent] = useState(false);

  const loadData = async () => {
    try {
      const [onbRes, masterRes, esiRes, epfRes, nomRes] = await Promise.all([
        getAllOnboardingSubmissions(),
        getEmployees(),
        getAllESISubmissions(),
        getAllEPFSubmissions(),
        getAllNominationSubmissions()
      ]);

      if (onbRes.success) {
        setOnboarding(onbRes.data.map((s: any) => ({
          id: s.id,
          name: s.name,
          email: s.email,
          department: s.department,
          status: s.status === "Approved" ? "Saved" : "Pending",
          submittedAt: s.submittedAt,
          form: s.formData || {},
        })));

        setCandidates(onbRes.data.map((s: any) => ({
          id: s.id,
          name: s.name,
          email: s.email,
          department: s.department,
          createdAt: s.submittedAt,
        })));
      }

      if (esiRes.success) setEsiForms(esiRes.data);
      if (epfRes.success) setEpfForms(epfRes.data);
      if (nomRes.success) setNomForms(nomRes.data);

      setMasterData(masterRes.map((m: any) => ({
        id: m.EMPNO,
        savedAt: m.created_at || m.updated_at,
        form: { ...m, employeeNumber: m.EMPNO },
      })));
    } catch (err) {
      console.error("Failed to load data:", err);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleGenerateLinks = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCandName.trim() || !newCandEmail.trim()) return;

    const candId = "cand_" + Date.now();

    try {
      await submitOnboardingFormToBackend(candId, {
        name: newCandName,
        presentEmail: newCandEmail,
        department: newCandDept || "Engineering"
      });
      await loadData();
    } catch (err) {
      alert("Failed to create candidate in backend.");
      return;
    }

    const origin = window.location.origin;
    setGeneratedLinks({
      portal: `${origin}/candidate-portal?candidateId=${candId}`,
      onboarding: `${origin}/candidate-portal?candidateId=${candId}`,
      esi: `${origin}/esi-form?candidateId=${candId}`,
      epf: `${origin}/epf-form?candidateId=${candId}`,
      nomination: `${origin}/nomination-form?candidateId=${candId}`,
    });

    // Keep email and name for sending email - don't clear them
    // Only clear on successful email send
    // setNewCandName("");
    // setNewCandEmail("");
    // setNewCandDept("");
  };

  const copyToClipboard = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedLinkKey(key);
    setTimeout(() => setCopiedLinkKey(null), 2000);
  };

  const sendCandidateLinksEmail = async () => {
    if (!generatedLinks || !newCandEmail || !newCandName) {
      alert("Please generate links first and ensure candidate email is filled");
      return;
    }

    setEmailSending(true);
    try {
      const response = await fetch("/api/mail/admin/send-candidate-links", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: newCandEmail,
          candidateName: newCandName,
          department: newCandDept || "Engineering",
          links: generatedLinks,
        }),
      });

      if (response.ok) {
        setEmailSent(true);
        setTimeout(() => {
          setEmailSent(false);
          setGeneratedLinks(null);
          // Clear fields after successful send
          setNewCandName("");
          setNewCandEmail("");
          setNewCandDept("");
        }, 3000);
      } else {
        const error = await response.json();
        alert(`Failed to send email: ${error.message}`);
      }
    } catch (error) {
      console.error("Error sending email:", error);
      alert("Error sending email. Please check your backend connection.");
    } finally {
      setEmailSending(false);
    }
  };

  const candidateRows = useMemo(() => {
    return candidates.map((cand) => {
      const submission = onboarding.find((s) => s.id === cand.id);

      const esiForm = esiForms.find((e) => e.candidateId === cand.id);
      const epfForm = epfForms.find((e) => e.candidateId === cand.id);
      const nomForm = nomForms.find((e) => e.candidateId === cand.id);

      const isSubmitted = submission && Object.keys(submission.form || {}).length > 5;

      return {
        id: cand.id,
        name: cand.name,
        email: cand.email,
        department: cand.department,
        createdAt: cand.createdAt,
        submission: isSubmitted ? submission : undefined,
        esiForm,
        epfForm,
        nomForm,
        hasEsi: !!esiForm,
        hasEpf: !!epfForm,
        hasNomination: !!nomForm,
      };
    });
  }, [candidates, onboarding, esiForms, epfForms, nomForms]);

  const pendingCount = useMemo(() => onboarding.filter((o) => o.status === "Pending").length, [onboarding]);
  const savedCount = useMemo(() => onboarding.filter((o) => o.status === "Saved").length, [onboarding]);

  const openReview = (submission: OnboardingSubmission) => {
    setActiveSubmission(submission);
    setReviewOpen(true);
  };

  const saveSubmission = async (storedForm: StoredOnboardingForm) => {
    if (!activeSubmission) return;
    try {
      const empNo = storedForm.employeeNumber || `EMP-${Date.now()}`;
      await submitOnboardingFormToBackend(activeSubmission.id, storedForm);
      await approveOnboardingForm(activeSubmission.id, empNo);
      await loadData();
      setReviewOpen(false);
    } catch (e: any) {
      alert("Failed to save to master: " + e.message);
    }
  };

  const handleGeneratePdf = (form: StoredOnboardingForm) => {
    const win = window.open("", "_blank");
    if (!win) return;
    win.document.write(buildEmployeeFormHtml(form));
    win.document.close();
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="shadow-sm" style={{ backgroundColor: "#010073" }}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between">
          <Link to="/chat" className="flex items-center gap-2 text-white hover:text-gray-200 transition-colors">
            <ArrowLeft size={20} />
            <span>Back to Dashboard</span>
          </Link>
          <div className="text-white font-semibold">Admin Dashboard</div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex flex-wrap gap-2 mb-6">
          {[
            { id: "onboarding", label: "Onboarding Pending" },
            { id: "master", label: "Master Emp Data" },
            { id: "assets", label: "IT Asset Data" },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => setTab(item.id as typeof tab)}
              className={`px-4 py-2 rounded-lg text-sm font-medium border transition-colors ${tab === item.id ? "bg-[#010073] text-white border-[#010073]" : "bg-white text-gray-700 border-gray-200 hover:border-[#010073]"}`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {tab === "onboarding" && (
          <>
            {/* ── LINK GENERATOR SECTION ── */}
            <div className="bg-white border border-gray-200 rounded-xl shadow-sm p-6 mb-6">
              <div className="flex items-center justify-between mb-4 border-b border-gray-100 pb-3">
                <div>
                  <h2 className="text-base font-bold text-[#010073]" style={{ fontFamily: "Montserrat, sans-serif" }}>
                    Candidate Onboarding Link Generator
                  </h2>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Generate secure form links for candidate onboarding. Candidates can submit forms one by one.
                  </p>
                </div>
              </div>

              <form onSubmit={handleGenerateLinks} className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">Candidate Full Name</label>
                  <input
                    type="text"
                    required
                    value={newCandName}
                    onChange={(e) => setNewCandName(e.target.value)}
                    placeholder="Enter full name"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#010073] bg-white text-gray-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">Candidate Email Address</label>
                  <input
                    type="email"
                    required
                    value={newCandEmail}
                    onChange={(e) => setNewCandEmail(e.target.value)}
                    placeholder="Enter email address"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#010073] bg-white text-gray-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">Department</label>
                  <select
                    value={newCandDept}
                    onChange={(e) => setNewCandDept(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#010073] bg-white text-gray-900"
                  >
                    <option value="Engineering">Engineering</option>
                    <option value="HR">HR</option>
                    <option value="Admin">Admin</option>
                    <option value="Procurement">Procurement</option>
                    <option value="Finance">Finance</option>
                    <option value="Operations">Operations</option>
                  </select>
                </div>
                <div>
                  <button
                    type="submit"
                    className="w-full px-4 py-2 bg-[#010073] hover:bg-[#000055] text-white font-semibold rounded-lg text-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Generate Package
                  </button>
                </div>
              </form>

              {/* Display Generated Links */}
              {generatedLinks && (
                <div className="mt-6 bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-4 animate-fade-in">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                    <h3 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
                      🎉 Onboarding Package Generated!
                    </h3>
                    <button
                      onClick={() => setGeneratedLinks(null)}
                      className="text-xs text-gray-400 hover:text-gray-600 transition-colors"
                    >
                      Clear Links
                    </button>
                  </div>

                  {/* Send Email Button - Prominent */}
                  <div className="bg-gradient-to-r from-green-50 to-emerald-50 border-2 border-green-400 rounded-xl p-4 flex items-center justify-between">
                    <div className="flex-1">
                      <div className="text-xs font-bold text-green-800 uppercase tracking-wide">
                        ✉️ Send to Candidate Email
                      </div>
                      <p className="text-xs text-green-700 mt-1">
                        Send all links to {newCandEmail} with a professional HTML email containing all forms
                      </p>
                    </div>
                    <button
                      onClick={sendCandidateLinksEmail}
                      disabled={emailSending}
                      className="px-6 py-2.5 bg-green-600 hover:bg-green-700 disabled:bg-green-400 text-white font-bold rounded-lg text-sm flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {emailSending ? (
                        <>
                          <div className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full"></div>
                          Sending...
                        </>
                      ) : emailSent ? (
                        <>
                          <Check className="w-4 h-4" />
                          Email Sent!
                        </>
                      ) : (
                        <>
                          <FileText className="w-4 h-4" />
                          Send Email
                        </>
                      )}
                    </button>
                  </div>

                  <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 flex flex-col md:flex-row items-center justify-between gap-4">
                    <div className="flex-1">
                      <div className="text-xs font-bold text-blue-800 uppercase tracking-wide">
                        🌟 Consolidated Onboarding Portal (Recommended)
                      </div>
                      <p className="text-xs text-blue-600 mt-1">
                        Send this single link. The candidate can access and submit all 4 forms from this portal!
                      </p>
                      <div className="font-mono text-xs bg-white border border-blue-100 px-3 py-1.5 rounded-lg text-blue-900 break-all select-all mt-2 max-w-full">
                        {generatedLinks.portal}
                      </div>
                    </div>
                    <div className="flex gap-2 shrink-0">
                      <button
                        onClick={() => copyToClipboard(generatedLinks.portal, "portal")}
                        className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        {copiedLinkKey === "portal" ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedLinkKey === "portal" ? "Copied!" : "Copy"}
                      </button>
                      <a
                        href={generatedLinks.portal}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3 py-1.5 border border-blue-300 text-blue-600 hover:bg-blue-50 text-xs font-semibold rounded-lg flex items-center gap-1 transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Open
                      </a>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="text-xs font-bold text-gray-500 uppercase tracking-wider">
                      Or Send Individual Form Links:
                    </div>
                    {[
                      { key: "onb", label: "1. Onboarding Info Form", url: generatedLinks.onboarding },
                      { key: "esi", label: "2. ESI Form - 1", url: generatedLinks.esi },
                      { key: "epf", label: "3. EPF New Form No. 11", url: generatedLinks.epf },
                      { key: "nom", label: "4. Nomination Form (Form 2)", url: generatedLinks.nomination },
                    ].map((item) => (
                      <div key={item.key} className="flex flex-col md:flex-row md:items-center justify-between gap-2 p-2.5 bg-white border border-gray-150 rounded-lg text-xs hover:border-gray-300 transition-all">
                        <span className="font-medium text-gray-700 shrink-0">{item.label}</span>
                        <div className="font-mono text-gray-500 break-all select-all flex-1 md:mx-4 bg-gray-50/50 px-2 py-0.5 rounded border border-gray-100 max-w-full">
                          {item.url}
                        </div>
                        <div className="flex gap-1.5 shrink-0 self-end md:self-auto">
                          <button
                            onClick={() => copyToClipboard(item.url, item.key)}
                            className="p-1.5 text-gray-500 hover:text-gray-800 hover:bg-gray-100 rounded transition-all cursor-pointer"
                            title="Copy link"
                          >
                            {copiedLinkKey === item.key ? <Check className="w-3.5 h-3.5 text-green-600" /> : <Copy className="w-3.5 h-3.5" />}
                          </button>
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noreferrer"
                            className="p-1.5 text-gray-500 hover:text-gray-800 hover:bg-gray-100 rounded transition-all"
                            title="Open link"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* ── STATS SECTION ── */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
              <div className="bg-yellow-50 border-2 border-yellow-200 rounded-xl p-4 shadow-sm">
                <p className="text-xs font-semibold text-yellow-700 uppercase tracking-wide">Pending Review</p>
                <p className="text-3xl font-bold text-yellow-900 mt-1">{pendingCount}</p>
              </div>
              <div className="bg-green-50 border-2 border-green-200 rounded-xl p-4 shadow-sm">
                <p className="text-xs font-semibold text-green-700 uppercase tracking-wide">Saved to Master</p>
                <p className="text-3xl font-bold text-green-900 mt-1">{savedCount}</p>
              </div>
            </div>

            {/* ── WORKFLOWS STATUS TRACKER TABLE ── */}
            <div className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead style={{ backgroundColor: "#010073" }}>
                    <tr>
                      <th className="px-4 py-3.5 text-left text-white font-bold uppercase tracking-wider text-xs">Candidate</th>
                      <th className="px-4 py-3.5 text-left text-white font-bold uppercase tracking-wider text-xs">Department</th>
                      <th className="px-4 py-3.5 text-left text-white font-bold uppercase tracking-wider text-xs">Onboarding Form</th>
                      <th className="px-4 py-3.5 text-left text-white font-bold uppercase tracking-wider text-xs">ESI Form 1</th>
                      <th className="px-4 py-3.5 text-left text-white font-bold uppercase tracking-wider text-xs">EPF Form 11</th>
                      <th className="px-4 py-3.5 text-left text-white font-bold uppercase tracking-wider text-xs">Nomination (Form 2)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-150">
                    {candidateRows.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-12 text-center text-sm text-gray-400">
                          No active onboarding workflows found. Use the generator above to start!
                        </td>
                      </tr>
                    ) : (
                      candidateRows.map((row) => (
                        <tr key={row.id} className="hover:bg-slate-50/50 transition-colors">
                          {/* Candidate info */}
                          <td className="px-4 py-3">
                            <div className="font-semibold text-gray-900 text-sm">{row.name}</div>
                            <div className="text-xs text-gray-500 mt-0.5">{row.email}</div>
                          </td>

                          {/* Dept */}
                          <td className="px-4 py-3 text-gray-600 text-xs font-medium">
                            {row.department}
                          </td>

                          {/* 1. Onboarding Form status */}
                          <td className="px-4 py-3">
                            {row.submission ? (
                              <div className="flex flex-col gap-1.5">
                                <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border max-w-max ${row.submission.status === "Saved" ? "bg-green-50 text-green-700 border-green-200" : "bg-yellow-50 text-yellow-700 border-yellow-200"}`}>
                                  {row.submission.status === "Saved" ? "Saved to Master" : "Submitted"}
                                </span>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    onClick={() => openReview(row.submission!)}
                                    className="text-[10px] text-blue-600 hover:text-blue-800 font-semibold underline flex items-center gap-0.5 cursor-pointer"
                                  >
                                    <Eye className="w-3 h-3" /> Review
                                  </button>
                                  {row.submission.status === "Saved" && (
                                    <button
                                      onClick={() => handleGeneratePdf(row.submission!.form)}
                                      className="text-[10px] text-green-600 hover:text-green-800 font-semibold underline flex items-center gap-0.5 cursor-pointer"
                                    >
                                      <FileText className="w-3 h-3" /> PDF
                                    </button>
                                  )}
                                </div>
                              </div>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-gray-50 text-gray-400 border border-gray-150">
                                Pending Form
                              </span>
                            )}
                          </td>

                          {/* 2. ESI Form status */}
                          <td className="px-4 py-3">
                            {row.hasEsi ? (
                              <div className="flex flex-col gap-1.5">
                                <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border max-w-max ${row.esiForm?.status === "Approved" ? "bg-green-50 text-green-700 border-green-200" : "bg-yellow-50 text-yellow-700 border-yellow-200"}`}>
                                  {row.esiForm?.status === "Approved" ? "Checked" : "Submitted"}
                                </span>
                                <div className="flex items-center gap-1.5">
                                  <a
                                    href={`/esi-form?candidateId=${row.id}&review=true`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-[10px] text-blue-600 hover:text-blue-800 font-semibold underline flex items-center gap-0.5"
                                  >
                                    <Eye className="w-3 h-3" /> Review &amp; PDF
                                  </a>
                                  {row.esiForm?.status !== "Approved" && (
                                    <button
                                      onClick={async () => {
                                        try {
                                          await updateESIStatus(row.esiForm.id, "Approved");
                                          await loadData();
                                        } catch(e: any) { alert("Failed to check form"); }
                                      }}
                                      className="text-[10px] text-green-600 hover:text-green-800 font-semibold underline flex items-center gap-0.5 cursor-pointer"
                                    >
                                      <Check className="w-3 h-3" /> Mark Checked
                                    </button>
                                  )}
                                </div>
                              </div>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-gray-50 text-gray-400 border border-gray-150">
                                Pending Form
                              </span>
                            )}
                          </td>

                          {/* 3. EPF Form status */}
                          <td className="px-4 py-3">
                            {row.hasEpf ? (
                              <div className="flex flex-col gap-1.5">
                                <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border max-w-max ${row.epfForm?.status === "Approved" ? "bg-green-50 text-green-700 border-green-200" : "bg-yellow-50 text-yellow-700 border-yellow-200"}`}>
                                  {row.epfForm?.status === "Approved" ? "Checked" : "Submitted"}
                                </span>
                                <div className="flex items-center gap-1.5">
                                  <a
                                    href={`/epf-form?candidateId=${row.id}&review=true`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-[10px] text-blue-600 hover:text-blue-800 font-semibold underline flex items-center gap-0.5"
                                  >
                                    <Eye className="w-3 h-3" /> Review &amp; PDF
                                  </a>
                                  {row.epfForm?.status !== "Approved" && (
                                    <button
                                      onClick={async () => {
                                        try {
                                          await updateEPFStatus(row.epfForm.id, "Approved");
                                          await loadData();
                                        } catch(e: any) { alert("Failed to check form"); }
                                      }}
                                      className="text-[10px] text-green-600 hover:text-green-800 font-semibold underline flex items-center gap-0.5 cursor-pointer"
                                    >
                                      <Check className="w-3 h-3" /> Mark Checked
                                    </button>
                                  )}
                                </div>
                              </div>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-gray-50 text-gray-400 border border-gray-150">
                                Pending Form
                              </span>
                            )}
                          </td>

                          {/* 4. Nomination Form status */}
                          <td className="px-4 py-3">
                            {row.hasNomination ? (
                              <div className="flex flex-col gap-1.5">
                                <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border max-w-max ${row.nomForm?.status === "Approved" ? "bg-green-50 text-green-700 border-green-200" : "bg-yellow-50 text-yellow-700 border-yellow-200"}`}>
                                  {row.nomForm?.status === "Approved" ? "Checked" : "Submitted"}
                                </span>
                                <div className="flex items-center gap-1.5">
                                  <a
                                    href={`/nomination-form?candidateId=${row.id}&review=true`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-[10px] text-blue-600 hover:text-blue-800 font-semibold underline flex items-center gap-0.5"
                                  >
                                    <Eye className="w-3 h-3" /> Review &amp; PDF
                                  </a>
                                  {row.nomForm?.status !== "Approved" && (
                                    <button
                                      onClick={async () => {
                                        try {
                                          await updateNominationStatus(row.nomForm.id, "Approved");
                                          await loadData();
                                        } catch(e: any) { alert("Failed to check form"); }
                                      }}
                                      className="text-[10px] text-green-600 hover:text-green-800 font-semibold underline flex items-center gap-0.5 cursor-pointer"
                                    >
                                      <Check className="w-3 h-3" /> Mark Checked
                                    </button>
                                  )}
                                </div>
                              </div>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-gray-50 text-gray-400 border border-gray-150">
                                Pending Form
                              </span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

        {tab === "master" && (
          <div className="bg-white border border-gray-200 rounded-lg shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead style={{ backgroundColor: "#010073" }}>
                  <tr>
                    <th className="px-4 py-3 text-left text-white uppercase tracking-wider text-xs">Employee No.</th>
                    <th className="px-4 py-3 text-left text-white uppercase tracking-wider text-xs">Employee Name</th>
                    <th className="px-4 py-3 text-left text-white uppercase tracking-wider text-xs">Designation</th>
                    <th className="px-4 py-3 text-left text-white uppercase tracking-wider text-xs">Department</th>
                    <th className="px-4 py-3 text-left text-white uppercase tracking-wider text-xs">Saved</th>
                    <th className="px-4 py-3 text-center text-white uppercase tracking-wider text-xs">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {masterData.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-sm text-gray-500">No employees saved yet</td>
                    </tr>
                  ) : (
                    masterData.map((record) => (
                      <tr key={record.id} className="hover:bg-gray-50">
                        <td className="px-4 py-3 text-gray-700">{record.form.employeeNumber || "—"}</td>
                        <td className="px-4 py-3 text-gray-900 font-medium">
                          <Link
                            to={`/employee/${record.id}`}
                            className="hover:text-[#010073] hover:underline"
                          >
                            {record.form.name || "N/A"}
                          </Link>
                        </td>
                        <td className="px-4 py-3 text-gray-700">{record.form.designation || "—"}</td>
                        <td className="px-4 py-3 text-gray-700">{record.form.department || "—"}</td>
                        <td className="px-4 py-3 text-gray-700">{new Date(record.savedAt).toLocaleDateString("en-GB")}</td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-center gap-2">
                            <button
                              onClick={() => handleGeneratePdf(record.form)}
                              className="p-2 rounded-lg hover:bg-green-50 text-green-600 transition-colors"
                              title="Generate PDF"
                            >
                              <Download className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === "assets" && (
          <div className="bg-white border border-gray-200 rounded-lg shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead style={{ backgroundColor: "#010073" }}>
                  <tr>
                    <th className="px-4 py-3 text-left text-white uppercase tracking-wider text-xs">Employee ID</th>
                    <th className="px-4 py-3 text-left text-white uppercase tracking-wider text-xs">Employee Name</th>
                    <th className="px-4 py-3 text-left text-white uppercase tracking-wider text-xs">Assets</th>
                    <th className="px-4 py-3 text-left text-white uppercase tracking-wider text-xs">Assigned</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {assets.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-sm text-gray-500">No IT asset assignments yet</td>
                    </tr>
                  ) : (
                    assets.map((assignment) => (
                      <tr key={assignment.id} className="hover:bg-gray-50">
                        <td className="px-4 py-3 text-gray-700">{assignment.employeeId}</td>
                        <td className="px-4 py-3 text-gray-900 font-medium">{assignment.employeeName}</td>
                        <td className="px-4 py-3 text-gray-700">{assignment.assets?.length ?? 0}</td>
                        <td className="px-4 py-3 text-gray-700">{new Date(assignment.submittedAt).toLocaleDateString("en-GB")}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {reviewOpen && activeSubmission && (
        <OnboardingFormModal
          open={reviewOpen}
          onClose={() => {
            setReviewOpen(false);
            setActiveSubmission(null);
            loadData();
          }}
          initialData={toFormState(activeSubmission.form)}
          onSubmit={saveSubmission}
          submitLabel="Save to Master"
          successTitle="Saved to Master Data"
          successDescription="Employee details have been updated and stored in Master Employee Data."
          showEmployeeNumber={true}
        />
      )}
    </div>
  );
}
