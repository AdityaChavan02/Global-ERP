import jsPDF from "jspdf";
import html2canvas from "html2canvas";

export const downloadHtmlAsPdf = async (html: string, filename: string) => {
  // 1. Create an off-screen container
  const container = document.createElement("div");
  // Set width to simulate A4 width at 96 DPI (approx 794px)
  container.style.width = "794px";
  container.style.position = "absolute";
  container.style.left = "-9999px";
  container.style.top = "0";
  container.style.backgroundColor = "white";
  container.style.color = "black";
  
  // Inject some CSS to avoid page breaks inside elements if possible, though html2canvas takes a single snapshot.
  const styledHtml = `
    <style>
      body { margin: 0; padding: 20px; font-family: sans-serif; }
      table { page-break-inside: avoid; }
      tr { page-break-inside: avoid; page-break-after: auto; }
      .no-break { page-break-inside: avoid; }
    </style>
    ${html}
  `;
  container.innerHTML = styledHtml;
  document.body.appendChild(container);

  try {
    // 2. Render to canvas
    const canvas = await html2canvas(container, {
      scale: 2, // High resolution
      useCORS: true,
      logging: false,
      windowWidth: 794
    });

    // 3. Initialize jsPDF
    const pdf = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a4"
    });

    const pdfWidth = pdf.internal.pageSize.getWidth();
    const pdfHeight = pdf.internal.pageSize.getHeight();

    // 4. Calculate dimensions
    const canvasWidth = canvas.width;
    const canvasHeight = canvas.height;
    
    // Scale canvas width to fit A4 width
    const ratio = pdfWidth / canvasWidth;
    const imgHeightInMm = canvasHeight * ratio;

    let heightLeft = imgHeightInMm;
    let position = 0;

    const imgData = canvas.toDataURL("image/png");
    const isSinglePage = html.includes("payslip") || filename.toLowerCase().includes("payslip");

    if (isSinglePage) {
      // Force strictly one page: scale proportionally if needed so it never exceeds A4
      const scaleDown = imgHeightInMm > pdfHeight ? (pdfHeight / imgHeightInMm) : 1;
      const finalWidth = pdfWidth * scaleDown;
      const xOffset = (pdfWidth - finalWidth) / 2;
      const finalHeight = imgHeightInMm * scaleDown;
      pdf.addImage(imgData, "PNG", xOffset, 0, finalWidth, finalHeight, "", "FAST");
    } else {
      // Add first page
      pdf.addImage(imgData, "PNG", 0, position, pdfWidth, imgHeightInMm, "", "FAST");
      heightLeft -= pdfHeight;

      // Add subsequent pages if content overflows one page (with 5mm tolerance to avoid accidental blank pages)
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
  } finally {
    document.body.removeChild(container);
  }
};

export const renderHtmlToPdfBlob = async (html: string): Promise<Blob> => {
  const container = document.createElement("div");
  container.style.width = "794px";
  container.style.position = "absolute";
  container.style.left = "-9999px";
  container.style.top = "0";
  container.style.backgroundColor = "white";
  container.style.color = "black";

  const styledHtml = `
    <style>
      body { margin: 0; padding: 20px; font-family: sans-serif; }
      table { page-break-inside: avoid; }
      tr { page-break-inside: avoid; page-break-after: auto; }
      .no-break { page-break-inside: avoid; }
    </style>
    ${html}
  `;
  container.innerHTML = styledHtml;
  document.body.appendChild(container);

  try {
    const canvas = await html2canvas(container, {
      scale: 2,
      useCORS: true,
      logging: false,
      windowWidth: 794,
    });

    const pdf = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a4",
    });

    const pdfWidth = pdf.internal.pageSize.getWidth();
    const pdfHeight = pdf.internal.pageSize.getHeight();
    const canvasWidth = canvas.width;
    const canvasHeight = canvas.height;

    const ratio = pdfWidth / canvasWidth;
    const imgHeightInMm = canvasHeight * ratio;

    const imgData = canvas.toDataURL("image/png");
    const scaleDown = imgHeightInMm > pdfHeight ? pdfHeight / imgHeightInMm : 1;
    const finalWidth = pdfWidth * scaleDown;
    const xOffset = (pdfWidth - finalWidth) / 2;
    const finalHeight = imgHeightInMm * scaleDown;
    pdf.addImage(imgData, "PNG", xOffset, 0, finalWidth, finalHeight, "", "FAST");

    return pdf.output("blob");
  } catch (error) {
    console.error("PDF blob generation failed:", error);
    throw error;
  } finally {
    document.body.removeChild(container);
  }
};

