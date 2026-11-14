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
  // Render in an isolated iframe: html2canvas cannot read the app's oklch() theme colours,
  // and the payslip carries its own plain-colour styles.
  const frame = document.createElement("iframe");
  frame.style.cssText = "position:absolute;left:-9999px;top:0;width:794px;height:1123px;border:0;background:#fff";
  document.body.appendChild(frame);
  try {
    const doc = frame.contentDocument!;
    doc.open();
    doc.write(
      `<!doctype html><html><head><meta charset="utf-8"><style>
        body { margin: 0; padding: 20px; font-family: sans-serif; background: #fff; color: #000; }
        table { page-break-inside: avoid; }
        tr { page-break-inside: avoid; page-break-after: auto; }
        .no-break { page-break-inside: avoid; }
      </style></head><body>${html}</body></html>`,
    );
    doc.close();
    // Let images (logos) and layout settle.
    await new Promise((r) => setTimeout(r, 300));
    await Promise.all(
      Array.from(doc.images).map((img) => (img.complete ? Promise.resolve() : new Promise((r) => { img.onload = img.onerror = () => r(null); }))),
    );
    const target = doc.body;
    frame.style.height = `${target.scrollHeight}px`;
    return await html2canvas(target, {
      scale: 2, // High resolution
      useCORS: true,
      logging: false,
      windowWidth: 794,
      backgroundColor: "#ffffff",
    });
  } finally {
    document.body.removeChild(frame);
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
