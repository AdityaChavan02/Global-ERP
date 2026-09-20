import jsPDF from "jspdf";
import html2canvas from "html2canvas";
import { API_BASE } from "../../services/apiClient";

const A4_MM = { w: 210, h: 297 };

export interface ExportedPdf {
  blob: Blob;
  /** No "data:" prefix. */
  base64: string;
  dataUri: string;
}

/**
 * The one HTML -> PDF path for every company-format document (F0.7).
 *
 * Renders a set of A4-sized page elements into a single paginated PDF: each
 * element is captured with html2canvas, then sliced into A4-height rows (a
 * page taller than 297mm becomes several PDF pages). This is the exact
 * capture-and-slice approach already proven by the offer-letter
 * email-attachment flow (previously inlined in OfferLetterOutput, now
 * shared from here) - a template only needs to render its content as one or
 * more real A4 page divs and hand them to this function.
 */
export async function exportPagesToPdf(pageEls: HTMLElement[]): Promise<ExportedPdf> {
  if (pageEls.length === 0) throw new Error("exportPagesToPdf: no pages to render.");

  // Wait for every image on every page to finish loading before capture.
  await Promise.all(
    pageEls.flatMap((page) =>
      Array.from(page.querySelectorAll("img")).map(
        (img) =>
          img.complete
            ? Promise.resolve()
            : new Promise<void>((resolve) => {
                img.onload = () => resolve();
                img.onerror = () => resolve();
              }),
      ),
    ),
  );

  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  let firstPage = true;

  for (const pageEl of pageEls) {
    const canvas = await html2canvas(pageEl, {
      scale: 2,
      useCORS: false, // images are same-origin
      allowTaint: true,
      logging: false,
      backgroundColor: "#ffffff",
      imageTimeout: 0,
      removeContainer: true,
      width: pageEl.scrollWidth,
      height: pageEl.scrollHeight,
      windowWidth: pageEl.scrollWidth,
    });

    const pxPerMm = canvas.width / A4_MM.w;
    const pageHeightPx = A4_MM.h * pxPerMm;
    const totalSlices = Math.ceil(canvas.height / pageHeightPx);

    for (let slice = 0; slice < totalSlices; slice++) {
      if (!firstPage) pdf.addPage();
      firstPage = false;

      const srcY = slice * pageHeightPx;
      const sliceH = Math.min(pageHeightPx, canvas.height - srcY);

      const sliceCanvas = document.createElement("canvas");
      sliceCanvas.width = canvas.width;
      sliceCanvas.height = sliceH;
      const ctx = sliceCanvas.getContext("2d")!;
      ctx.drawImage(canvas, 0, srcY, canvas.width, sliceH, 0, 0, canvas.width, sliceH);

      const imgData = sliceCanvas.toDataURL("image/jpeg", 0.92);
      const imgHeightMm = sliceH / pxPerMm;
      pdf.addImage(imgData, "JPEG", 0, 0, A4_MM.w, imgHeightMm);
    }
  }

  // Output as arraybuffer and convert to base64 in chunks (avoids both
  // data-URI corruption and a call-stack overflow on large PDFs).
  const arrayBuffer = pdf.output("arraybuffer");
  const bytes = new Uint8Array(arrayBuffer);
  let binary = "";
  const CHUNK = 8192;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  const base64 = btoa(binary);
  const blob = pdf.output("blob");
  return { blob, base64, dataUri: `data:application/pdf;base64,${base64}` };
}

/** Triggers a browser download of a generated PDF. */
export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/**
 * Uploads a generated PDF to Supabase storage through the existing generic
 * upload endpoint (`POST /api/storage/upload`, unauthenticated - candidates
 * without a login use this path too) and returns its public URL. Linking
 * that URL to the owning record (Reimbursement, OnboardingSubmission,
 * ExitCase, ...) is each feature's own job when it wires a template in
 * (F2/F9/F12/...), not this module's.
 */
export async function uploadCompanyDoc(
  blob: Blob,
  filename: string,
  folder: string,
): Promise<{ downloadURL: string; storagePath: string }> {
  const form = new FormData();
  form.append("file", blob, filename);
  form.append("folder", folder);
  const res = await fetch(`${API_BASE}/storage/upload`, {
    method: "POST",
    body: form,
    credentials: "same-origin",
  });
  const json = await res.json();
  if (!res.ok || !json.success) {
    throw new Error(json?.error || "Upload failed.");
  }
  return { downloadURL: json.downloadURL, storagePath: json.storagePath };
}
