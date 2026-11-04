import jsPDF from "jspdf";
import html2canvas from "html2canvas";

/** Clear margin on every side of an A4 payslip, in millimetres. */
const PAYSLIP_MARGIN_MM = 12;

/**
 * Place a rendered payslip on one A4 page with a margin on every side. The
 * payslip is scaled down only if it would run past the bottom margin.
 */
const addPayslipPage = (pdf: jsPDF, canvas: HTMLCanvasElement) => {
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const areaWidth = pageWidth - 2 * PAYSLIP_MARGIN_MM;
  const areaHeight = pageHeight - 2 * PAYSLIP_MARGIN_MM;

  const fullHeight = canvas.height * (areaWidth / canvas.width);
  const scale = Math.min(1, areaHeight / fullHeight);
  const width = areaWidth * scale;
  const height = fullHeight * scale;
  const x = PAYSLIP_MARGIN_MM + (areaWidth - width) / 2;

  pdf.addImage(canvas.toDataURL("image/png"), "PNG", x, PAYSLIP_MARGIN_MM, width, height, "", "FAST");
};

const renderOffscreen = async (html: string) => {
  // Off-screen container sized to A4 width at 96 DPI (approx 794px).
  const container = document.createElement("div");
  container.style.width = "794px";
  container.style.position = "absolute";
  container.style.left = "-9999px";
  container.style.top = "0";
  container.style.backgroundColor = "white";
  container.style.color = "black";

  // Avoid page breaks inside rows; html2canvas takes a single snapshot anyway.
  container.innerHTML = `
    <style>
      body { margin: 0; padding: 20px; font-family: sans-serif; }
      table { page-break-inside: avoid; }
      tr { page-break-inside: avoid; page-break-after: auto; }
      .no-break { page-break-inside: avoid; }
    </style>
    ${html}
  `;
  document.body.appendChild(container);
  try {
    return await html2canvas(container, {
      scale: 2, // High resolution
      useCORS: true,
      logging: false,
      windowWidth: 794,
    });
  } finally {
    document.body.removeChild(container);
  }
};

export const downloadHtmlAsPdf = async (html: string, filename: string) => {
  try {
    const canvas = await renderOffscreen(html);
    const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });

    const isSinglePage = html.includes("payslip") || filename.toLowerCase().includes("payslip");
    if (isSinglePage) {
      addPayslipPage(pdf, canvas);
    } else {
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = pdf.internal.pageSize.getHeight();
      const imgHeightInMm = canvas.height * (pdfWidth / canvas.width);
      const imgData = canvas.toDataURL("image/png");

      // Add first page
      let heightLeft = imgHeightInMm - pdfHeight;
      pdf.addImage(imgData, "PNG", 0, 0, pdfWidth, imgHeightInMm, "", "FAST");

      // Subsequent pages (5mm tolerance avoids accidental blank pages)
      let position = 0;
      while (heightLeft > 5) {
        position = heightLeft - imgHeightInMm;
        pdf.addPage();
        pdf.addImage(imgData, "PNG", 0, position, pdfWidth, imgHeightInMm, "", "FAST");
        heightLeft -= pdfHeight;
      }
    }

    pdf.save(filename);
  } catch (error) {
    console.error("PDF generation failed:", error);
    throw error;
  }
};

export const renderHtmlToPdfBlob = async (html: string): Promise<Blob> => {
  try {
    const canvas = await renderOffscreen(html);
    const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    addPayslipPage(pdf, canvas);
    return pdf.output("blob");
  } catch (error) {
    console.error("PDF blob generation failed:", error);
    throw error;
  }
};
