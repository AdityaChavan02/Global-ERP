import { useState } from "react";
import { X, Mail, Loader2 } from "lucide-react";
import logo from "../../imports/image-1.png";
import signatureImage from "../../imports/image-18.png";
import jsPDF from "jspdf";
import html2canvas from "html2canvas";
import { sendOfferLetterEmail, updateOfferLetterStatus } from "../services/adminApi";

interface OfferLetterOutputProps {
  data: any;
  onClose: () => void;
}

export default function OfferLetterOutput({ data, onClose }: OfferLetterOutputProps) {
  const isConsultant = data.employmentType === "consultant";
  const [sendingEmail, setSendingEmail] = useState(false);

  const buildPdfBase64 = (): string => {
    const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const W = 210;
    const margin = 15;
    const contentW = W - margin * 2;
    const isConsultantMode = data.employmentType === "consultant";

    const fmt = (n: number) =>
      (n ?? 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

    const formatDate = (ds: string) => {
      if (!ds) return "";
      const d = new Date(ds);
      const day = d.getDate();
      const suffix =
        day === 1 || day === 21 || day === 31 ? "st" :
        day === 2 || day === 22 ? "nd" :
        day === 3 || day === 23 ? "rd" : "th";
      return `${day}${suffix} ${d.toLocaleDateString("en-US", { month: "short" })} ${d.getFullYear()}`;
    };

    const drawHeader = (y: number) => {
      // Company name as text (no image to avoid PDF corruption in email)
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(18);
      pdf.setTextColor(1, 0, 115);
      pdf.text("COMPANY", W - margin, y + 10, { align: "right" });
      pdf.setFontSize(8);
      pdf.setFont("helvetica", "normal");
      pdf.setTextColor(100, 100, 100);
      pdf.text("Trusted Partner", W - margin, y + 15, { align: "right" });
      y += 22;
      // Double line
      pdf.setDrawColor(1, 0, 115);
      pdf.setLineWidth(0.8);
      pdf.line(margin, y, W - margin, y);
      y += 1.5;
      pdf.setDrawColor(170, 170, 170);
      pdf.setLineWidth(0.3);
      pdf.line(margin, y, W - margin, y);
      pdf.setTextColor(0, 0, 0);
      return y + 6;
    };

    const drawFooter = (y: number) => {
      pdf.setFontSize(7.5);
      pdf.setFont("helvetica", "bold");
      pdf.setTextColor(0, 0, 0);
      pdf.text("[Company Name] (GST: [GSTIN])", margin, y);
      y += 4;
      pdf.setDrawColor(1, 0, 115);
      pdf.setLineWidth(0.6);
      pdf.line(margin, y, W - margin, y);
      y += 3;
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(7);
      pdf.text("Office: [registered office address]", margin, y);
      y += 3;
      pdf.text("Phone: +91-9019265551  |  Email: company@company.in  |  Website: www.company.in", margin, y);
    };

    // ── PAGE 1: OFFER LETTER ────────────────────────────────────────────────
    let y = drawHeader(8);

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(11);
    pdf.setTextColor(0, 0, 0);
    pdf.text(formatDate(data.currentDate), margin, y); y += 8;
    pdf.text(data.name, margin, y); y += 6;
    pdf.setFont("helvetica", "normal");
    pdf.text("Mumbai", margin, y); y += 5;
    pdf.text("Ref: COMPANY/HRD/Offer/2026-27", margin, y); y += 5;
    pdf.text("Sub: Letter of Offer", margin, y); y += 5;
    pdf.setFont("helvetica", "bold");
    pdf.text(`Dear ${data.name},`, margin, y); y += 8;

    pdf.setFont("helvetica", "bold");
    pdf.text("Congratulations!", margin, y); y += 6;
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(10);

    const body1 = [
      `We are pleased to offer you the position of "${data.designation}" with our organization. You will be based at the ${data.location}. As discussed during your interviews, you will be functionally reporting to ${data.reportingPerson}.`,
      isConsultantMode
        ? `Your monthly gross fees (Cost to company) will be of Rs. ${fmt(data.monthlyGrossFee)} /- (a breakup of which is enclosed in Annexure A).`
        : `Your initial compensation package includes an Annual CTC of Rs. ${fmt(data.ctc)} /- (a breakup of which is enclosed in Annexure A).`,
      `You will be joining on or before ${formatDate(data.doj)}, only beyond which it stands cancelled, unless either party communicates or mutually agrees to the said delay beforehand, in writing.`,
      "[Company Name] Private Limited, is a global EPC firm in India, renowned for delivering innovative, integrated, and reliable engineering & construction solutions.",
      "This journey at COMPANY is going to be challenging, rewarding, and exciting. It is our pleasure to have a talent like you come on board.",
      "We look forward to your joining our organization. Your detailed appointment letter will be issued to you at the time of your joining.",
      `Please sign a copy of this letter (in duplicate) and return it to us by ${formatDate(data.signByDate)}, as a sign of acceptance.`,
      "1. On acceptance of this letter, your appointment at our organization will be subject to clearance of Background Verification else the letter stands null and void.",
    ];

    body1.forEach((para) => {
      const lines = pdf.splitTextToSize(para, contentW);
      pdf.text(lines, margin, y);
      y += lines.length * 5 + 3;
    });

    drawFooter(265);

    // ── PAGE 2: JOINING DOCUMENTS ───────────────────────────────────────────
    pdf.addPage();
    y = drawHeader(8);

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(10);
    const joiningText = [
      "2. On the day of your joining, you are required to submit the following:",
      "   a. Passport Size Photos (2) & Stamp Size Photos (2) Recent.",
      "   b. All relevant copies of Academic / Professional attainments and work experience / Reliving Letter.",
      "   c. Address Proof – Aadhaar Card, Pan Card, Voter ID, Driving License, Electricity Bill, Rental Agreement.",
      "",
      "On behalf of the entire team and the management, we would like to extend our warm welcome and good wishes. Welcome on board!",
    ];
    joiningText.forEach((line) => {
      const lines = pdf.splitTextToSize(line, contentW);
      pdf.text(lines, margin, y);
      y += lines.length * 5.5 + 1;
    });

    y += 6;
    pdf.text("Yours truly,", margin, y); y += 5;
    pdf.setFont("helvetica", "bold");
    pdf.text("For [Company Name] Private Limited,", margin, y); y += 5;
    // Signature as underline text (no image to avoid PDF corruption)
    pdf.setFont("helvetica", "italic");
    pdf.setFontSize(10);
    pdf.text("[Authorized Signatory]", margin, y + 15); y += 20;
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(10);
    pdf.text("[authorised representative]", margin, y); y += 5;
    pdf.setFont("helvetica", "normal");
    pdf.text("CEO", margin, y);

    drawFooter(265);

    // ── PAGE 3: ANNEXURE ────────────────────────────────────────────────────
    pdf.addPage();
    y = drawHeader(8);

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(11);
    pdf.text("Annexure 1", W / 2, y, { align: "center" }); y += 6;
    pdf.setFontSize(10);
    pdf.text(isConsultantMode ? "Monthly Fees" : "Compensation Break-down Actual", W / 2, y, { align: "center" }); y += 7;

    // Info table
    pdf.setFontSize(9);
    const infoRows = [
      ["Employee Name", data.name],
      ["Designation", data.designation],
      ["Department", data.department],
      ["City", "METRO"],
    ];

    infoRows.forEach(([label, value]) => {
      pdf.setFont("helvetica", "bold");
      pdf.text(label, margin, y);
      pdf.setFont("helvetica", "normal");
      pdf.text(String(value ?? ""), margin + 50, y);
      y += 5;
    });

    y += 2;

    if (isConsultantMode) {
      const cRows = [
        ["Monthly Gross Fees", fmt(data.monthlyGrossFee)],
        ["Less TDS (10%)", fmt(data.tds)],
        ["Net Monthly Fees", fmt(data.netMonthlyFee)],
      ];
      cRows.forEach(([label, value], i) => {
        pdf.setFont(i === 2 ? "helvetica" : "helvetica", i === 2 ? "bold" : "normal");
        pdf.text(`${i + 1}. ${label}`, margin, y);
        pdf.text(value, W - margin, y, { align: "right" });
        y += 5.5;
      });
    } else {
      const earningRows: [string, number][] = [
        ["1. BASIC + DA", (data.basicPlusDa ?? data.basicSalary) / 12],
        ["2. HRA", data.hra / 12],
        ["3. CONVEYANCE", data.conveyance / 12],
        ["4. MEDICAL ALLOWANCE", data.medicalAllowance / 12],
        ["5. FLEXI ALLOWANCE", data.flexiAllowance / 12],
      ];

      pdf.setFont("helvetica", "bold");
      pdf.text("S.No  Component", margin, y);
      pdf.text("PM", W / 2, y, { align: "center" });
      pdf.text("PA", W - margin, y, { align: "right" });
      y += 5;

      earningRows.forEach(([label, pm]) => {
        pdf.setFont("helvetica", "normal");
        pdf.text(label, margin, y);
        pdf.text(fmt(pm), W / 2, y, { align: "center" });
        pdf.text(fmt(pm * 12), W - margin, y, { align: "right" });
        y += 5;
      });

      pdf.setFont("helvetica", "bold");
      pdf.text("7. Gross Salary", margin, y);
      pdf.text(fmt(data.grossSalary / 12), W / 2, y, { align: "center" });
      pdf.text(fmt(data.grossSalary), W - margin, y, { align: "right" });
      y += 6;

      const empRows: [string, number][] = [
        ["9. PF (Employer)", data.pfEmployer / 12],
        ["10. ESI (Employer)", (data.esicEmployer ?? 0) / 12],
        ["12. Gratuity", data.gratuity / 12],
        ["13. Reimbursement", (data.reimbursement ?? 0) / 12],
        ["14. Variable", (data.variable ?? 0) / 12],
      ];

      pdf.setFont("helvetica", "bold");
      pdf.text("8. EMPLOYER'S CONTRIBUTION", margin, y); y += 5;
      empRows.forEach(([label, pm]) => {
        pdf.setFont("helvetica", "normal");
        pdf.text(label, margin, y);
        pdf.text(fmt(pm), W / 2, y, { align: "center" });
        pdf.text(fmt(pm * 12), W - margin, y, { align: "right" });
        y += 5;
      });

      y += 2;
      pdf.setFont("helvetica", "bold");
      pdf.text("19. Total CTC", margin, y);
      pdf.text(fmt((data.totalCTC ?? data.ctc) / 12), W / 2, y, { align: "center" });
      pdf.text(fmt(data.totalCTC ?? data.ctc), W - margin, y, { align: "right" });
      y += 6;

      pdf.text("Deductions", margin, y); y += 5;
      const dedRows: [string, number][] = [
        ["1. PT", data.pt / 12],
        ["2. PF", data.pfEmployee / 12],
        ["3. ESI", (data.esicEmployee ?? 0) / 12],
        ["4. TDS", (data.tds ?? 0) / 12],
      ];
      dedRows.forEach(([label, pm]) => {
        pdf.setFont("helvetica", "normal");
        pdf.text(label, margin, y);
        pdf.text(fmt(pm), W / 2, y, { align: "center" });
        pdf.text(fmt(pm * 12), W - margin, y, { align: "right" });
        y += 5;
      });

      y += 2;
      pdf.setFont("helvetica", "bold");
      pdf.text("Net Take Home", margin, y);
      pdf.text(fmt(data.netHomeSalary / 12), W / 2, y, { align: "center" });
      pdf.text(fmt(data.netHomeSalary), W - margin, y, { align: "right" });
    }

    drawFooter(265);

    // Output as arraybuffer and convert to clean base64 (avoids data-URI corruption)
    const arrayBuffer = pdf.output("arraybuffer");
    const uint8 = new Uint8Array(arrayBuffer);
    let binary = "";
    for (let i = 0; i < uint8.length; i++) binary += String.fromCharCode(uint8[i]);
    return "data:application/pdf;base64," + btoa(binary);
  };

  const handleSendEmail = async () => {
    try {
      setSendingEmail(true);

      const printArea = document.getElementById("printable-area");
      if (!printArea) throw new Error("Could not find offer letter content");

      // Wait for all images to finish loading
      await Promise.all(
        Array.from(printArea.querySelectorAll("img")).map(
          (img) =>
            img.complete
              ? Promise.resolve()
              : new Promise<void>((res) => {
                  img.onload = () => res();
                  img.onerror = () => res();
                })
        )
      );

      // Capture every direct child <div> page individually so we never
      // fight the scroll container's overflow clipping
      const pageDivs = Array.from(printArea.querySelectorAll<HTMLElement>(":scope > div"));

      const a4Mm = { w: 210, h: 297 };
      const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
      let firstPage = true;

      for (const pageDiv of pageDivs) {
        // Temporarily make page visible/unstyled for capture
        const originalPosition = pageDiv.style.position;
        const originalPageBreak = pageDiv.style.pageBreakAfter;

        const canvas = await html2canvas(pageDiv, {
          scale: 2,
          useCORS: false,       // images are same-origin (Vite local server)
          allowTaint: true,     // same-origin images don't taint canvas
          logging: false,
          backgroundColor: "#ffffff",
          imageTimeout: 0,      // no timeout — wait as long as needed
          removeContainer: true,
          width: pageDiv.scrollWidth,
          height: pageDiv.scrollHeight,
          windowWidth: pageDiv.scrollWidth,
        });

        // Restore
        pageDiv.style.position = originalPosition;
        pageDiv.style.pageBreakAfter = originalPageBreak;

        if (!firstPage) pdf.addPage();
        firstPage = false;

        const canvasW = canvas.width;
        const canvasH = canvas.height;

        // Fit image to A4 width; if taller than A4 split into rows
        const pxPerMm = canvasW / a4Mm.w;
        const pageHeightPx = a4Mm.h * pxPerMm;
        const totalSlices = Math.ceil(canvasH / pageHeightPx);

        for (let slice = 0; slice < totalSlices; slice++) {
          if (slice > 0) pdf.addPage();

          const srcY = slice * pageHeightPx;
          const sliceH = Math.min(pageHeightPx, canvasH - srcY);

          const sliceCanvas = document.createElement("canvas");
          sliceCanvas.width = canvasW;
          sliceCanvas.height = sliceH;
          const ctx = sliceCanvas.getContext("2d")!;
          ctx.drawImage(canvas, 0, srcY, canvasW, sliceH, 0, 0, canvasW, sliceH);

          const imgData = sliceCanvas.toDataURL("image/jpeg", 0.92);
          const imgHeightMm = sliceH / pxPerMm;
          pdf.addImage(imgData, "JPEG", 0, 0, a4Mm.w, imgHeightMm);
        }
      }

      // Convert to clean base64 via arraybuffer (avoids btoa corruption with datauristring)
      const arrayBuffer = pdf.output("arraybuffer");
      const bytes = new Uint8Array(arrayBuffer);
      let binary = "";
      // Process in chunks to avoid call-stack overflow on large PDFs
      const CHUNK = 8192;
      for (let i = 0; i < bytes.length; i += CHUNK) {
        binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
      }
      const pdfBase64 = "data:application/pdf;base64," + btoa(binary);

      const res = await sendOfferLetterEmail({
        email: data.email,
        candidateName: data.name,
        positionTitle: data.designation,
        pdfBase64,
      });

      if (res.success) {
        if (data.id) {
          await updateOfferLetterStatus(data.id, true, new Date().toISOString());
        }
        alert("✅ Email sent successfully to " + data.email + "!");
        onClose();
      } else {
        alert("❌ Failed to send email. Please try again.");
      }
    } catch (error: any) {
      console.error("Error sending offer letter email:", error);
      alert("❌ Error: " + (error?.message ?? String(error)));
    } finally {
      setSendingEmail(false);
    }
  };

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
        className="bg-card rounded-2xl shadow-xl w-full max-w-4xl flex flex-col"
        style={{ maxHeight: "92vh" }}
        onClick={e => e.stopPropagation()}
      >
        {/* Toolbar */}
        <div className="flex items-center justify-between px-6 py-3 border-b border-border flex-shrink-0">
          <div className="flex items-center gap-3">
            <h2 className="text-sm font-semibold text-primary">
              Offer Letter — {data.name}
            </h2>
            <span
              className="text-xs px-2.5 py-1 rounded-full font-medium text-primary-foreground"
              style={{ backgroundColor: isConsultant ? "#0dc74b" : "#010073" }}
            >
              {isConsultant ? "Consultant" : "Full Time"}
            </span>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => window.print()}
              className="px-4 py-1.5 rounded-lg text-xs font-medium text-primary-foreground hover:opacity-90"
              style={{ backgroundColor: "#010073" }}
            >
              Print / Download
            </button>
            <button
              onClick={handleSendEmail}
              disabled={sendingEmail}
              className="px-4 py-1.5 rounded-lg text-xs font-medium text-primary border border-primary hover:bg-blue-50 flex items-center gap-2 disabled:opacity-50"
            >
              {sendingEmail ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mail className="w-3.5 h-3.5" />}
              {sendingEmail ? "Sending..." : "Send Email"}
            </button>
            <button
              onClick={onClose}
              className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-muted text-muted-foreground"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable document */}
        <div id="printable-area" className="overflow-y-auto flex-1 bg-muted p-4 print:p-0 print:overflow-visible print:bg-card print:absolute print:inset-0">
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
