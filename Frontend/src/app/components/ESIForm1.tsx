import { useState, useRef, useEffect } from "react";
import { useSearchParams } from "react-router";
import { FormSubmitHeader } from "./FormSubmitHeader";
import { getESISubmission } from "../services/formSubmissionApi";
import { downloadFormPdf } from "../lib/formPdf";
import esicLogo from "../../imports/image-17.jpg";
import "./ESIForm1.css";
import { useFormNavigation } from "../hooks/useFormNavigation";

// ─── Types ────────────────────────────────────────────────────────────────────

interface FamilyMember {
  name: string;
  dob: string;
  relationship: string;
  residingWith: string; // "YES" | "NO" | ""
  town: string;
  state: string;
}

interface NomineeRow {
  name: string;
  relationship: string;
  address: string;
}

interface FormState {
  employerCode: string;
  // Section A
  insuranceNo: string;
  name: string;
  fatherHusbandName: string;
  dobDD: string;
  dobMM: string;
  dobYY: string;
  maritalStatus: string; // M | U | W
  sex: string; // M | F
  presentAddress: string;
  presentPin: string[];
  presentEmail: string;
  permanentAddress: string;
  permanentPin: string[];
  permanentEmail: string;
  branchOffice: string;
  dispensary: string;
  // Section B
  dobApptDay: string;
  dobApptMonth: string;
  dobApptYear: string;
  employerNameAddress: string;
  previousInsNo: string;
  previousEmpCode: string;
  previousEmployerAddress: string;
  // Section C - nominees
  nominees: NomineeRow[];
  // Section D - family
  family: FamilyMember[];
  // TI Card
  tiName: string;
  tiInsNo: string;
  tiDateOfEntry: string;
  tiFatherHusband: string;
  tiDob: string;
  tiBranchOffice: string;
  tiDispensary: string;
  tiEmployerDetails: string;
  tiValidity: string;
  photo: File | null;
}

const makePin = () => ["", "", "", "", "", ""];
const makeNominee = (): NomineeRow => ({ name: "", relationship: "", address: "" });
const makeFamily = (): FamilyMember => ({ name: "", dob: "", relationship: "", residingWith: "", town: "", state: "" });

const initialForm: FormState = {
  employerCode: "",
  insuranceNo: "",
  name: "",
  fatherHusbandName: "",
  dobDD: "",
  dobMM: "",
  dobYY: "",
  maritalStatus: "",
  sex: "",
  presentAddress: "",
  presentPin: makePin(),
  presentEmail: "",
  permanentAddress: "",
  permanentPin: makePin(),
  permanentEmail: "",
  branchOffice: "",
  dispensary: "",
  dobApptDay: "",
  dobApptMonth: "",
  dobApptYear: "",
  employerNameAddress: "",
  previousInsNo: "",
  previousEmpCode: "",
  previousEmployerAddress: "",
  nominees: [makeNominee()],
  family: Array.from({ length: 4 }, makeFamily),
  tiName: "",
  tiInsNo: "",
  tiDateOfEntry: "",
  tiFatherHusband: "",
  tiDob: "",
  tiBranchOffice: "",
  tiDispensary: "",
  tiEmployerDetails: "",
  tiValidity: "",
  photo: null,
};

// ─── Shared style helpers ─────────────────────────────────────────────────────

const inp =
  "w-full bg-transparent outline-none font-serif text-caption text-black px-0.5 py-0";
const txta =
  "w-full bg-transparent outline-none font-serif text-caption text-black px-0.5 py-0 resize-none";
const cellBorder = "border border-black";
const th = `${cellBorder} bg-muted font-bold text-caption text-center px-1 py-1 align-middle`;

// ─── Small reusable cells ─────────────────────────────────────────────────────

