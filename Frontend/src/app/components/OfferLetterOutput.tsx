import { X } from "lucide-react";
import logo from "../../imports/image-1.png";
import signatureImage from "../../imports/image-18.png";

interface OfferLetterOutputProps {
  data: any;
  onClose: () => void;
}

export default function OfferLetterOutput({ data, onClose }: OfferLetterOutputProps) {
  const isConsultant = data.employmentType === "consultant";

  // ── helpers ────────────────────────────────────────────────────────────────
  const formatDate = (dateString: string) => {
    if (!dateString) return "";
    const date = new Date(dateString);
    const day = date.getDate();
    const month = date.toLocaleDateString("en-US", { month: "short" });
    const year = date.getFullYear();
    const suffix =
      day === 1 || day === 21 || day === 31 ? "st" :
        day === 2 || day === 22 ? "nd" :
          day === 3 || day === 23 ? "rd" : "th";
    return `${day}${suffix} ${month} ${year}`;
  };

  const fmt = (n: number) =>
    (n ?? 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  // ── shared page styles ─────────────────────────────────────────────────────
  const pageStyle: React.CSSProperties = {
    fontFamily: "Arial, sans-serif",
    fontSize: "11px",
    color: "#000",
    lineHeight: "1.65",
    padding: "36px 36px 24px",
    pageBreakAfter: "always" as const,
    minHeight: "297mm",
    boxSizing: "border-box",
    position: "relative",
    display: "flex",
    flexDirection: "column",
  };

  // ── shared header ──────────────────────────────────────────────────────────
  const PageHeader = () => (
    <>
      <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: "8px" }}>
        <img src={logo} alt="COMPANY" style={{ height: "82px", width: "auto" }} />
      </div>
      <div style={{ borderTop: "3px solid #010073", marginBottom: "4px" }} />
      <div style={{ borderTop: "1px solid #aaa", marginBottom: "24px" }} />
    </>
  );

  // ── shared footer ──────────────────────────────────────────────────────────
  const PageFooter = () => (
    <div style={{ marginTop: "auto", fontSize: "10px", pageBreakInside: "avoid" }}>
      <p style={{ fontWeight: "bold", marginBottom: "6px", marginTop: "12px" }}>[Company Name] (GST: [GSTIN])</p>
      <div style={{ borderTop: "3px solid #010073", paddingTop: "8px", marginBottom: "6px" }}>
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <div>
            <p style={{ margin: "2px 0" }}>Office: [business park], </p>
            <p style={{ margin: "2px 0" }}>[locality], [registered office address]</p>
          </div>
          <div style={{ textAlign: "right" }}>
            <p style={{ margin: "2px 0" }}>Phone: +91-9019265551</p>
            <p style={{ margin: "2px 0" }}>Email: company@company.in</p>
            <p style={{ margin: "2px 0" }}>Website: www.company.in</p>
          </div>
        </div>
      </div>
    </div>
  );

  // ══════════════════════════════════════════════════════════════════════════
  //  PAGE 1 — OFFER LETTER
  // ══════════════════════════════════════════════════════════════════════════
  const Page1 = () => (
    <div style={{ ...pageStyle, background: "#fff", marginBottom: "12px", fontSize: "14px", lineHeight: "1.8" }}>
      <PageHeader />

      <p style={{ marginBottom: "20px" }}>
        <strong>{formatDate(data.currentDate)}</strong>
      </p>

      <div style={{ marginBottom: "16px" }}>
        <p><strong>{data.name}</strong></p>
      </div>
      <div style={{ marginTop: "6px" }}>
        <p><strong>Mumbai</strong></p>
        <p><strong>Ref: COMPANY/HRD/Offer/2026-27</strong></p>
        <p><strong>Sub: Letter of Offer</strong></p>
        <p><strong>Dear {data.name},</strong></p>
      </div>
      <br />
      <div style={{ textAlign: "justify" }} className="space-y-4">
        <p><strong>Congratulations!</strong></p>

        <p>
          We are pleased to offer you the position of{" "}
          <strong>"{data.designation}"</strong> with our organization. You will be based
          at the <strong>{data.location}</strong>. As discussed during your interviews, you
          will be functionally reporting to <strong>{data.reportingPerson}</strong>.
        </p>

        {isConsultant ? (
          <p>
            Your monthly gross fees (Cost to company) will be of{" "}
            <strong>Rs. {fmt(data.monthlyGrossFee)} /-</strong> (a breakup of which is enclosed in{" "}
            <strong>Annexure A</strong>).
          </p>
        ) : (
          <p>
            Your initial compensation package includes an Annual CTC of{" "}
            <strong>Rs. {fmt(data.ctc)} /-</strong> (a breakup of which is enclosed in{" "}
            <strong>Annexure A</strong>).
          </p>
        )}

        <p>
          You will be joining on or before{" "}
          <strong>&nbsp;{formatDate(data.doj)}</strong>, only beyond which
          it stands cancelled, unless either party communicates or mutually agrees to the
          said delay beforehand, in writing.
        </p>

        <p>
          [Company Name] Private Limited, is a global EPC firm in India,
          renowned for delivering innovative, integrated, and reliable engineering &amp;
          construction solutions. As a trusted partner, we pride ourselves on bringing
          fresh perspectives and agile approaches to the industry offering end‑to–end
          services from concept design to construction.
        </p>

        <p>
          This journey at COMPANY is going to be challenging, rewarding, and exciting. It is
          our pleasure to have a talent like you come on board and contribute with a passion
          for making this cherished dream come true.
        </p>

        <p>
          We look forward to your joining our organization and are confident that you will
          play a key role in our company's expansion into national and international markets.
          Your detailed appointment letter will be issued to you at the time of your joining.</p>

        <p>
          Please sign a copy of this letter (in duplicate) and return it to us by{" "}
          <strong>&nbsp;{formatDate(data.signByDate)}</strong>, as a sign of
          acceptance.
        </p>

        <ol style={{ paddingLeft: "20px" }} className="space-y-1">
          <li>
            1.On acceptance of this letter, your appointment at our organization will be
            subject to clearance of Background Verification else the letter stands null and
            void.
          </li>
        </ol>
      </div>

      <div style={{ flex: 1, minHeight: "20px" }} />
      <PageFooter />
    </div >
  );

  // ══════════════════════════════════════════════════════════════════════════
  //  PAGE 2 — JOINING DOCUMENTS
  // ══════════════════════════════════════════════════════════════════════════
  const Page2 = () => (
    <div style={{ ...pageStyle, background: "#fff", marginBottom: "12px", fontSize: "14px", lineHeight: "1.8" }}>
      <PageHeader />

      <div style={{ textAlign: "justify" }} className="space-y-4">
        <ol start={2} style={{ paddingLeft: "20px" }} className="space-y-2">
          <li>
            2.On the day of your joining, you are required to submit the following:
            <ol style={{ paddingLeft: "24px", listStyleType: "decimal", marginTop: "6px" }} className="space-y-1">
              <li>Passport Size Photos (2) &amp; Stamp Size Photos (2) Recent.</li>
              <li>All relevant copies of Academic / Professional attainments and work experience / Reliving Letter.</li>
              <li>
                Address Proof – Aadhaar Card, Pan Card, Voter ID, Driving License, Electricity
                Bill, Rental Agreement.
              </li>
            </ol>
          </li>
        </ol>
        <p>On behalf of the entire team and the management, we would like to extend our warm welcome and good wishes. Welcome on board!</p>
      </div>

      <div style={{ marginTop: "24px" }}>
        <p style={{ margin: "0 0 8px 0" }}>Yours truly,</p>
        <p style={{ marginBottom: "8px" }}><strong>For [Company Name] Private Limited,</strong></p>
        <div style={{ height: "100px", marginBottom: "8px", display: "flex", alignItems: "center" }}>
          <img src={signatureImage} alt="Signature" style={{ height: "100%", width: "auto" }} />
        </div>
        <div>
          <p style={{ margin: "0 0 2px 0" }}><strong>[authorised representative]</strong></p>
          <p style={{ margin: "0" }}>CEO</p>
        </div>
      </div>

      <PageFooter />
    </div>
  );

  // ══════════════════════════════════════════════════════════════════════════
  //  PAGE 3A — ANNEXURE 1 (FULL TIME / CTC)
  // ══════════════════════════════════════════════════════════════════════════
  const AnnexureFullTime = () => (
    <div style={{ ...pageStyle, background: "#fff", display: "flex", flexDirection: "column", height: "297mm", minHeight: "unset" }}>
      <PageHeader />

      <table style={{ width: "100%", borderCollapse: "collapse", marginBottom: "0", fontSize: "9.5px", tableLayout: "fixed" }}>
        <tbody>
          <tr>
            <td colSpan={4} style={{ border: "1px solid #000", padding: "2px 4px", textAlign: "center", fontWeight: "bold", fontSize: "12px" }}>
              Annexure 1
            </td>
          </tr>
          <tr>
            <td colSpan={4} style={{ border: "1px solid #000", padding: "2px 4px", textAlign: "center", fontWeight: "bold" }}>
              Compensation Break-down Actual
            </td>
          </tr>
          {[
            { label: "Employee Name", value: data.name },
            { label: "Designation", value: data.designation },
            { label: "Department", value: data.department },
            { label: "City", value: "METRO" },
          ].map(({ label, value }) => (
            <tr key={label}>
              <td style={{ border: "1px solid #000", padding: "2px 4px", fontWeight: "bold", width: "25%" }}>{label}</td>
              <td style={{ border: "1px solid #000", padding: "2px 4px", width: "25%" }}>{value}</td>
              <td style={{ border: "1px solid #000", padding: "2px 4px", width: "25%" }}></td>
              <td style={{ border: "1px solid #000", padding: "2px 4px", width: "25%" }}></td>
            </tr>
          ))}
          <tr>
            <td style={{ border: "1px solid #000", padding: "2px 4px", fontWeight: "bold" }}>Cost to Company</td>
            <td style={{ border: "1px solid #000", padding: "2px 4px" }}>Rs.</td>
            <td style={{ border: "1px solid #000", padding: "2px 4px", backgroundColor: "#FFD966", fontWeight: "bold" }}>
              {fmt(data.totalCTC ?? data.ctc)}
            </td>
            <td style={{ border: "1px solid #000", padding: "2px 4px" }}></td>
          </tr>

          {/* Column headers */}
          <tr style={{ backgroundColor: "#D9D9D9" }}>
            <td style={{ border: "1px solid #000", padding: "2px 4px", fontWeight: "bold" }}>S.No</td>
            <td style={{ border: "1px solid #000", padding: "2px 4px", fontWeight: "bold" }}>Components</td>
            <td style={{ border: "1px solid #000", padding: "2px 4px", fontWeight: "bold", textAlign: "center" }}>PM</td>
            <td style={{ border: "1px solid #000", padding: "2px 4px", fontWeight: "bold", textAlign: "center" }}>PA</td>
          </tr>

          {/* Earnings */}
          {[
            { sno: "1", label: "BASIC + DA", pm: (data.basicPlusDa ?? data.basicSalary) / 12, pa: data.basicPlusDa ?? data.basicSalary },
            { sno: "2", label: "HRA", pm: data.hra / 12, pa: data.hra },
            { sno: "3", label: "CONVEYANCE", pm: data.conveyance / 12, pa: data.conveyance },
            { sno: "4", label: "MEDICAL ALLOWANCE", pm: data.medicalAllowance / 12, pa: data.medicalAllowance },
            { sno: "5", label: "FLEXI ALLOWANCE", pm: data.flexiAllowance / 12, pa: data.flexiAllowance },
          ].map(({ sno, label, pm, pa }) => (
            <tr key={label}>
              <td style={{ border: "1px solid #ccc", padding: "2px 4px" }}>{sno}</td>
              <td style={{ border: "1px solid #ccc", padding: "2px 4px" }}>{label}</td>
              <td style={{ border: "1px solid #ccc", padding: "2px 4px", textAlign: "right" }}>{pm ? fmt(pm) : "–"}</td>
              <td style={{ border: "1px solid #ccc", padding: "2px 4px", textAlign: "right" }}>{pa ? fmt(pa) : "–"}</td>
            </tr>
          ))}

          {/* Gross Sub Total A */}
          <tr style={{ backgroundColor: "#f0f0f0" }}>
            <td style={{ border: "1px solid #000", padding: "2px 4px", fontWeight: "bold" }}>7</td>
            <td style={{ border: "1px solid #000", padding: "2px 4px", fontWeight: "bold" }}>Gross Salary (Sub Total A)</td>
            <td style={{ border: "1px solid #000", padding: "2px 4px", textAlign: "right", fontWeight: "bold" }}>{fmt(data.grossSalary / 12)}</td>
            <td style={{ border: "1px solid #000", padding: "2px 4px", textAlign: "right", fontWeight: "bold" }}>{fmt(data.grossSalary)}</td>
          </tr>

          {/* Statutory Benefits B */}
          <tr style={{ backgroundColor: "#FFD966" }}>
            <td style={{ border: "1px solid #000", padding: "2px 4px", fontWeight: "bold" }}>8</td>
            <td colSpan={3} style={{ border: "1px solid #000", padding: "2px 4px", fontWeight: "bold" }}>EMPLOYER'S CONTRIBUTION</td>
          </tr>
          <tr>
            <td style={{ border: "1px solid #ccc", padding: "2px 4px" }}>9</td>
            <td style={{ border: "1px solid #ccc", padding: "2px 4px" }}>PF</td>
            <td style={{ border: "1px solid #ccc", padding: "2px 4px", textAlign: "right" }}>{fmt(data.pfEmployer / 12)}</td>
            <td style={{ border: "1px solid #ccc", padding: "2px 4px", textAlign: "right" }}>{fmt(data.pfEmployer)}</td>
          </tr>
          <tr>
            <td style={{ border: "1px solid #ccc", padding: "2px 4px" }}>10</td>
            <td style={{ border: "1px solid #ccc", padding: "2px 4px" }}>ESI</td>
            <td style={{ border: "1px solid #ccc", padding: "2px 4px", textAlign: "right" }}>{fmt((data.esicEmployer ?? 0) / 12)}</td>
            <td style={{ border: "1px solid #ccc", padding: "2px 4px", textAlign: "right" }}>{fmt(data.esicEmployer ?? 0)}</td>
          </tr>
          <tr style={{ backgroundColor: "#FFD966" }}>
            <td style={{ border: "1px solid #000", padding: "2px 4px", fontWeight: "bold" }}>11</td>
            <td style={{ border: "1px solid #000", padding: "2px 4px", fontWeight: "bold" }}>TOTAL EMPLOYER'S CONTRIBUTION</td>
            <td style={{ border: "1px solid #000", padding: "2px 4px", textAlign: "right", fontWeight: "bold" }}>{fmt((data.totalEmployerContribution ?? 0) / 12)}</td>
            <td style={{ border: "1px solid #000", padding: "2px 4px", textAlign: "right", fontWeight: "bold" }}>{fmt(data.totalEmployerContribution ?? 0)}</td>
          </tr>
          <tr>
            <td style={{ border: "1px solid #ccc", padding: "2px 4px" }}>12</td>
            <td style={{ border: "1px solid #ccc", padding: "2px 4px" }}>Gratuity</td>
            <td style={{ border: "1px solid #ccc", padding: "2px 4px", textAlign: "right" }}>{fmt(data.gratuity / 12)}</td>
            <td style={{ border: "1px solid #ccc", padding: "2px 4px", textAlign: "right" }}>{fmt(data.gratuity)}</td>
          </tr>
          <tr>
            <td style={{ border: "1px solid #ccc", padding: "2px 4px" }}>13</td>
            <td style={{ border: "1px solid #ccc", padding: "2px 4px" }}>Reimbursement</td>
            <td style={{ border: "1px solid #ccc", padding: "2px 4px", textAlign: "right" }}>{fmt((data.reimbursement ?? 0) / 12)}</td>
            <td style={{ border: "1px solid #ccc", padding: "2px 4px", textAlign: "right" }}>{fmt(data.reimbursement ?? 0)}</td>
          </tr>
          <tr>
            <td style={{ border: "1px solid #ccc", padding: "2px 4px" }}>14</td>
            <td style={{ border: "1px solid #ccc", padding: "2px 4px" }}>Variable</td>
            <td style={{ border: "1px solid #ccc", padding: "2px 4px", textAlign: "right" }}>{fmt((data.variable ?? 0) / 12)}</td>
            <td style={{ border: "1px solid #ccc", padding: "2px 4px", textAlign: "right" }}>{fmt(data.variable ?? 0)}</td>
          </tr>

          {/* Statutory Sub Total B */}
          <tr>
            <td style={{ border: "1px solid #000", padding: "2px 4px", fontWeight: "bold" }}>15</td>
            <td style={{ border: "1px solid #000", padding: "2px 4px", fontWeight: "bold" }}>Total (Gratuity + Reimb + Variable)</td>
            <td style={{ border: "1px solid #000", padding: "2px 4px", textAlign: "right", fontWeight: "bold" }}>{fmt((data.totalBenefits ?? 0) / 12)}</td>
            <td style={{ border: "1px solid #000", padding: "2px 4px", textAlign: "right", fontWeight: "bold" }}>{fmt(data.totalBenefits ?? 0)}</td>
          </tr>

          {/* Total CTC */}
          <tr>
            <td style={{ border: "1px solid #000", padding: "2px 4px", fontWeight: "bold" }}>19</td>
            <td style={{ border: "1px solid #000", padding: "2px 4px", fontWeight: "bold" }}>Total CTC = Sub Total (A+B+C+D)</td>
            <td style={{ border: "1px solid #000", padding: "2px 4px", textAlign: "right", fontWeight: "bold" }}>{fmt((data.totalCTC ?? data.ctc) / 12)}</td>
            <td style={{ border: "1px solid #000", padding: "2px 4px", textAlign: "right", fontWeight: "bold" }}>{fmt(data.totalCTC ?? data.ctc)}</td>
          </tr>

          {/* Deductions */}
          <tr style={{ backgroundColor: "#D9D9D9" }}>
            <td colSpan={4} style={{ border: "1px solid #000", padding: "2px 4px", fontWeight: "bold" }}>Deductions</td>
          </tr>
          {[
            { sno: "1", label: "PT", pm: data.pt / 12, pa: data.pt },
            { sno: "2", label: "PF", pm: data.pfEmployee / 12, pa: data.pfEmployee },
            { sno: "3", label: "ESI", pm: (data.esicEmployee ?? 0) / 12, pa: data.esicEmployee ?? 0 },
            { sno: "4", label: "TDS", pm: (data.tds ?? 0) / 12, pa: data.tds ?? 0 },
          ].map(({ sno, label, pm, pa }) => (
            <tr key={label}>
              <td style={{ border: "1px solid #ccc", padding: "2px 4px" }}>{sno}</td>
              <td style={{ border: "1px solid #ccc", padding: "2px 4px" }}>{label}</td>
              <td style={{ border: "1px solid #ccc", padding: "2px 4px", textAlign: "right" }}>{fmt(pm)}</td>
              <td style={{ border: "1px solid #ccc", padding: "2px 4px", textAlign: "right" }}>{fmt(pa)}</td>
            </tr>
          ))}

          {/* Net Take Home */}
          <tr>
            <td colSpan={2} style={{ border: "1px solid #000", padding: "3px 4px", fontWeight: "bold", backgroundColor: "#f0f0f0" }}>Net Take Home Salary</td>
            <td style={{ border: "1px solid #000", padding: "3px 4px", textAlign: "right", fontWeight: "bold", backgroundColor: "#f0f0f0" }}>{fmt(data.netHomeSalary / 12)}</td>
            <td style={{ border: "1px solid #000", padding: "3px 4px", textAlign: "right", fontWeight: "bold", backgroundColor: "#f0f0f0" }}>{fmt(data.netHomeSalary)}</td>
          </tr>
        </tbody>
      </table>
      <Notes />
      <div style={{ flex: 1, minHeight: "20px" }} />
      <PageFooter />
    </div>
  );

  // ══════════════════════════════════════════════════════════════════════════
  //  PAGE 3B — ANNEXURE 1 (CONSULTANT / MONTHLY)
  // ══════════════════════════════════════════════════════════════════════════
  const AnnexureConsultant = () => (
    <div style={{ ...pageStyle, background: "#fff", display: "flex", flexDirection: "column", height: "297mm", minHeight: "unset" }}>
      <PageHeader />

      <table style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed" }}>
        <tbody>
          <tr>
            <td colSpan={3} style={{ border: "1px solid #000", padding: "6px 10px", textAlign: "center", fontWeight: "bold", fontSize: "12px" }}>
              Annexure 1
            </td>
          </tr>
          <tr>
            <td colSpan={3} style={{ border: "1px solid #000", padding: "6px 10px", textAlign: "center", fontWeight: "bold" }}>
              Monthly Fees
            </td>
          </tr>

          {/* Employee info rows — 4 columns to match image */}
          {[
            { label: "Employee Name", value: data.name },
            { label: "Designation", value: data.designation },
            { label: "Department", value: data.department },
            { label: "City", value: "METRO" },
          ].map(({ label, value }) => (
            <tr key={label}>
              <td style={{ border: "1px solid #000", padding: "5px 8px", fontWeight: "bold", width: "35%" }}>{label}</td>
              <td colSpan={2} style={{ border: "1px solid #000", padding: "5px 8px" }}>{value}</td>
            </tr>
          ))}

          {/* Monthly gross fee row */}
          <tr>
            <td style={{ border: "1px solid #000", padding: "5px 8px", fontWeight: "bold" }}>Monthly gross fees (Cost to Company)</td>
            <td style={{ border: "1px solid #000", padding: "5px 8px", width: "15%" }}>Rs.</td>
            <td style={{ border: "1px solid #000", padding: "5px 8px", width: "25%", textAlign: "right", fontWeight: "bold" }}>
              {fmt(data.monthlyGrossFee)} /-
            </td>
          </tr>

          {/* Column headers */}
          <tr style={{ backgroundColor: "#D9D9D9" }}>
            <td style={{ border: "1px solid #000", padding: "5px 8px", fontWeight: "bold", width: "8%" }}>S. No</td>
            <td style={{ border: "1px solid #000", padding: "5px 8px", fontWeight: "bold" }}>Components</td>
            <td style={{ border: "1px solid #000", padding: "5px 8px", fontWeight: "bold", textAlign: "center", width: "25%" }}>PM</td>
          </tr>

          {/* Monthly Gross Fees row */}
          <tr>
            <td style={{ border: "1px solid #ccc", padding: "6px 8px" }}>1</td>
            <td style={{ border: "1px solid #ccc", padding: "6px 8px" }}>Monthly Gross Fees</td>
            <td style={{ border: "1px solid #ccc", padding: "6px 8px", textAlign: "right" }}>{fmt(data.monthlyGrossFee)}</td>
          </tr>

          {/* Less separator */}
          <tr style={{ backgroundColor: "#f5f5f5" }}>
            <td style={{ border: "1px solid #000", padding: "5px 8px", fontWeight: "bold" }}>Less</td>
            <td colSpan={2} style={{ border: "1px solid #000", padding: "5px 8px" }}></td>
          </tr>

          {/* TDS row */}
          <tr>
            <td style={{ border: "1px solid #ccc", padding: "6px 8px", fontWeight: "bold" }}>2</td>
            <td style={{ border: "1px solid #ccc", padding: "6px 8px" }}>TDS as applicable (10% TDS)</td>
            <td style={{ border: "1px solid #ccc", padding: "6px 8px", textAlign: "right" }}>{fmt(data.tds)}</td>
          </tr>

          {/* Net Monthly Fees */}
          <tr>
            <td style={{ border: "1px solid #000", padding: "6px 8px", fontWeight: "bold", backgroundColor: "#f0f0f0" }}>3</td>
            <td style={{ border: "1px solid #000", padding: "6px 8px", fontWeight: "bold", backgroundColor: "#f0f0f0" }}>Net Monthly Fees</td>
            <td style={{ border: "1px solid #000", padding: "6px 8px", textAlign: "right", fontWeight: "bold", backgroundColor: "#f0f0f0" }}>
              {fmt(data.netMonthlyFee)}
            </td>
          </tr>
        </tbody>
      </table>

      <Notes />
      <div style={{ flex: 1, minHeight: "20px" }} />
      <PageFooter />
    </div>
  );

  // ── Shared notes ───────────────────────────────────────────────────────────
  const Notes = () => (
    <div style={{ marginTop: "16px", fontSize: "10.5px", pageBreakInside: "avoid" }}>
      <p style={{ fontWeight: "bold", marginBottom: "4px" }}>Note:</p>
      <ol style={{ paddingLeft: "20px", margin: "0", lineHeight: "1.4" }}>
        <li style={{ marginBottom: "2px" }}>1.<strong>Compensation &amp; Benefits:</strong> Revision of compensation &amp; benefits is based on performance only.</li>
        <li style={{ marginBottom: "2px" }}>2.<strong>Annual Targets:</strong> The cumulative target of your location will be your annual team target.</li>
        <li style={{ marginBottom: "2px" }}>3.<strong>Fuel Reimbursement:</strong> Original bills to be submitted every month by 25th. Any short fall in bills, such an amount is paid with tax in the payroll.</li>
        <li style={{ marginBottom: "2px" }}>4.<strong>Notice Period:</strong> As per company policy for your grade and based on your designation at the time of resignation.</li>
        <li style={{ marginBottom: "2px" }}>5.<strong>Statutory benefits:</strong> are applicable as per prevailing laws.</li>
        <li style={{ marginBottom: "2px" }}>6.<strong>TDS:</strong> is applicable as per the Income tax rules.</li>
        <li style={{ marginBottom: "2px" }}>7.Gratuity shall be applicable as per the prevailing act.</li>
        <li>8.The above offer is subject to receiving positive reference check.</li>
      </ol>
    </div>
  );



  // ══════════════════════════════════════════════════════════════════════════
  //  RENDER
  // ══════════════════════════════════════════════════════════════════════════
  return (
    <div
      className="fixed inset-0 bg-black/40 z-[100] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-xl w-full max-w-4xl flex flex-col"
        style={{ maxHeight: "92vh" }}
        onClick={e => e.stopPropagation()}
      >
        {/* Toolbar */}
        <div className="flex items-center justify-between px-6 py-3 border-b border-gray-100 flex-shrink-0">
          <div className="flex items-center gap-3">
            <h2 className="text-sm font-semibold text-[#010073]">
              Offer Letter — {data.name}
            </h2>
            <span
              className="text-xs px-2.5 py-1 rounded-full font-medium text-white"
              style={{ backgroundColor: isConsultant ? "#0dc74b" : "#010073" }}
            >
              {isConsultant ? "Consultant" : "Full Time"}
            </span>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => window.print()}
              className="px-4 py-1.5 rounded-lg text-xs font-medium text-white hover:opacity-90"
              style={{ backgroundColor: "#010073" }}
            >
              Print / Download
            </button>
            <button
              onClick={onClose}
              className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-gray-100 text-gray-500"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable document */}
        <div id="printable-area" className="overflow-y-auto flex-1 bg-gray-100 p-4 print:p-0 print:overflow-visible print:bg-white print:absolute print:inset-0">
          <style>{`
            @media print {
              body * { visibility: hidden; }
              #printable-area, #printable-area * { visibility: visible; }
              #printable-area { position: absolute; left: 0; top: 0; width: 100%; margin: 0; padding: 0; }
              .fixed { position: absolute !important; }
              table { page-break-inside: avoid; }
              tr { page-break-inside: avoid; page-break-after: auto; }
              thead { display: table-header-group; }
              tfoot { display: table-footer-group; }
            }
          `}</style>
          {/* Page 1: Offer Letter */}
          <Page1 />

          {/* Page 2: Joining Documents + Sign-off */}
          <Page2 />

          {/* Page 3: Annexure 1 */}
          {isConsultant ? <AnnexureConsultant /> : <AnnexureFullTime />}
        </div>
      </div>
    </div>
  );
}
