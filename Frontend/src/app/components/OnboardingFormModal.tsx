import { COMPANY_INFO } from "../lib/docTemplates/companyInfo";
import { useState, useRef, useEffect, useMemo } from 'react';
import { X, ChevronLeft, ChevronRight, Check, Upload } from 'lucide-react';
import { useFormNavigation } from "../hooks/useFormNavigation";
import { uploadImage } from "../utils/supabaseStorage";
import { Combobox } from "./ui/combobox";
import { DEPARTMENT_NAMES } from "../config/departments";
import { INDIA_STATES, CITIES_BY_STATE, ALL_CITIES, NATIONALITIES, COUNTRIES } from "../config/indiaGeo";
import { DateInput } from "./ui/date-input";

// ─── Stepper Steps ────────────────────────────────────────────────────────────

const STEPS = [
  { label: 'Personal Info' },
  { label: 'Education & Employment', },
  { label: 'Additional Info', },
  { label: 'Other & Declaration' },
];

// ─── Types ────────────────────────────────────────────────────────────────────

interface FamilyMember {
  relation: string;
  fullName: string;
  occupation: string;
  dob: string;
  bloodGroup: string;
}

interface EducationRow {
  course: string;
  institute: string;
  yearFrom: string;
  yearTo: string;
  grade: string;
}

interface TrainingRow {
  institute: string;
  program: string;
  location: string;
  datesAttended: string;
  conductedBy: string;
}

interface EmploymentRow {
  organization: string;
  location: string;
  designation: string;
  ctc: string;
  from: string;
  to: string;
}

interface LanguageRow {
  language: string;
  read: boolean;
  write: boolean;
  speak: boolean;
}

interface ReferenceRow {
  name: string;
  designation: string;
  phone: string;
}

export interface FormState {
  name: string;
  nationality: string;
  employeeNumber: string;
  reportingManager: string;
  department: string;
  dateOfBirth: string;
  grade: string;
  maritalStatus: string;
  designation: string;
  panNo: string;
  bloodGroup: string;
  aadhaar: string;
  weddingAnniversary: string;
  presentAddress: string;
  presentCity: string;
  presentState: string;
  presentPincode: string;
  presentTelephone: string;
  presentMobile: string;
  presentEmail: string;
  permanentAddress: string;
  permanentCity: string;
  permanentState: string;
  permanentPincode: string;
  permanentTelephone: string;
  permanentMobile: string;
  permanentEmail: string;
  emergencyContactPerson: string;
  emergencyMobile: string;
  emergencyAddress: string;
  family: FamilyMember[];
  education: EducationRow[];
  training: TrainingRow[];
  employment: EmploymentRow[];
  computerProficiency: string;
  specialTraining: string;
  thesisProject: string;
  otherInfo: string;
  languages: LanguageRow[];
  passportNo: string;
  passportIssueDate: string;
  passportExpiry: string;
  passportIssuedAt: string;
  licenseNo: string;
  licenseIssueDate: string;
  licenseExpiry: string;
  licenseIssuedAt: string;
  hobbies: string;
  crimeConvicted: string;
  crimeDetails: string;
  majorIllness: string;
  illnessDetails: string;
  appliedBefore: string;
  appliedForPosition: string;
  references: ReferenceRow[];
  place: string;
  date: string;
  photo: File | null;
  photoDataUrl?: string | null;
}

export interface StoredOnboardingForm extends Omit<FormState, "photo"> {
  photoDataUrl?: string | null;
  documents?: {
    aadharUrl?: string | null;
    panUrl?: string | null;
    cancelledCheckUrl?: string | null;
    onboardingPdfUrl?: string | null;
    esiPdfUrl?: string | null;
    epfPdfUrl?: string | null;
    nominationPdfUrl?: string | null;
  } | null;
}


export interface OnboardingSubmission {
  id: string;
  submittedAt: string;
  status: "Pending" | "Saved";
  email?: string;
  form: StoredOnboardingForm;
}

// ─── Initial form state ───────────────────────────────────────────────────────