function Td({ children, className = "", colSpan = 1, rowSpan = 1, style = {} }: {
  children?: React.ReactNode; className?: string; colSpan?: number; rowSpan?: number; style?: React.CSSProperties;
}) {
  return (
    <td className={`${cellBorder} px-1 py-0.5 align-top text-caption font-serif ${className}`} colSpan={colSpan} rowSpan={rowSpan} style={style}>
      {children}
    </td>
  );
}

function Th({ children, colSpan = 1, rowSpan = 1, style = {} }: {
  children: React.ReactNode; colSpan?: number; rowSpan?: number; style?: React.CSSProperties;
}) {
  return (
    <th className={th} colSpan={colSpan} rowSpan={rowSpan} style={style}>{children}</th>
  );
}

// ─── PIN boxes ───────────────────────────────────────────────────────────────

function PinBoxes({ values, onChange }: { values: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="flex gap-0.5 mt-1 items-center">
      {values.map((v, i) => (
        <input
          key={i}
          type="text"
          maxLength={1}
          value={v}
          onChange={(e) => {
            const updated = [...values];
            updated[i] = e.target.value;
            onChange(updated);
          }}
          className="outline-none text-center font-serif text-caption bg-transparent"
          style={{ border: "1px solid #000", width: 18, height: 18 }}
        />
      ))}
    </div>
  );
}

// ─── Seg boxes (DD MM YY / Day Month Year) ───────────────────────────────────

function SegInput({ value, onChange, width, maxLen, placeholder }: {
  value: string; onChange: (v: string) => void; width?: number; maxLen?: number; placeholder?: string;
}) {
  return (
    <input
      type="text"
      maxLength={maxLen}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="outline-none text-center font-serif text-caption bg-transparent"
      style={{ border: "1px solid #000", width: width ?? 30, height: 20 }}
    />
  );
}

// ─── Sig Line ────────────────────────────────────────────────────────────────

