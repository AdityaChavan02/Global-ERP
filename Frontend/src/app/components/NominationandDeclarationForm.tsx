import { useState, useRef, useEffect } from "react";
import { useSearchParams } from "react-router";
import { SharedLogo } from "./SharedLogo";
import { FormSubmitHeader } from "./FormSubmitHeader";
import { getNominationSubmission } from "../services/formSubmissionApi";
import { downloadFormPdf } from "../lib/formPdf";
import "./NominationandDeclarationForm.css";
import { useFormNavigation } from "../hooks/useFormNavigation";

// ─── Types ────────────────────────────────────────────────────────────────────

interface EPFNominee {
  nameAddress: string;
  relationship: string;
  dob: string;
  shareAmount: string;
  guardianDetails: string;
}

interface FamilyMember {
  name: string;
  address: string;
  dob: string;
  relationship: string;
}

interface FormState {
  // Personal
  name: string;
  fatherHusbandName: string;
  dob: string;
  sex: string;
  maritalStatus: string;
  acct1: string;
  acct2: string;
  acct3: string;
  acct4: string;
  addrPermanent: string;
  addrTemporary: string;
  dojEPF: string;
  dojEPS: string;
  // Part A
  epfNominees: EPFNominee[];
  // Part B
  familyMembers: FamilyMember[];
  nomBName: string;
  nomBRelationship: string;
  nomBDob: string;
  // Signatures / declaration
  subDate: string;
  subPlace: string;
  empDate: string;
  estName: string;
  estAddress: string;
  witnessName: string;
}

const initialForm: FormState = {
  name: "",
  fatherHusbandName: "",
  dob: "",
  sex: "",
  maritalStatus: "",
  acct1: "",
  acct2: "",
  acct3: "",
  acct4: "",
  addrPermanent: "",
  addrTemporary: "",
  dojEPF: "",
  dojEPS: "",
  epfNominees: [
    { nameAddress: "", relationship: "", dob: "", shareAmount: "", guardianDetails: "" },
    { nameAddress: "", relationship: "", dob: "", shareAmount: "", guardianDetails: "" },
    { nameAddress: "", relationship: "", dob: "", shareAmount: "", guardianDetails: "" },
  ],
  familyMembers: [
    { name: "", address: "", dob: "", relationship: "" },
    { name: "", address: "", dob: "", relationship: "" },
    { name: "", address: "", dob: "", relationship: "" },
    { name: "", address: "", dob: "", relationship: "" },
    { name: "", address: "", dob: "", relationship: "" },
  ],
  nomBName: "",
  nomBRelationship: "",
  nomBDob: "",
  subDate: "",
  subPlace: "",
  empDate: "",
  estName: "",
  estAddress: "",
  witnessName: "",
};

// ─── Shared style helpers ─────────────────────────────────────────────────────

const inputCls =
  "w-full bg-transparent outline-none text-caption font-serif text-black px-0.5 py-0.5";
const textareaCls =
  "w-full bg-transparent outline-none text-caption font-serif text-black px-0.5 py-0.5 resize-none";

// ─── Sub-components ───────────────────────────────────────────────────────────

// function SectionHead({ children }: { children: React.ReactNode }) {
//   return (
//     <td
//       colSpan={99}
//       className="bg-muted text-center font-bold text-caption px-2 py-1.5 border border-black"
//     >
//       {children}
//     </td>
//   );
// }

function TableCell({ children, className = "" }: { children?: React.ReactNode; className?: string }) {
  return (
    <td className={`border border-black px-2 py-0.5 align-middle text-caption font-serif ${className}`}>
      {children}
    </td>
  );
}