export const initialForm: FormState = {
  name: '',
  nationality: '',
  employeeNumber: '',
  reportingManager: '',
  department: '',
  dateOfBirth: '',
  grade: '',
  maritalStatus: '',
  designation: '',
  panNo: '',
  bloodGroup: '',
  aadhaar: '',
  weddingAnniversary: '',
  presentCity: '',
  presentState: '',
  presentPincode: '',
  permanentCity: '',
  permanentState: '',
  permanentPincode: '',
  presentAddress: '',
  presentTelephone: '',
  presentMobile: '',
  presentEmail: '',
  permanentAddress: '',
  permanentTelephone: '',
  permanentMobile: '',
  permanentEmail: '',
  emergencyContactPerson: '',
  emergencyMobile: '',
  emergencyAddress: '',
  family: [
    { relation: 'Father', fullName: '', occupation: '', dob: '', bloodGroup: '' },
    { relation: 'Mother', fullName: '', occupation: '', dob: '', bloodGroup: '' },
    { relation: 'Spouse', fullName: '', occupation: '', dob: '', bloodGroup: '' },
    { relation: 'Child 1', fullName: '', occupation: '', dob: '', bloodGroup: '' },
    { relation: 'Child 2', fullName: '', occupation: '', dob: '', bloodGroup: '' },
    { relation: 'Child 3', fullName: '', occupation: '', dob: '', bloodGroup: '' },
    { relation: 'Sibling', fullName: '', occupation: '', dob: '', bloodGroup: '' },
    { relation: 'Sibling', fullName: '', occupation: '', dob: '', bloodGroup: '' },
  ],
  education: [
    { course: '', institute: '', yearFrom: '', yearTo: '', grade: '' },
    { course: '', institute: '', yearFrom: '', yearTo: '', grade: '' },
    { course: '', institute: '', yearFrom: '', yearTo: '', grade: '' },
  ],
  training: [
    { institute: '', program: '', location: '', datesAttended: '', conductedBy: '' },
    { institute: '', program: '', location: '', datesAttended: '', conductedBy: '' },
  ],
  employment: [
    { organization: '', location: '', designation: '', ctc: '', from: '', to: '' },
    { organization: '', location: '', designation: '', ctc: '', from: '', to: '' },
    { organization: '', location: '', designation: '', ctc: '', from: '', to: '' },
    { organization: '', location: '', designation: '', ctc: '', from: '', to: '' },
    { organization: '', location: '', designation: '', ctc: '', from: '', to: '' },
    { organization: '', location: '', designation: '', ctc: '', from: '', to: '' },
  ],
  computerProficiency: '',
  specialTraining: '',
  thesisProject: '',
  otherInfo: '',
  languages: [
    { language: 'English', read: false, write: false, speak: false },
    { language: 'Hindi', read: false, write: false, speak: false },
    { language: '', read: false, write: false, speak: false },
    { language: '', read: false, write: false, speak: false },
  ],
  passportNo: '',
  passportIssueDate: '',
  passportExpiry: '',
  passportIssuedAt: '',
  licenseNo: '',
  licenseIssueDate: '',
  licenseExpiry: '',
  licenseIssuedAt: '',
  hobbies: '',
  crimeConvicted: '',
  crimeDetails: '',
  majorIllness: '',
  illnessDetails: '',
  appliedBefore: '',
  appliedForPosition: '',
  references: [
    { name: '', designation: '', phone: '' },
    { name: '', designation: '', phone: '' },
  ],
  place: '',
  date: '',
  photo: null,
  photoDataUrl: null,
};

const readFileAsDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

const buildStoredForm = async (form: FormState): Promise<StoredOnboardingForm> => {
  const { photo, ...rest } = form;
  return { ...rest };
};

// ─── Shared styles ────────────────────────────────────────────────────────────

const inputClass =
  'w-full px-3.5 py-2.5 border border-border rounded-field focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/90 text-body bg-muted/50 hover:bg-card focus:bg-card text-foreground shadow-sm transition-all duration-200 placeholder:text-muted-foreground';
const labelClass = 'block text-body font-medium text-foreground mb-1.5';
const sectionHeadClass =
  'text-body font-semibold text-primary-foreground px-4 py-2.5 rounded-field mb-5 tracking-wide shadow-md bg-primary';
const tableInputClass =
  'w-full px-3 py-2 border border-transparent hover:border-border focus:border-primary/90 rounded-field focus:outline-none focus:ring-2 focus:ring-primary/20 text-body bg-transparent focus:bg-card transition-all duration-200 placeholder:text-muted-foreground';

// ─── Field wrapper ────────────────────────────────────────────────────────────

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className={labelClass}>{label}</label>
      {children}
    </div>
  );
}

// ─── Page 1 - Personal Info ───────────────────────────────────────────────────