function SigLine({ width = 180 }: { width?: number }) {
  return <span style={{ borderBottom: "1px solid #000", display: "inline-block", width, height: 18 }} />;
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function ESIForm1() {
  const containerRef = useRef<any>(null);
  useFormNavigation(containerRef);

  const [searchParams] = useSearchParams();
  const candidateId = searchParams.get("candidateId");
  const autoPrint = searchParams.get("autoPrint") === "true";
  const hasPrinted = useRef(false);
  const [dataLoaded, setDataLoaded] = useState(false);

  useEffect(() => {
    if (candidateId) {
      getESISubmission(candidateId).then(res => {
        if (res.success && res.data && res.data.formData) {
          setForm(res.data.formData);
        }
      }).catch(() => console.log("No existing ESI form found"))
        .finally(() => setDataLoaded(true));
      return;
    }
    setDataLoaded(true);
  }, [candidateId]);

  useEffect(() => {
    if (!autoPrint || !dataLoaded || hasPrinted.current) return;
    hasPrinted.current = true;
    setTimeout(() => window.print(), 500);
  }, [autoPrint, candidateId, dataLoaded]);

  const [form, setForm] = useState<FormState>(initialForm);
  const photoRef = useRef<HTMLInputElement>(null);
  const [photoURL, setPhotoURL] = useState<string | null>(null);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const setNominee = (i: number, key: keyof NomineeRow, value: string) => {
    const updated = [...form.nominees];
    updated[i] = { ...updated[i], [key]: value };
    set("nominees", updated);
  };

  const setFamily = (i: number, key: keyof FamilyMember, value: string) => {
    const updated = [...form.family];
    updated[i] = { ...updated[i], [key]: value };
    set("family", updated);
  };

  const handlePhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    if (file) {
      set("photo", file);
      setPhotoURL(URL.createObjectURL(file));
    }
  };

  return (
    <div ref={containerRef}
      className="min-h-screen flex flex-col items-center pb-5 gap-4"
      style={{ background: "#d0d0d0", fontFamily: "'Times New Roman', Times, serif" }}
    >
      <FormSubmitHeader
        formTitle="ESI Form - 1"
        storageKeyPrefix="esi_submission_"
        formType="esi"
        candidateName={form.name || "Candidate"}
        candidateEmail={form.presentEmail || ""}
        pdfPageSelector=".esic-page"
        getCurrentData={() => form}
      />

      {/* Download button */}
      {!candidateId && (
        <div className="flex justify-end no-print mt-5" style={{ width: 820 }}>
          <button
            onClick={() => downloadFormPdf(".esic-page", "esi-form-1.pdf")}
            className="bg-primary hover:bg-primary text-primary-foreground font-bold px-6 py-2 rounded text-sm"
          >
            Download PDF
          </button>
        </div>
      )}

      <div className="esic-page bg-card">

        {/* ── TOP HEADER ── */}
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <div className="w-14 h-14 rounded-full border border-border flex items-center justify-center shrink-0 overflow-hidden bg-card">
              <img src={esicLogo} alt="ESIC logo" className="max-w-full max-h-full object-contain" />
            </div>
            <span className="font-bold text-caption">Employer's Code No.</span>
          </div>
          <input
            type="text"
            value={form.employerCode}
            onChange={(e) => set("employerCode", e.target.value)}
            className="outline-none font-serif text-caption bg-transparent text-center"
            style={{ border: "1px solid #000", width: 300, height: 26 }}
          />
          <div className="text-right">
            <div className="font-bold text-caption tracking-wide">DECLARATION FORM</div>
            <div className="font-bold text-caption">FORM - 1</div>
          </div>
        </div>

        {/* ── SECTIONS A + B ── */}
        <table className="w-full border-collapse border border-black text-caption font-serif">
          <tbody>
            <tr>
              {/* ── SECTION A ── */}
              <td className="border border-black align-top p-0" style={{ width: "55%" }}>
                <div className="font-bold px-1.5 py-1 text-caption">(A) Insured Person's Particulars</div>
                <table className="w-full border-collapse">
                  <tbody>
                    {/* 1 - Insurance No */}
                    <tr>
                      <Td className="font-bold text-center w-7">1</Td>
                      <Td style={{ width: 100 }}>Insurance No.</Td>
                      <Td><input type="text" className={inp} value={form.insuranceNo} onChange={(e) => set("insuranceNo", e.target.value)} /></Td>
                    </tr>

                    {/* 2 - Name */}
                    <tr>
                      <Td className="font-bold text-center">2</Td>
                      <Td>Name<br /><span className="text-caption">(in block capital)</span></Td>
                      <Td><input type="text" className={inp} value={form.name} onChange={(e) => set("name", e.target.value)} /></Td>
                    </tr>

                    {/* 3 - Father/Husband */}
                    <tr>
                      <Td className="font-bold text-center">3</Td>
                      <Td>Father's/<br />Husband's Name</Td>
                      <Td><input type="text" className={inp} value={form.fatherHusbandName} onChange={(e) => set("fatherHusbandName", e.target.value)} /></Td>
                    </tr>

                    {/* 4 - DOB + Marital + Sex */}
                    <tr>
                      <Td className="font-bold text-center align-middle">4</Td>
                      <Td className="align-middle">Date of Birth</Td>
                      <Td>
                        <div className="flex items-end gap-3">
                          <div className="flex flex-col items-center gap-0.5">
                            <span className="text-caption">DD</span>
                            <SegInput value={form.dobDD} onChange={(v) => set("dobDD", v)} width={28} maxLen={2} />
                          </div>
                          <div className="flex flex-col items-center gap-0.5">
                            <span className="text-caption">MM</span>
                            <SegInput value={form.dobMM} onChange={(v) => set("dobMM", v)} width={28} maxLen={2} />
                          </div>
                          <div className="flex flex-col items-center gap-0.5">
                            <span className="text-caption">YY</span>
                            <SegInput value={form.dobYY} onChange={(v) => set("dobYY", v)} width={38} maxLen={4} />
                          </div>
                          <div className="ml-2 text-caption flex flex-col gap-1">
                            <div>
                              <span className="font-bold mr-1">5. Marital Status</span>
                              <select
                                value={form.maritalStatus}
                                onChange={(e) => set("maritalStatus", e.target.value)}
                                className="outline-none font-serif text-caption bg-transparent"
                                style={{ border: "1px solid #000" }}
                              >
                                <option value=""></option>
                                <option value="M">M - Married</option>
                                <option value="U">U - Unmarried</option>
                                <option value="W">W - Widow/Widower</option>
                              </select>
                            </div>
                            <div>
                              <span className="font-bold mr-1">6. Sex</span>
                              <select
                                value={form.sex}
                                onChange={(e) => set("sex", e.target.value)}
                                className="outline-none font-serif text-caption bg-transparent"
                                style={{ border: "1px solid #000" }}
                              >
                                <option value=""></option>
                                <option value="M">M</option>
                                <option value="F">F</option>
                              </select>
                            </div>
                          </div>
                        </div>
                      </Td>
                    </tr>

                    {/* 7 & 8 - Addresses */}
                    <tr>
                      <Td colSpan={3} className="p-0">
                        <div className="flex">
                          <div className="flex-1 border-r border-black px-1.5 py-1.5">
                            <div className="font-bold text-caption mb-1">7 &nbsp;Present Address</div>
                            <textarea className={txta} rows={3} value={form.presentAddress} onChange={(e) => set("presentAddress", e.target.value)} />
                            <div className="flex items-center gap-1 mt-1 text-caption">
                              <span>Pin :</span>
                              <PinBoxes values={form.presentPin} onChange={(v) => set("presentPin", v)} />
                            </div>
                            <div className="mt-1 text-caption flex items-center gap-1">
                              <span>e-mail address</span>
                              <input type="email" className={inp} style={{ width: 140 }} value={form.presentEmail} onChange={(e) => set("presentEmail", e.target.value)} />
                            </div>
                          </div>
                          <div className="flex-1 px-1.5 py-1.5">
                            <div className="font-bold text-caption mb-1">8. Permanent Address</div>
                            <textarea className={txta} rows={3} value={form.permanentAddress} onChange={(e) => set("permanentAddress", e.target.value)} />
                            <div className="flex items-center gap-1 mt-1 text-caption">
                              <span>Pin :</span>
                              <PinBoxes values={form.permanentPin} onChange={(v) => set("permanentPin", v)} />
                            </div>
                            <div className="mt-1 text-caption flex items-center gap-1">
                              <span>e-mail address</span>
                              <input type="email" className={inp} style={{ width: 140 }} value={form.permanentEmail} onChange={(e) => set("permanentEmail", e.target.value)} />
                            </div>
                          </div>
                        </div>
                      </Td>
                    </tr>

                    {/* Branch / Dispensary */}
                    <tr>
                      <Td colSpan={3} className="p-0">
                        <div className="flex">
                          <div className="flex-1 border-r border-black px-1.5 py-1.5 text-caption flex items-center gap-1">
                            <span className="font-bold whitespace-nowrap">Branch office:</span>
                            <input type="text" className={inp} value={form.branchOffice} onChange={(e) => set("branchOffice", e.target.value)} />
                          </div>
                          <div className="flex-1 px-1.5 py-1.5 text-caption flex items-center gap-1">
                            <span className="font-bold whitespace-nowrap">Dispensary :</span>
                            <input type="text" className={inp} value={form.dispensary} onChange={(e) => set("dispensary", e.target.value)} />
                          </div>
                        </div>
                      </Td>
                    </tr>
                  </tbody>
                </table>
              </td>

              {/* ── SECTION B ── */}
              <td className="border border-black align-top p-0" style={{ width: "45%" }}>
                <div className="font-bold px-1.5 py-1 text-caption">(B) Employer's Particulars</div>
                <table className="w-full border-collapse">
                  <tbody>
                    {/* 10 - Date of Appointment */}
                    <tr>
                      <Td style={{ width: 130 }}>
                        <span className="font-bold">10. &nbsp;Date of<br />Appointment</span>
                      </Td>
                      <Td>
                        <div className="flex items-end gap-2">
                          <div className="flex flex-col items-center gap-0.5">
                            <span className="text-caption">Day</span>
                            <SegInput value={form.dobApptDay} onChange={(v) => set("dobApptDay", v)} width={30} maxLen={2} />
                          </div>
                          <div className="flex flex-col items-center gap-0.5">
                            <span className="text-caption">Month</span>
                            <SegInput value={form.dobApptMonth} onChange={(v) => set("dobApptMonth", v)} width={36} maxLen={2} />
                          </div>
                          <div className="flex flex-col items-center gap-0.5">
                            <span className="text-caption">Year</span>
                            <SegInput value={form.dobApptYear} onChange={(v) => set("dobApptYear", v)} width={44} maxLen={4} />
                          </div>
                        </div>
                      </Td>
                    </tr>

                    {/* 11 - Employer Name & Address */}
                    <tr>
                      <Td colSpan={2}>
                        <div className="font-bold text-caption mb-0.5">11. Name &amp; Address of the employer</div>
                        <textarea className={txta} rows={2} value={form.employerNameAddress} onChange={(e) => set("employerNameAddress", e.target.value)} />
                      </Td>
                    </tr>

                    {/* 12 - Previous Employment */}
                    <tr>
                      <Td colSpan={2}>
                        <div className="font-bold text-caption mb-1">
                          12. &nbsp;In case of any previous employment<br />
                          &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;please fillup the details as under:-
                        </div>
                        <div className="flex items-center gap-1 text-caption mb-0.5">
                          <span>Previous Ins. No.</span>
                          <input type="text" className={inp} style={{ width: 160 }} value={form.previousInsNo} onChange={(e) => set("previousInsNo", e.target.value)} />
                        </div>
                        <div className="flex items-center gap-1 text-caption mb-0.5">
                          <span>Emplrs. Code No.</span>
                          <input type="text" className={inp} style={{ width: 150 }} value={form.previousEmpCode} onChange={(e) => set("previousEmpCode", e.target.value)} />
                        </div>
                        <div className="font-bold text-caption mb-0.5">Name &amp; Address of the previous employer</div>
                        <textarea className={txta} rows={2} value={form.previousEmployerAddress} onChange={(e) => set("previousEmployerAddress", e.target.value)} />
                      </Td>
                    </tr>
                  </tbody>
                </table>
              </td>
            </tr>
          </tbody>
        </table>

        {/* ── SECTION C: Nominee ── */}
        <div className="mt-1 text-caption italic mb-0.5">
          (c) Details of the nominee u/s 71 of ESI Act1948 / Rule 56(2) of ESI (Central) Rules 1950 for payment of cash benefit in the event of death
        </div>
        <table className="w-full border-collapse border border-black text-caption font-serif">
          <thead>
            <tr>
              <Th style={{ width: "33%" }}>Name of the Nominee</Th>
              <Th style={{ width: "33%" }}>Relationship with insured person</Th>
              <Th style={{ width: "34%" }}>Address</Th>
            </tr>
          </thead>
          <tbody>
            {form.nominees.map((nom, i) => (
              <tr key={i}>
                <Td>
                  <input type="text" className={inp} value={nom.name} onChange={(e) => setNominee(i, "name", e.target.value)} />
                </Td>
                <Td>
                  <input type="text" className={inp} value={nom.relationship} onChange={(e) => setNominee(i, "relationship", e.target.value)} />
                </Td>
                <Td>
                  <textarea className={txta} rows={1} value={nom.address} onChange={(e) => setNominee(i, "address", e.target.value)} />
                </Td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Declaration */}
        <div className="mt-1 text-caption leading-snug text-justify">
          I hereby declare that the above particulars have been given by me and are correct to the best of my knowledge and belief. &nbsp;I also undertake to
          intimate to the corporation any change in the membership of my family within 15 days of such change having occurred.
        </div>
        <div className="mt-1 font-bold text-caption">Counter Signature of the Employer</div>
        <div className="flex justify-between mt-2">
          <div className="text-caption text-center">
            <SigLine width={180} /><br />
            <span>Signature with Seal</span>
          </div>
          <div className="text-caption text-center">
            <SigLine width={180} /><br />
            <span>Signature / T.I. of I P</span>
          </div>
        </div>

        {/* ── SECTION D: Family Particulars ── */}
        <div className="mt-2 font-bold text-caption mb-0.5">(D) FAMILY PARTICULARS OF INSURED PERSON</div>
        <table className="w-full border-collapse border border-black text-caption font-serif">
          <thead>
            <tr>
              <Th rowSpan={2} style={{ width: "5%" }}>Sl.<br />No.</Th>
              <Th rowSpan={2} style={{ width: "20%" }}>Name</Th>
              <Th rowSpan={2} style={{ width: "14%" }}>Date of Birth</Th>
              <Th rowSpan={2} style={{ width: "18%" }}>Relationship with<br />insured person</Th>
              <Th rowSpan={2} style={{ width: "18%" }}>Whether residing with<br />him/her or not<br />YES / NO</Th>
              <Th colSpan={2} style={{ width: "25%" }}>If No, State place of<br />Residence</Th>
            </tr>
            <tr>
              <Th>TOWN</Th>
              <Th>STATE</Th>
            </tr>
          </thead>
          <tbody>
            {form.family.map((fam, i) => (
              <tr key={i} style={{ height: 18 }}>
                <Td className="text-center font-bold">{i + 1}</Td>
                <Td><input type="text" className={inp} value={fam.name} onChange={(e) => setFamily(i, "name", e.target.value)} /></Td>
                <Td><input type="date" className={inp} value={fam.dob} onChange={(e) => setFamily(i, "dob", e.target.value)} /></Td>
                <Td><input type="text" className={inp} value={fam.relationship} onChange={(e) => setFamily(i, "relationship", e.target.value)} /></Td>
                <Td className="text-center">
                  <label className="mr-2 cursor-pointer">
                    <input type="radio" name={`res${i}`} value="YES" checked={fam.residingWith === "YES"} onChange={() => setFamily(i, "residingWith", "YES")} className="mr-0.5" />YES
                  </label>
                  <label className="cursor-pointer">
                    <input type="radio" name={`res${i}`} value="NO" checked={fam.residingWith === "NO"} onChange={() => setFamily(i, "residingWith", "NO")} className="mr-0.5" />NO
                  </label>
                </Td>
                <Td><input type="text" className={inp} value={fam.town} onChange={(e) => setFamily(i, "town", e.target.value)} /></Td>
                <Td><input type="text" className={inp} value={fam.state} onChange={(e) => setFamily(i, "state", e.target.value)} /></Td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* ── ESI CORPORATION TEMPORARY IDENTITY CARD ── */}
        <div className="flex gap-4 justify-between items-start mt-2">
          {/* TI Card */}
          <div className="flex-1">
            <div className="text-center font-bold text-caption">ESI CORPORATION</div>
            <div className="text-center text-caption mb-0.5">Temporary Identity Card</div>
            <table className="w-full border-collapse border border-black text-caption font-serif">
              <tbody>
                <tr>
                  <td className={`${cellBorder} font-bold px-1 py-0.5 whitespace-nowrap w-[130px]`}>Name</td>
                  <td className={cellBorder} colSpan={3} style={{ padding: "2px 4px" }}>
                    <input type="text" className={inp} value={form.tiName} onChange={(e) => set("tiName", e.target.value)} />
                  </td>
                </tr>
                <tr>
                  <td className={`${cellBorder} font-bold px-1 py-0.5`}>Ins No</td>
                  <td className={cellBorder} style={{ padding: "2px 4px" }}><input type="text" className={inp} value={form.tiInsNo} onChange={(e) => set("tiInsNo", e.target.value)} /></td>
                  <td className={`${cellBorder} font-bold px-1 py-0.5 whitespace-nowrap w-[90px]`}>Date of Entry</td>
                  <td className={cellBorder} style={{ padding: "2px 4px" }}><input type="date" className={inp} value={form.tiDateOfEntry} onChange={(e) => set("tiDateOfEntry", e.target.value)} /></td>
                </tr>
                <tr>
                  <td className={`${cellBorder} font-bold px-1 py-0.5`}>Father's/<br />Husband's Name</td>
                  <td className={cellBorder} style={{ padding: "2px 4px" }}><input type="text" className={inp} value={form.tiFatherHusband} onChange={(e) => set("tiFatherHusband", e.target.value)} /></td>
                  <td className={`${cellBorder} font-bold px-1 py-0.5`}>Date of Birth</td>
                  <td className={cellBorder} style={{ padding: "2px 4px" }}><input type="date" className={inp} value={form.tiDob} onChange={(e) => set("tiDob", e.target.value)} /></td>
                </tr>
                <tr>
                  <td className={`${cellBorder} font-bold px-1 py-0.5`}>Branch Office</td>
                  <td className={cellBorder} style={{ padding: "2px 4px" }}><input type="text" className={inp} value={form.tiBranchOffice} onChange={(e) => set("tiBranchOffice", e.target.value)} /></td>
                  <td className={`${cellBorder} font-bold px-1 py-0.5`}>Dispensary</td>
                  <td className={cellBorder} style={{ padding: "2px 4px" }}><input type="text" className={inp} value={form.tiDispensary} onChange={(e) => set("tiDispensary", e.target.value)} /></td>
                </tr>
                <tr>
                  <td className={`${cellBorder} font-bold px-1 py-0.5`}>Name, Address &amp;<br />Code No. of the<br />employer</td>
                  <td className={cellBorder} colSpan={3} style={{ padding: "2px 4px" }}>
                    <textarea className={txta} rows={1} value={form.tiEmployerDetails} onChange={(e) => set("tiEmployerDetails", e.target.value)} />
                  </td>
                </tr>
              </tbody>
            </table>
            <div className="text-caption mt-0.5">
              Validity<br />
              Dated &nbsp;<SigLine width={120} />
            </div>
            <div className="flex justify-between mt-1.5 text-caption">
              <div className="text-center">
                <SigLine width={120} /><br />
                <span>Signature / T.I. of I P</span>
              </div>
              <div className="text-center">
                <SigLine width={130} /><br />
                <span>Signature of B.M. with Seal</span>
              </div>
            </div>
          </div>

          {/* Photo + valid notice */}
          <div className="text-right shrink-0" style={{ width: 160 }}>
            <div className="text-caption mb-1">Valid for 3 months from date of appointment</div>
            <div
              className="border border-black flex items-center justify-center cursor-pointer ml-auto relative overflow-hidden"
              style={{ width: 85, height: 100, fontSize: 8.5, color: "#555", textAlign: "center" }}
              onClick={() => photoRef.current?.click()}
            >
              {photoURL ? (
                <img src={photoURL} alt="photo" className="absolute inset-0 w-full h-full object-cover" />
              ) : (
                <span>Space for<br />photograph</span>
              )}
              <input ref={photoRef} type="file" accept="image/*" className="hidden" onChange={handlePhoto} />
            </div>
          </div>
        </div>

      </div>


    </div>
  );
}