function YellowTh({ children, style = {} }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <th
      className="border border-black bg-warn-soft text-center text-caption font-bold px-1 py-1 font-serif leading-snug"
      style={style}
    >
      {children}
    </th>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function EPFForm2() {
  const containerRef = useRef<any>(null);
  useFormNavigation(containerRef);

  const [searchParams] = useSearchParams();
  const candidateId = searchParams.get("candidateId");
  const autoPrint = searchParams.get("autoPrint") === "true";
  const hasPrinted = useRef(false);
  const [dataLoaded, setDataLoaded] = useState(false);

  useEffect(() => {
    if (candidateId) {
      getNominationSubmission(candidateId).then(res => {
        if (res.success && res.data && res.data.formData) {
          setForm(res.data.formData);
        }
      }).catch(() => console.log("No existing nomination form found"))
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
  const printRef = useRef<HTMLDivElement>(null);

  const set = (key: keyof FormState, value: string) =>
    setForm((f) => ({ ...f, [key]: value }));

  const setNominee = (i: number, key: keyof EPFNominee, value: string) => {
    const updated = [...form.epfNominees];
    updated[i] = { ...updated[i], [key]: value };
    setForm((f) => ({ ...f, epfNominees: updated }));
  };

  const setFamily = (i: number, key: keyof FamilyMember, value: string) => {
    const updated = [...form.familyMembers];
    updated[i] = { ...updated[i], [key]: value };
    setForm((f) => ({ ...f, familyMembers: updated }));
  };

  const handlePrint = () => downloadFormPdf(".nomination-page", "nomination-and-declaration.pdf");

  return (
    <div ref={containerRef} className="min-h-screen bg-muted flex flex-col items-center pb-6 gap-5">
      <FormSubmitHeader
        formTitle="Nomination and Declaration"
        storageKeyPrefix="nomination_submission_"
        formType="nomination"
        candidateName={form.name || "Candidate"}
        candidateEmail="not-applicable" // No email field on this form
        pdfPageSelector=".nomination-page"
        getCurrentData={() => form}
      />

      {/* Print button */}
      {!candidateId && (
        <div className="w-[820px] flex justify-end no-print mt-5">
          <button
            onClick={handlePrint}
            className="bg-crit hover:bg-crit text-primary-foreground font-bold px-6 py-2.5 rounded text-sm tracking-wide transition-colors"
          >
            Download PDF
          </button>
        </div>
      )}

      <div ref={printRef} className="flex flex-col gap-5 items-center">
        {/* ══════════════════════════════════════════
            PAGE 1
        ══════════════════════════════════════════ */}
        <div className="nomination-page bg-card">
          {/* Header */}
          <div className="text-center mb-4">
            <div className="flex items-center justify-center gap-4 mb-1">
              <SharedLogo />
              <div className="flex-1">
                <div className="font-bold text-caption">FORM - 2 ( Revised)</div>
                <div className="font-bold text-section uppercase tracking-wide leading-tight">
                  Nomination and Declaration Form
                </div>
                <div className="font-bold text-caption tracking-wide">
                  FOR EXEMPTED / UNEXEMPTED ESTABLISHMENTS
                </div>
              </div>
            </div>
            <div className="text-caption mt-1">
              Declaration and Nomination Form Under the Employee's Provident Funds &amp; Employees' Pension Scheme
            </div>
            <div className="text-caption text-foreground">
              (Paragraph 33 &amp; 61 (1) of the Employees' Provident Fund Scheme, 1952 &amp; Paragraph 18 of the Employees's Pension Scheme, 1995)
            </div>
          </div>

          {/* Personal Details Table */}
          <table className="w-full border-collapse border border-black mb-4 text-caption font-serif">
            <tbody>
              {/* Row 1 - Name */}
              <tr>
                <TableCell className="w-7 font-bold text-center">1</TableCell>
                <TableCell className="w-44">Name ( In Block Letters)</TableCell>
                <TableCell className="w-4 text-center">:</TableCell>
                <TableCell>
                  <input
                    type="text"
                    className={inputCls}
                    value={form.name}
                    onChange={(e) => set("name", e.target.value)}
                    placeholder="Full name in block letters"
                  />
                </TableCell>
              </tr>

              {/* Row 2 - Father/Husband */}
              <tr>
                <TableCell className="font-bold text-center">2</TableCell>
                <TableCell>Father's / Husband's Name</TableCell>
                <TableCell className="text-center">:</TableCell>
                <TableCell>
                  <input type="text" className={inputCls} value={form.fatherHusbandName} onChange={(e) => set("fatherHusbandName", e.target.value)} />
                </TableCell>
              </tr>

              {/* Row 3 - DOB */}
              <tr>
                <TableCell className="font-bold text-center">3</TableCell>
                <TableCell>Date of Birth</TableCell>
                <TableCell className="text-center">:</TableCell>
                <TableCell>
                  <input type="date" className={inputCls} style={{ width: 160 }} value={form.dob} onChange={(e) => set("dob", e.target.value)} />
                </TableCell>
              </tr>

              {/* Row 4 - Sex */}
              <tr>
                <TableCell className="font-bold text-center">4</TableCell>
                <TableCell>Sex</TableCell>
                <TableCell className="text-center">:</TableCell>
                <TableCell>
                  <label className="mr-5 cursor-pointer">
                    <input type="radio" name="sex" value="Male" checked={form.sex === "Male"} onChange={() => set("sex", "Male")} className="mr-1" />
                    Male
                  </label>
                  <label className="cursor-pointer">
                    <input type="radio" name="sex" value="Female" checked={form.sex === "Female"} onChange={() => set("sex", "Female")} className="mr-1" />
                    Female
                  </label>
                </TableCell>
              </tr>

              {/* Row 5 - Marital Status */}
              <tr>
                <TableCell className="font-bold text-center">5</TableCell>
                <TableCell>Marital Status</TableCell>
                <TableCell className="text-center">:</TableCell>
                <TableCell>
                  {["Married", "Unmarried", "Widow/Widower"].map((opt) => (
                    <label key={opt} className="mr-5 cursor-pointer">
                      <input type="radio" name="marital" value={opt} checked={form.maritalStatus === opt} onChange={() => set("maritalStatus", opt)} className="mr-1" />
                      {opt}
                    </label>
                  ))}
                </TableCell>
              </tr>

              {/* Row 6 - Account Number */}
              <tr>
                <TableCell className="font-bold text-center">6</TableCell>
                <TableCell>Account Number</TableCell>
                <TableCell className="text-center">:</TableCell>
                <TableCell>
                  <div className="flex gap-1 items-center">
                    {[
                      { key: "acct1" as const, w: 90, ph: "Est. Code" },
                      { key: "acct2" as const, w: 36, ph: "/" },
                      { key: "acct3" as const, w: 90, ph: "Extension" },
                      { key: "acct4" as const, w: 70, ph: "Account No." },
                    ].map(({ key, w, ph }) => (
                      <div key={key} className="border border-black flex items-center" style={{ width: w, height: 24 }}>
                        <input
                          type="text"
                          className="outline-none bg-transparent text-caption font-serif text-center w-full"
                          placeholder={ph}
                          value={form[key]}
                          onChange={(e) => set(key, e.target.value)}
                        />
                      </div>
                    ))}
                  </div>
                </TableCell>
              </tr>

              {/* Row 7 - Address */}
              <tr>
                <TableCell className="font-bold text-center">7</TableCell>
                <TableCell>Address</TableCell>
                <TableCell />
                <td className="border border-black p-0 align-top">
                  <div className="border-b border-black px-2 py-1.5 flex items-center">
                    <span className="text-caption font-serif mr-2 shrink-0">Permanent :</span>
                    <textarea
                      className={textareaCls}
                      rows={2}
                      value={form.addrPermanent}
                      onChange={(e) => set("addrPermanent", e.target.value)}
                    />
                  </div>
                  <div className="px-2 py-1.5 flex items-center">
                    <span className="text-caption font-serif mr-2 shrink-0">Temporary :</span>
                    <textarea
                      className={textareaCls}
                      rows={2}
                      value={form.addrTemporary}
                      onChange={(e) => set("addrTemporary", e.target.value)}
                    />
                  </div>
                </td>
              </tr>

              {/* Row 8 - Date of Joining */}
              <tr>
                <TableCell className="font-bold text-center">8</TableCell>
                <TableCell>Date of Joining</TableCell>
                <TableCell className="text-center">:</TableCell>
                <td className="border border-black p-0 align-top">
                  <div className="border-b border-black px-2 py-1.5 flex items-center gap-2">
                    <span className="text-caption font-serif mr-2 shrink-0">EPF :</span>
                    <input type="date" className={inputCls} style={{ width: 160 }} value={form.dojEPF} onChange={(e) => set("dojEPF", e.target.value)} />
                  </div>
                  <div className="px-2 py-1.5 flex items-center gap-2">
                    <span className="text-caption font-serif mr-2 shrink-0">EPS :</span>
                    <input type="date" className={inputCls} style={{ width: 160 }} value={form.dojEPS} onChange={(e) => set("dojEPS", e.target.value)} />
                  </div>
                </td>
              </tr>
            </tbody>
          </table>

          {/* PART A */}
          <div className="text-center font-bold text-caption mb-2 tracking-wide">PART - A (EPF)</div>
          <p className="text-caption font-serif mb-3 leading-relaxed text-justify">
            I here by nominate the person(s) / cancel the nomination made by me previously and person(s) mentioned below to
            receive the amount standing to my credit in the Employees' Provident Fund, in the event of my death.
          </p>

          {/* EPF Nominee Table */}
          <table className="w-full border-collapse border border-black mb-3 text-caption font-serif">
            <thead>
              <tr>
                <YellowTh style={{ width: "22%" }}>Name &amp; Address of the<br />Nominee/ Nominees</YellowTh>
                <YellowTh style={{ width: "16%" }}>Nominee's relationship<br />with the member</YellowTh>
                <YellowTh style={{ width: "10%" }}>Date of<br />Birth</YellowTh>
                <YellowTh style={{ width: "24%" }}>Total amount of share of<br />accumalation in provident<br />fund to be paid to each nominee</YellowTh>
                <YellowTh style={{ width: "28%" }}>if the nominee is minor name &amp;<br />address &amp; relationship of the<br />guardian who may recive the amount</YellowTh>
              </tr>
              <tr>
                {[1, 2, 3, 4, 5].map((n) => (
                  <td key={n} className="border border-black text-center font-bold text-caption bg-muted py-0.5">{n}</td>
                ))}
              </tr>
            </thead>
            <tbody>
              {form.epfNominees.map((nom, i) => (
                <tr key={i} style={{ height: 60 }}>
                  <td className="border border-black p-1 align-top">
                    <textarea className={textareaCls} rows={3} value={nom.nameAddress} onChange={(e) => setNominee(i, "nameAddress", e.target.value)} />
                  </td>
                  <td className="border border-black p-1 align-top">
                    <input type="text" className={inputCls} value={nom.relationship} onChange={(e) => setNominee(i, "relationship", e.target.value)} />
                  </td>
                  <td className="border border-black p-1 align-top">
                    <input type="date" className={inputCls} value={nom.dob} onChange={(e) => setNominee(i, "dob", e.target.value)} />
                  </td>
                  <td className="border border-black p-1 align-top">
                    <input type="text" className={inputCls} value={nom.shareAmount} onChange={(e) => setNominee(i, "shareAmount", e.target.value)} />
                  </td>
                  <td className="border border-black p-1 align-top">
                    <textarea className={textareaCls} rows={3} value={nom.guardianDetails} onChange={(e) => setNominee(i, "guardianDetails", e.target.value)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Certifications */}
          <ol className="list-none mb-2 space-y-0.5">
            {[
              "Certified that I have no family as defined in para 2 (g) of the Employee's Provident Fund Scheme 1952 and should I acquire a family hereafter the above nomination should be deemed as cancelled",
              "Certified that my father / mother is / are depended upon me.",
              "Unmarried members in the absence of dependent parents may nominate any other person to receive the shares",
            ].map((text, i) => (
              <li key={i} className="flex gap-2 text-caption font-serif leading-relaxed">
                <span className="font-bold shrink-0 w-3">{i + 1}</span>
                <span>{text}</span>
              </li>
            ))}
          </ol>

          {/* Note + Signature */}
          <div className="flex justify-between items-end mt-1.5">
            <div className="border border-black px-2 py-1 text-caption font-serif leading-relaxed" style={{ width: "52%" }}>
              <strong>Note:</strong> A Fresh nomination shall be made by the member on
              his/her marriage and any nomination made before such
              marriage shall be deemed to be invalid
            </div>
            <div className="text-center text-caption font-serif">
              <div style={{ minWidth: 200, height: 12 }} />
              <div className="mt-0.5">Signature or thumb impression of the Subscriber</div>
            </div>
          </div>

          {/* Footer */}
          <div className="flex justify-between mt-2 text-caption text-muted-foreground">
            <span>Confidential</span>
            <span>Page 1 of 2</span>
          </div>
        </div>

        {/* ══════════════════════════════════════════
            PAGE 2
        ══════════════════════════════════════════ */}
        <div className="nomination-page page-break bg-card">
          <div className="text-center font-bold text-caption mb-3 tracking-wide">PART - B (EPS)</div>

          <p className="text-caption font-serif mb-3 leading-relaxed text-justify">
            I hereby furnish below particulars of the members of my family who would be eligible to receive widow/children pension
            in the event of my death.
          </p>

          {/* Family Members Table */}
          <table className="w-full border-collapse border border-black mb-4 text-caption font-serif">
            <thead>
              <tr>
                <th className="border border-black bg-muted text-center text-caption font-bold px-2 py-1.5" style={{ width: "6%" }}>S.No</th>
                <th className="border border-black bg-muted text-center text-caption font-bold px-2 py-1.5">Name of the Family Members</th>
                <th className="border border-black bg-muted text-center text-caption font-bold px-2 py-1.5" style={{ width: "20%" }}>Address</th>
                <th className="border border-black bg-muted text-center text-caption font-bold px-2 py-1.5" style={{ width: "16%" }}>Date of Birth</th>
                <th className="border border-black bg-muted text-center text-caption font-bold px-2 py-1.5" style={{ width: "16%" }}>Relationship</th>
              </tr>
            </thead>
            <tbody>
              {form.familyMembers.map((fam, i) => (
                <tr key={i} style={{ height: 34 }}>
                  <td className="border border-black text-center font-bold text-caption font-serif">{i + 1}</td>
                  <td className="border border-black px-1.5 py-1">
                    <input type="text" className={inputCls} value={fam.name} onChange={(e) => setFamily(i, "name", e.target.value)} />
                  </td>
                  <td className="border border-black px-1.5 py-1">
                    <input type="text" className={inputCls} value={fam.address} onChange={(e) => setFamily(i, "address", e.target.value)} />
                  </td>
                  <td className="border border-black px-1.5 py-1">
                    <input type="date" className={inputCls} value={fam.dob} onChange={(e) => setFamily(i, "dob", e.target.value)} />
                  </td>
                  <td className="border border-black px-1.5 py-1">
                    <input type="text" className={inputCls} value={fam.relationship} onChange={(e) => setFamily(i, "relationship", e.target.value)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <p className="text-caption font-serif mb-3 leading-relaxed text-justify">
            I hereby nominate the following person for receiving the monthly widow pension (admissible under para 16(2) (g) (I) &amp;
            (ii) in the event of my death with out leaving any eligible family member for receiving pension.
          </p>

          {/* Nominee B Table */}
          <table className="w-full border-collapse border border-black mb-4 text-caption font-serif">
            <thead>
              <tr>
                <th className="border border-black bg-muted text-left text-caption font-bold px-2 py-1.5" style={{ width: "38%" }}>Name &amp; Address of the Nominee</th>
                <th className="border border-black bg-muted text-left text-caption font-bold px-2 py-1.5" style={{ width: "24%" }}>Relationship with the member</th>
                <th className="border border-black bg-muted text-left text-caption font-bold px-2 py-1.5" style={{ width: "20%" }}>Date of Birth</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="border border-black px-1.5 py-1 align-top" style={{ height: 56 }}>
                  <textarea className={textareaCls} rows={3} value={form.nomBName} onChange={(e) => set("nomBName", e.target.value)} />
                </td>
                <td className="border border-black px-1.5 py-1">
                  <input type="text" className={inputCls} value={form.nomBRelationship} onChange={(e) => set("nomBRelationship", e.target.value)} />
                </td>
                <td className="border border-black px-1.5 py-1">
                  <input type="date" className={inputCls} value={form.nomBDob} onChange={(e) => set("nomBDob", e.target.value)} />
                </td>
              </tr>
            </tbody>
          </table>

          <p className="text-caption font-serif mb-5 leading-relaxed text-justify">
            Certified that I have no family as defined in para 2 (vii) of the Employee's Pension Scheme 1995 and should I acquire a
            family hereafter the above nomination should be deemed as cancelled.
          </p>

          {/* Subscriber Signature block (Outside the box) */}
          <div className="flex justify-between items-end mt-4 mb-4 text-caption font-serif">
            <div className="flex items-center gap-2">
              <span>Date :</span>
              <input type="date" className={inputCls} style={{ width: 140 }} value={form.subDate} onChange={(e) => set("subDate", e.target.value)} />
            </div>
            <div className="text-center">
              <div className="text-caption text-muted-foreground font-sans italic lowercase">x</div>
              <div className="border-t border-dotted border-black w-48 mx-auto mt-1" />
              <div className="text-caption mt-1">Signature / Thumb impression of the subscriber</div>
            </div>
          </div>

          {/* Employer Certificate Box */}
          <div className="border border-black px-4 py-3 mt-4 text-caption font-serif leading-relaxed">
            <div className="text-center font-bold text-caption mb-2">CERTIFICATE BY EMPLOYER</div>

            <div className="mb-4">
              Certified that the above declaration and nomination has been signed/thumb impressed before Shri/Smt/Kum{" "}
              <input
                type="text"
                className={`${inputCls} border-b border-black`}
                style={{ display: "inline", width: 220 }}
                value={form.witnessName}
                onChange={(e) => set("witnessName", e.target.value)}
              />{" "}
              employed in my establishment after he/she has read the entry/entries have been read over to him/her by me and got confirmed by him/her.
            </div>

            <div className="flex justify-between items-start mt-2">
              {/* Left Column inside the box: Place and Date */}
              <div className="space-y-2 w-[45%]">
                <div className="flex items-center gap-2">
                  <span>Place:</span>
                  <input
                    type="text"
                    className={`${inputCls} border-b border-black`}
                    style={{ width: 150 }}
                    value={form.subPlace}
                    onChange={(e) => set("subPlace", e.target.value)}
                  />
                </div>
                <div className="flex items-center gap-2">
                  <span>Date :</span>
                  <input
                    type="date"
                    className={`${inputCls} border-b border-black`}
                    style={{ width: 150 }}
                    value={form.empDate}
                    onChange={(e) => set("empDate", e.target.value)}
                  />
                </div>
              </div>

              {/* Right Column inside the box: Employer Signature and Establishment */}
              <div className="text-right space-y-3 w-[50%]">
                <div className="text-center inline-block float-right">
                  <div style={{ height: 20 }} />
                  <div className="border-t border-dotted border-black w-48 mx-auto" />
                  <div className="text-caption mt-1 font-bold">Signature of the employer</div>
                </div>
                <div className="clear-both" />
                <div className="text-left mt-3">
                  <div className="text-caption font-bold mb-1">Name & Address of the Establishment</div>
                  <input
                    type="text"
                    className={`${inputCls} border-b border-black mb-1`}
                    style={{ width: "100%" }}
                    value={form.estName}
                    onChange={(e) => set("estName", e.target.value)}
                  />
                  <textarea
                    className={`${textareaCls} border-b border-black`}
                    rows={2}
                    style={{ width: "100%" }}
                    value={form.estAddress}
                    onChange={(e) => set("estAddress", e.target.value)}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="flex justify-between mt-3 text-caption text-muted-foreground">
            <span>Confidential</span>
            <span>Page 2 of 2</span>
          </div>
        </div>
      </div>

      {/* Print styles */}
      <style>{`
        @media print {
          .no-print { display: none !important; }
          body { background: white; }
          .bg-\\[\\#d0d0d0\\] { background: white !important; padding: 0 !important; }
          .border.border-\\[\\#888\\] { border: none !important; page-break-after: always; }
          .border.border-\\[\\#888\\]:last-child { page-break-after: avoid; }
        }
      `}</style>
    </div>
  );
}