function Page1({ form, setForm, showEmployeeNumber = false }: { form: FormState; setForm: React.Dispatch<React.SetStateAction<FormState>>; showEmployeeNumber?: boolean }) {
  const photoRef = useRef<HTMLInputElement>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  // Local preview shown the instant a file is picked, before the upload
  // finishes. Once the upload lands it is mirrored into form.photoDataUrl.
  const [preview, setPreview] = useState<string | null>(form.photoDataUrl ?? null);

  const displayUrl = preview || form.photoDataUrl;

  const updateFamily = (index: number, key: keyof FamilyMember, value: string) => {
    setForm((prev) => {
      const updated = [...prev.family];
      updated[index] = { ...updated[index], [key]: value };
      return { ...prev, family: updated };
    });
  };

  return (
    <div className="space-y-6">
      {/* Photo Upload */}
      <div className="flex justify-end">
        <div
          onClick={() => photoRef.current?.click()}
          className="relative w-28 h-36 border-2 border-dashed border-border rounded-lg flex flex-col items-center justify-center cursor-pointer hover:border-primary/90 transition-colors text-center overflow-hidden bg-muted"
        >
          {displayUrl ? (
            <img
              src={displayUrl}
              alt="Photo"
              className="w-full h-full object-cover rounded-lg"
            />
          ) : (
            <>
              <Upload className="w-5 h-5 text-muted-foreground/70 mb-1" />
              <span className="text-caption text-muted-foreground/70">Photograph</span>
            </>
          )}

          {uploadingPhoto && (
            <div className="absolute inset-0 bg-black/40 flex flex-col items-center justify-center text-primary-foreground text-caption gap-1 backdrop-blur-[1px]">
              <span className="animate-spin text-caption">⏳</span>
              <span>Uploading...</span>
            </div>
          )}

          <input
            ref={photoRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;

              // Step 1: instant local preview via Base64
              const localDataUrl = await readFileAsDataUrl(file);
              setPreview(localDataUrl);

              // Step 2: Upload to Supabase Storage in background
              setUploadingPhoto(true);
              try {
                const res = await uploadImage(file, 'onboarding-photos');
                setPreview(res.downloadURL);
                setForm((prev) => ({ ...prev, photo: null, photoDataUrl: res.downloadURL }));
              } catch (err) {
                console.error("Photo upload to Supabase failed:", err);
                // Keep the local Base64 preview as fallback
                setForm((prev) => ({ ...prev, photo: file, photoDataUrl: localDataUrl }));
              } finally {
                setUploadingPhoto(false);
              }
            }}
          />
        </div>
      </div>

      {/* Personal Details */}
      <div>
        <div className={sectionHeadClass}>Personal Details</div>
        <div className="space-y-3">
          <Field label="Full Name">
            <input type="text" className={inputClass} value={form.name} onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))} placeholder="Enter full name" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Nationality"><Combobox value={form.nationality} onChange={(v) => setForm((prev) => ({ ...prev, nationality: v }))} options={NATIONALITIES} allowCreate placeholder="Select" searchPlaceholder="Search..." /></Field>
            {showEmployeeNumber && (
              <Field label="Employee Number (Admin Only)"><input type="text" className={inputClass + ' border-primary bg-primary/5'} value={form.employeeNumber} onChange={(e) => setForm((prev) => ({ ...prev, employeeNumber: e.target.value }))} placeholder="EMP-XXXX" /></Field>
            )}
            <Field label="Reporting Manager"><input type="text" className={inputClass} value={form.reportingManager} onChange={(e) => setForm((prev) => ({ ...prev, reportingManager: e.target.value }))} /></Field>
            <Field label="Department"><Combobox value={form.department} onChange={(v) => setForm((prev) => ({ ...prev, department: v }))} options={DEPARTMENT_NAMES} allowCreate placeholder="Select" searchPlaceholder="Search..." /></Field>
            <Field label="Date of Birth"><DateInput className={inputClass} value={form.dateOfBirth} onChange={(e) => setForm((prev) => ({ ...prev, dateOfBirth: e.target.value }))} /></Field>
            <Field label="Grade"><input type="text" className={inputClass} value={form.grade} onChange={(e) => setForm((prev) => ({ ...prev, grade: e.target.value }))} /></Field>
            <Field label="Marital Status">
              <select className={inputClass} value={form.maritalStatus} onChange={(e) => setForm((prev) => ({ ...prev, maritalStatus: e.target.value }))}>
                <option value="">Select...</option>
                <option>Single</option><option>Married</option><option>Divorced</option><option>Widowed</option>
              </select>
            </Field>
            <Field label="Designation"><input type="text" className={inputClass} value={form.designation} onChange={(e) => setForm((prev) => ({ ...prev, designation: e.target.value }))} /></Field>
            <Field label="PAN No."><input type="text" className={inputClass} value={form.panNo} onChange={(e) => setForm((prev) => ({ ...prev, panNo: e.target.value }))} placeholder="ABCDE1234F" /></Field>
            <Field label="Blood Group">
              <select className={inputClass} value={form.bloodGroup} onChange={(e) => setForm((prev) => ({ ...prev, bloodGroup: e.target.value }))}>
                <option value="">Select...</option>
                {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((g) => <option key={g}>{g}</option>)}
              </select>
            </Field>
            <Field label="Aadhaar No."><input type="text" className={inputClass} value={form.aadhaar} onChange={(e) => setForm((prev) => ({ ...prev, aadhaar: e.target.value }))} placeholder="XXXX XXXX XXXX" maxLength={14} /></Field>
            <Field label="Wedding Anniversary"><DateInput className={inputClass} value={form.weddingAnniversary} onChange={(e) => setForm((prev) => ({ ...prev, weddingAnniversary: e.target.value }))} /></Field>
          </div>
        </div>
      </div>

      {/* Address */}
      <div>
        <div className={sectionHeadClass}>Address</div>
        <div className="grid grid-cols-1 @lg:grid-cols-2 gap-4">
          <div className="space-y-2">
            <p className="text-caption font-semibold text-muted-foreground">Present Address</p>
            <Field label="Address"><textarea className={inputClass + ' resize-none'} rows={2} value={form.presentAddress} onChange={(e) => setForm((prev) => ({ ...prev, presentAddress: e.target.value }))} /></Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="State"><Combobox value={form.presentState} onChange={(v) => setForm((prev) => ({ ...prev, presentState: v, presentCity: CITIES_BY_STATE[v]?.includes(prev.presentCity) ? prev.presentCity : '' }))} options={INDIA_STATES} placeholder="Select state" searchPlaceholder="Search state..." /></Field>
              <Field label="City"><Combobox value={form.presentCity} onChange={(v) => setForm((prev) => ({ ...prev, presentCity: v }))} options={form.presentState && CITIES_BY_STATE[form.presentState] ? CITIES_BY_STATE[form.presentState] : ALL_CITIES} allowCreate placeholder="Select or type city" searchPlaceholder="Search city..." /></Field>
            </div>
            <Field label="PIN Code"><input type="text" inputMode="numeric" maxLength={6} className={inputClass} value={form.presentPincode} onChange={(e) => setForm((prev) => ({ ...prev, presentPincode: e.target.value.replace(/\D/g, '') }))} placeholder="6 digits" /></Field>
            <Field label="Telephone No."><input type="text" className={inputClass} value={form.presentTelephone} onChange={(e) => setForm((prev) => ({ ...prev, presentTelephone: e.target.value }))} /></Field>
            <Field label="Mobile No."><input type="text" className={inputClass} value={form.presentMobile} onChange={(e) => setForm((prev) => ({ ...prev, presentMobile: e.target.value }))} /></Field>
            <Field label="Personal Email ID"><input type="email" className={inputClass} value={form.presentEmail} onChange={(e) => setForm((prev) => ({ ...prev, presentEmail: e.target.value }))} /></Field>
          </div>
          <div className="space-y-2">
            <p className="text-caption font-semibold text-muted-foreground">Permanent Address</p>
            <label className="flex items-center gap-2 text-caption text-muted-foreground cursor-pointer">
              <input type="checkbox" onChange={(e) => { if (e.target.checked) setForm((prev) => ({ ...prev, permanentAddress: prev.presentAddress, permanentCity: prev.presentCity, permanentState: prev.presentState, permanentPincode: prev.presentPincode, permanentMobile: prev.permanentMobile || prev.presentMobile, permanentEmail: prev.permanentEmail || prev.presentEmail })); }} />
              Same as present address
            </label>
            <Field label="Address"><textarea className={inputClass + ' resize-none'} rows={2} value={form.permanentAddress} onChange={(e) => setForm((prev) => ({ ...prev, permanentAddress: e.target.value }))} /></Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="State"><Combobox value={form.permanentState} onChange={(v) => setForm((prev) => ({ ...prev, permanentState: v, permanentCity: CITIES_BY_STATE[v]?.includes(prev.permanentCity) ? prev.permanentCity : '' }))} options={INDIA_STATES} placeholder="Select state" searchPlaceholder="Search state..." /></Field>
              <Field label="City"><Combobox value={form.permanentCity} onChange={(v) => setForm((prev) => ({ ...prev, permanentCity: v }))} options={form.permanentState && CITIES_BY_STATE[form.permanentState] ? CITIES_BY_STATE[form.permanentState] : ALL_CITIES} allowCreate placeholder="Select or type city" searchPlaceholder="Search city..." /></Field>
            </div>
            <Field label="PIN Code"><input type="text" inputMode="numeric" maxLength={6} className={inputClass} value={form.permanentPincode} onChange={(e) => setForm((prev) => ({ ...prev, permanentPincode: e.target.value.replace(/\D/g, '') }))} placeholder="6 digits" /></Field>
            <Field label="Telephone No."><input type="text" className={inputClass} value={form.permanentTelephone} onChange={(e) => setForm((prev) => ({ ...prev, permanentTelephone: e.target.value }))} /></Field>
            <Field label="Mobile No."><input type="text" className={inputClass} value={form.permanentMobile} onChange={(e) => setForm((prev) => ({ ...prev, permanentMobile: e.target.value }))} /></Field>
            <Field label="Personal Email ID"><input type="email" className={inputClass} value={form.permanentEmail} onChange={(e) => setForm((prev) => ({ ...prev, permanentEmail: e.target.value }))} /></Field>
          </div>
        </div>
      </div>

      {/* Emergency Contact */}
      <div>
        <div className={sectionHeadClass}>Emergency Contact Details</div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Contact Person"><input type="text" className={inputClass} value={form.emergencyContactPerson} onChange={(e) => setForm((prev) => ({ ...prev, emergencyContactPerson: e.target.value }))} /></Field>
          <Field label="Mobile No."><input type="text" className={inputClass} value={form.emergencyMobile} onChange={(e) => setForm((prev) => ({ ...prev, emergencyMobile: e.target.value }))} /></Field>
        </div>
        <div className="mt-3">
          <Field label="Address"><textarea className={inputClass + ' resize-none'} rows={2} value={form.emergencyAddress} onChange={(e) => setForm((prev) => ({ ...prev, emergencyAddress: e.target.value }))} /></Field>
        </div>
      </div>

      {/* Family Particulars */}
      <div>
        <div className={sectionHeadClass}>Family Particulars</div>
        <div className="overflow-x-auto rounded-field border border-border">
          <table className="w-full text-caption">
            <thead>
              <tr className="bg-muted border-b border-border">
                {['Relation', 'Full Name', 'Occupation', 'Date of Birth', 'Blood Group'].map((h) => (
                  <th key={h} className="px-3 py-2.5 text-left text-muted-foreground font-medium whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {form.family.map((member, i) => (
                <tr key={i} className="border-t border-border">
                  <td className="px-3 py-2 font-medium text-foreground whitespace-nowrap">{member.relation}</td>
                  <td className="px-2 py-1"><input type="text" className={tableInputClass} value={member.fullName} onChange={(e) => updateFamily(i, 'fullName', e.target.value)} /></td>
                  <td className="px-2 py-1"><input type="text" className={tableInputClass} value={member.occupation} onChange={(e) => updateFamily(i, 'occupation', e.target.value)} /></td>
                  <td className="px-2 py-1"><DateInput className={tableInputClass} value={member.dob} onChange={(e) => updateFamily(i, 'dob', e.target.value)} /></td>
                  <td className="px-2 py-1">
                    <select className={tableInputClass + ' bg-card'} value={member.bloodGroup} onChange={(e) => updateFamily(i, 'bloodGroup', e.target.value)}>
                      <option value="">-</option>
                      {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((g) => <option key={g}>{g}</option>)}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ─── Page 2 - Education & Employment ─────────────────────────────────────────

function Page2({ form, setForm }: { form: FormState; setForm: (f: FormState) => void }) {
  const updateEdu = (i: number, k: keyof EducationRow, v: string) => {
    const u = [...form.education]; u[i] = { ...u[i], [k]: v }; setForm({ ...form, education: u });
  };
  const updateTraining = (i: number, k: keyof TrainingRow, v: string) => {
    const u = [...form.training]; u[i] = { ...u[i], [k]: v }; setForm({ ...form, training: u });
  };
  const updateEmployment = (i: number, k: keyof EmploymentRow, v: string) => {
    const u = [...form.employment]; u[i] = { ...u[i], [k]: v }; setForm({ ...form, employment: u });
  };

  return (
    <div className="space-y-6">
      {/* Education */}
      <div>
        <div className={sectionHeadClass}>
          Educational Qualifications <span className="font-normal normal-case">(most recent first)</span>
        </div>
        <div className="overflow-x-auto rounded-field border border-border">
          <table className="w-full text-caption">
            <thead>
              <tr className="bg-muted border-b border-border">
                {['Course / Degree / Specialization', 'Name & Location of Institute', 'Year From', 'Year To', 'Grade / %'].map((h) => (
                  <th key={h} className="px-3 py-2.5 text-left text-muted-foreground font-medium whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {form.education.map((row, i) => (
                <tr key={i} className="border-t border-border">
                  <td className="px-2 py-1"><input type="text" className={tableInputClass} value={row.course} onChange={(e) => updateEdu(i, 'course', e.target.value)} placeholder="e.g. B.Arch" /></td>
                  <td className="px-2 py-1"><input type="text" className={tableInputClass} value={row.institute} onChange={(e) => updateEdu(i, 'institute', e.target.value)} /></td>
                  <td className="px-2 py-1"><input type="text" className={tableInputClass} value={row.yearFrom} onChange={(e) => updateEdu(i, 'yearFrom', e.target.value)} placeholder="2018" /></td>
                  <td className="px-2 py-1"><input type="text" className={tableInputClass} value={row.yearTo} onChange={(e) => updateEdu(i, 'yearTo', e.target.value)} placeholder="2022" /></td>
                  <td className="px-2 py-1"><input type="text" className={tableInputClass} value={row.grade} onChange={(e) => updateEdu(i, 'grade', e.target.value)} placeholder="8.5 CGPA" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Training */}
      <div>
        <div className={sectionHeadClass}>Relevant Training</div>
        <div className="overflow-x-auto rounded-field border border-border">
          <table className="w-full text-caption">
            <thead>
              <tr className="bg-muted border-b border-border">
                {['Institute / Organization', 'Training / Dev. Program', 'Location', 'Dates Attended', 'Conducted By'].map((h) => (
                  <th key={h} className="px-3 py-2.5 text-left text-muted-foreground font-medium whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {form.training.map((row, i) => (
                <tr key={i} className="border-t border-border">
                  <td className="px-2 py-1"><input type="text" className={tableInputClass} value={row.institute} onChange={(e) => updateTraining(i, 'institute', e.target.value)} /></td>
                  <td className="px-2 py-1"><input type="text" className={tableInputClass} value={row.program} onChange={(e) => updateTraining(i, 'program', e.target.value)} /></td>
                  <td className="px-2 py-1"><input type="text" className={tableInputClass} value={row.location} onChange={(e) => updateTraining(i, 'location', e.target.value)} /></td>
                  <td className="px-2 py-1"><input type="text" className={tableInputClass} value={row.datesAttended} onChange={(e) => updateTraining(i, 'datesAttended', e.target.value)} /></td>
                  <td className="px-2 py-1"><input type="text" className={tableInputClass} value={row.conductedBy} onChange={(e) => updateTraining(i, 'conductedBy', e.target.value)} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Employment */}
      <div>
        <div className={sectionHeadClass}>Employment History</div>
        <div className="overflow-x-auto rounded-field border border-border">
          <table className="w-full text-caption">
            <thead>
              <tr className="bg-muted border-b border-border">
                <th className="px-3 py-2.5 text-left text-muted-foreground font-medium">#</th>
                {['Organization', 'Location', 'Designation', 'Annual CTC', 'From', 'To'].map((h) => (
                  <th key={h} className="px-3 py-2.5 text-left text-muted-foreground font-medium whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {form.employment.map((row, i) => (
                <tr key={i} className="border-t border-border">
                  <td className="px-3 py-2 text-muted-foreground/70 font-medium">{i + 1}</td>
                  <td className="px-2 py-1"><input type="text" className={tableInputClass} value={row.organization} onChange={(e) => updateEmployment(i, 'organization', e.target.value)} /></td>
                  <td className="px-2 py-1"><input type="text" className={tableInputClass} value={row.location} onChange={(e) => updateEmployment(i, 'location', e.target.value)} /></td>
                  <td className="px-2 py-1"><input type="text" className={tableInputClass} value={row.designation} onChange={(e) => updateEmployment(i, 'designation', e.target.value)} /></td>
                  <td className="px-2 py-1"><input type="text" className={tableInputClass} value={row.ctc} onChange={(e) => updateEmployment(i, 'ctc', e.target.value)} placeholder="₹" /></td>
                  <td className="px-2 py-1"><input type="text" className={tableInputClass} value={row.from} onChange={(e) => updateEmployment(i, 'from', e.target.value)} placeholder="MM/YYYY" /></td>
                  <td className="px-2 py-1"><input type="text" className={tableInputClass} value={row.to} onChange={(e) => updateEmployment(i, 'to', e.target.value)} placeholder="MM/YYYY" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ─── Page 3 - Additional Info ─────────────────────────────────────────────────

function Page3({ form, setForm }: { form: FormState; setForm: (f: FormState) => void }) {
  const updateLang = (i: number, k: keyof LanguageRow, v: string | boolean) => {
    const u = [...form.languages]; u[i] = { ...u[i], [k]: v }; setForm({ ...form, languages: u });
  };

  return (
    <div className="space-y-6">
      <div>
        <div className={sectionHeadClass}>Additional Information</div>
        <div className="space-y-3">
          <Field label="Computer Proficiency"><textarea className={inputClass + ' resize-none'} rows={2} value={form.computerProficiency} onChange={(e) => setForm({ ...form, computerProficiency: e.target.value })} placeholder="e.g. MS Office, AutoCAD, Revit..." /></Field>
          <Field label="Special Training"><textarea className={inputClass + ' resize-none'} rows={2} value={form.specialTraining} onChange={(e) => setForm({ ...form, specialTraining: e.target.value })} /></Field>
          <Field label="Thesis / Project Undertaken"><textarea className={inputClass + ' resize-none'} rows={2} value={form.thesisProject} onChange={(e) => setForm({ ...form, thesisProject: e.target.value })} /></Field>
          <Field label="Any Other Information"><textarea className={inputClass + ' resize-none'} rows={2} value={form.otherInfo} onChange={(e) => setForm({ ...form, otherInfo: e.target.value })} /></Field>
        </div>
      </div>

      {/* Languages */}
      <div>
        <div className={sectionHeadClass}>Languages Known</div>
        <div className="overflow-x-auto rounded-field border border-border">
          <table className="w-full text-body">
            <thead>
              <tr className="bg-muted border-b border-border">
                <th className="px-4 py-2.5 text-left text-muted-foreground font-medium">Language</th>
                <th className="px-4 py-2.5 text-center text-muted-foreground font-medium">Read</th>
                <th className="px-4 py-2.5 text-center text-muted-foreground font-medium">Write</th>
                <th className="px-4 py-2.5 text-center text-muted-foreground font-medium">Speak</th>
              </tr>
            </thead>
            <tbody>
              {form.languages.map((lang, i) => (
                <tr key={i} className="border-t border-border">
                  <td className="px-3 py-2">
                    <input type="text" className="w-full px-2 py-1.5 border border-border rounded focus:outline-none focus:ring-1 focus:ring-primary text-body" value={lang.language} onChange={(e) => updateLang(i, 'language', e.target.value)} placeholder={i < 2 ? '' : 'Language name'} />
                  </td>
                  {(['read', 'write', 'speak'] as const).map((skill) => (
                    <td key={skill} className="px-4 py-2 text-center">
                      <input type="checkbox" checked={lang[skill]} onChange={(e) => updateLang(i, skill, e.target.checked)} className="w-4 h-4 accent-primary cursor-pointer" />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Passport / License */}
      <div>
        <div className={sectionHeadClass}>Passport / Driving License Details</div>
        <div className="grid grid-cols-1 @lg:grid-cols-2 gap-4">
          <div className="space-y-3">
            <p className="text-caption font-semibold text-muted-foreground">Passport Details</p>
            <Field label="Passport No."><input type="text" className={inputClass} value={form.passportNo} onChange={(e) => setForm({ ...form, passportNo: e.target.value })} /></Field>
            <Field label="Issue Date"><DateInput className={inputClass} value={form.passportIssueDate} onChange={(e) => setForm({ ...form, passportIssueDate: e.target.value })} /></Field>
            <Field label="Expiry Date"><DateInput className={inputClass} value={form.passportExpiry} onChange={(e) => setForm({ ...form, passportExpiry: e.target.value })} /></Field>
            <Field label="Place / Country of Issue"><Combobox value={form.passportIssuedAt} onChange={(v) => setForm({ ...form, passportIssuedAt: v })} options={[...ALL_CITIES, ...COUNTRIES]} allowCreate placeholder="Select or type" searchPlaceholder="Search..." /></Field>
          </div>
          <div className="space-y-3">
            <p className="text-caption font-semibold text-muted-foreground">Driving License Details</p>
            <Field label="Driving License No."><input type="text" className={inputClass} value={form.licenseNo} onChange={(e) => setForm({ ...form, licenseNo: e.target.value })} /></Field>
            <Field label="Issue Date"><DateInput className={inputClass} value={form.licenseIssueDate} onChange={(e) => setForm({ ...form, licenseIssueDate: e.target.value })} /></Field>
            <Field label="Expiry Date"><DateInput className={inputClass} value={form.licenseExpiry} onChange={(e) => setForm({ ...form, licenseExpiry: e.target.value })} /></Field>
            <Field label="Place / Country of Issue"><Combobox value={form.licenseIssuedAt} onChange={(v) => setForm({ ...form, licenseIssuedAt: v })} options={[...ALL_CITIES, ...COUNTRIES]} allowCreate placeholder="Select or type" searchPlaceholder="Search..." /></Field>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Page 4 - Other Info & Declaration ───────────────────────────────────────

/** Yes / No row. Module-level so it is not re-created (and its inputs not
 *  remounted) on every keystroke in Page4. */
function YesNoRow({
  label, field, form, setForm,
}: {
  label: string;
  field: keyof FormState;
  form: FormState;
  setForm: (f: FormState) => void;
}) {
  return (
    <div className="flex items-center gap-6">
      <span className="text-body text-foreground flex-1">{label}</span>
      <div className="flex gap-4">
        {['Yes', 'No'].map((opt) => (
          <label key={opt} className="flex items-center gap-1.5 text-body cursor-pointer">
            <input
              type="radio"
              name={field as string}
              value={opt}
              checked={form[field] === opt}
              onChange={() => setForm({ ...form, [field]: opt })}
              className="accent-primary"
            />
            {opt}
          </label>
        ))}
      </div>
    </div>
  );
}

function Page4({ form, setForm }: { form: FormState; setForm: (f: FormState) => void }) {
  const updateRef = (i: number, k: keyof ReferenceRow, v: string) => {
    const u = [...form.references]; u[i] = { ...u[i], [k]: v }; setForm({ ...form, references: u });
  };

  return (
    <div className="space-y-6">
      <div>
        <div className={sectionHeadClass}>Other Information</div>
        <div className="space-y-4">
          <Field label="Hobbies & Interests">
            <textarea className={inputClass + ' resize-none'} rows={2} value={form.hobbies} onChange={(e) => setForm({ ...form, hobbies: e.target.value })} />
          </Field>
          <div className="border border-border rounded-field p-4 space-y-4">
            <YesNoRow label="Are you convicted for any crime?" field="crimeConvicted" form={form} setForm={setForm} />
            {form.crimeConvicted === 'Yes' && (
              <Field label="If yes, please give details"><textarea className={inputClass + ' resize-none'} rows={2} value={form.crimeDetails} onChange={(e) => setForm({ ...form, crimeDetails: e.target.value })} /></Field>
            )}
            <div className="border-t border-border pt-4">
              <YesNoRow label="Are you suffering from any major illness?" field="majorIllness" form={form} setForm={setForm} />
            </div>
            {form.majorIllness === 'Yes' && (
              <Field label="If yes, please give details"><textarea className={inputClass + ' resize-none'} rows={2} value={form.illnessDetails} onChange={(e) => setForm({ ...form, illnessDetails: e.target.value })} /></Field>
            )}
            <div className="border-t border-border pt-4">
              <YesNoRow label="Have you applied to our company in the past?" field="appliedBefore" form={form} setForm={setForm} />
            </div>
            {form.appliedBefore === 'Yes' && (
              <Field label="If yes, which position?"><input type="text" className={inputClass} value={form.appliedForPosition} onChange={(e) => setForm({ ...form, appliedForPosition: e.target.value })} /></Field>
            )}
          </div>
        </div>
      </div>

      {/* References */}
      <div>
        <div className={sectionHeadClass}>
          References <span className="font-normal normal-case">(other than relatives)</span>
        </div>
        <div className="overflow-x-auto rounded-field border border-border">
          <table className="w-full text-caption">
            <thead>
              <tr className="bg-muted border-b border-border">
                <th className="px-3 py-2.5 text-muted-foreground font-medium text-left">#</th>
                {['Name & Address', 'Designation & Organization', 'Phone / Email'].map((h) => (
                  <th key={h} className="px-3 py-2.5 text-left text-muted-foreground font-medium">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {form.references.map((ref, i) => (
                <tr key={i} className="border-t border-border">
                  <td className="px-3 py-2 text-muted-foreground/70 font-medium">{i + 1}</td>
                  <td className="px-2 py-1"><input type="text" className={tableInputClass} value={ref.name} onChange={(e) => updateRef(i, 'name', e.target.value)} /></td>
                  <td className="px-2 py-1"><input type="text" className={tableInputClass} value={ref.designation} onChange={(e) => updateRef(i, 'designation', e.target.value)} /></td>
                  <td className="px-2 py-1"><input type="text" className={tableInputClass} value={ref.phone} onChange={(e) => updateRef(i, 'phone', e.target.value)} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Declaration */}
      <div className="border border-border rounded-field p-4 bg-muted">
        <p className="text-caption font-semibold text-foreground mb-3 uppercase tracking-wide">Declaration</p>
        <p className="text-caption text-muted-foreground leading-relaxed mb-4">
          I hereby solemnly declare that the information furnished above is true and if found incorrect, even after appointment, my services may be terminated without prior notice, as breach of trust.
        </p>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Place"><Combobox value={form.place} onChange={(v) => setForm({ ...form, place: v })} options={ALL_CITIES} allowCreate placeholder="Select or type city" searchPlaceholder="Search city..." /></Field>
          <Field label="Date"><DateInput className={inputClass} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
        </div>
        <div className="mt-4">
          <p className="text-caption text-muted-foreground mb-1">Signature of Applicant</p>
          <div className="border border-border rounded-lg h-16 flex items-center justify-center">
            <span className="text-caption text-muted-foreground/70 italic">- Digital signature placeholder -</span>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Main Export ──────────────────────────────────────────────────────────────

interface OnboardingFormModalProps {
  open: boolean;
  onClose: () => void;
  initialData?: FormState;
  onSubmit?: (form: StoredOnboardingForm) => void;
  submitLabel?: string;
  successTitle?: string;
  successDescription?: string;
  showEmployeeNumber?: boolean;
}

export default function OnboardingFormModal({
  open,
  onClose,
  initialData,
  onSubmit,
  submitLabel = "Submit Form",
  successTitle = "Form Submitted!",
  successDescription = "The employee information form has been submitted successfully. HR will review and confirm.",
  showEmployeeNumber = false,
}: OnboardingFormModalProps) {
  const containerRef = useRef<any>(null);
  useFormNavigation(containerRef);

  const [step, setStep] = useState(0);
  const getSafeForm = (data?: FormState) => {
    if (!data) return initialForm;
    return {
      ...initialForm,
      ...data,
      family: data.family || initialForm.family,
      education: data.education || initialForm.education,
      training: data.training || initialForm.training,
      employment: data.employment || initialForm.employment,
      languages: data.languages || initialForm.languages,
      references: data.references || initialForm.references,
    };
  };

  const [form, setForm] = useState<FormState>(() => getSafeForm(initialData));
  const [submitted, setSubmitted] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const isEditing = Boolean(initialData);
  const dataKey = initialData ? `${initialData.employeeNumber ?? ""}|${initialData.name ?? ""}` : "";

  const goNext = () => {
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
    scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const goPrev = () => {
    setStep((s) => Math.max(s - 1, 0));
    scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleClose = () => {
    setSubmitted(false);
    setStep(0);
    setForm(initialForm);
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    setSubmitted(false);
    setStep(0);
    setForm(getSafeForm(initialData));
    // The parent builds a new object on every redraw; only a different record may reset what has been typed.
  }, [open, dataKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSubmit = async () => {
    const storedForm = await buildStoredForm(form);
    if (onSubmit) {
      onSubmit(storedForm);
    } else {
      const existingRaw = localStorage.getItem("onboardingSubmissions");
      const existing: OnboardingSubmission[] = existingRaw ? JSON.parse(existingRaw) : [];
      const id = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now());
      const next: OnboardingSubmission = {
        id,
        submittedAt: new Date().toISOString(),
        status: "Pending",
        form: storedForm,
      };
      existing.unshift(next);
      localStorage.setItem("onboardingSubmissions", JSON.stringify(existing));
    }
    setSubmitted(true);
  };

  if (!open) return null;

  return (
    <div ref={containerRef}
      className="fixed inset-0 bg-black/60 z-[100] flex items-center justify-center"
      onClick={handleClose}
    >
      <div
        className="bg-card shadow-overlay w-full h-full flex flex-col"
        style={{ maxWidth: '1200px', maxHeight: '100vh' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-8 py-6 border-b border-border flex-shrink-0">
          <div>
            <h2 className="text-section text-foreground">
              {COMPANY_INFO.name}
            </h2>
            <p className="text-caption text-muted-foreground mt-0.5">Employee Information Form</p>
          </div>
          <button onClick={handleClose} className="w-8 h-8 flex items-center justify-center rounded-button hover:bg-muted text-muted-foreground transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Stepper */}
        <div className="px-8 py-5 border-b border-border flex-shrink-0">
          <div className="flex items-center justify-between">
            {STEPS.map((s, i) => (
              <div key={i} className="flex items-center flex-1">
                <div className="flex flex-col items-center">
                  <div
                    className="w-8 h-8 rounded-full flex items-center justify-center text-caption font-semibold transition-all"
                    style={{
                      backgroundColor: submitted || i < step ? '#0dc74b' : i === step ? '#010073' : '#e5e7eb',
                      color: i <= step || submitted ? '#fff' : '#9ca3af',
                    }}
                  >
                    {submitted || i < step ? <Check className="w-4 h-4" /> : i + 1}
                  </div>
                  <span
                    className="text-caption mt-1 font-medium hidden @md:block text-center"
                    style={{
                      color: i === step && !submitted ? '#010073' : i < step || submitted ? '#0dc74b' : '#9ca3af',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {s.label}
                  </span>
                </div>
                {i < STEPS.length - 1 && (
                  <div
                    className="flex-1 h-0.5 mx-2 mt-0 sm:-mt-5 transition-all"
                    style={{ backgroundColor: i < step || submitted ? '#0dc74b' : '#e5e7eb' }}
                  />
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Content */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto px-8 py-6">
          {submitted ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <div className="w-16 h-16 rounded-full flex items-center justify-center mb-4 bg-brand-2">
                <Check className="w-8 h-8 text-primary-foreground" />
              </div>
              <h3 className="text-section font-semibold text-foreground mb-2">{successTitle}</h3>
              <p className="text-body text-muted-foreground max-w-sm">{successDescription}</p>
              <button onClick={handleClose} className="mt-6 px-6 py-2.5 rounded-button text-body font-medium text-primary-foreground bg-primary hover:bg-primary/90 transition-colors">
                Close
              </button>
            </div>
          ) : (
            <>
              {step === 0 && <Page1 form={form} setForm={setForm} showEmployeeNumber={showEmployeeNumber} />}
              {step === 1 && <Page2 form={form} setForm={setForm} />}
              {step === 2 && <Page3 form={form} setForm={setForm} />}
              {step === 3 && <Page4 form={form} setForm={setForm} />}
            </>
          )}
        </div>

        {/* Footer */}
        {!submitted && (
          <div className="flex items-center justify-between px-6 py-4 border-t border-border flex-shrink-0">
            <button type="button" onClick={goPrev} disabled={step === 0} className="flex items-center gap-2 px-4 py-2 rounded-button text-body font-medium border border-border text-foreground hover:bg-muted transition-colors disabled:opacity-40 disabled:cursor-not-allowed">
              <ChevronLeft className="w-4 h-4" /> Previous
            </button>
            <span className="text-caption text-muted-foreground/70">Page {step + 1} of {STEPS.length}</span>
            {step < STEPS.length - 1 ? (
              <button type="button" onClick={goNext} className="flex items-center gap-2 px-4 py-2 rounded-button text-body font-medium text-primary-foreground bg-primary hover:bg-primary/90 transition-colors">
                Next <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button type="button" onClick={handleSubmit} className={`flex items-center gap-2 px-5 py-2 rounded-button text-body font-medium text-primary-foreground transition-colors ${isEditing ? "bg-primary hover:bg-primary/90" : "bg-brand-2 hover:bg-brand-2/90"}`}>
                <Check className="w-4 h-4" /> {submitLabel}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
