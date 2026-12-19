// F9: company-format PDF for the statutory onboarding forms (ESI / EPF /
// Nomination). These are government forms, so they must NOT get the company
// letterhead that renderCompanyDoc adds. Instead we capture the already
// rendered, faithful form layout straight from the DOM using the shared
// F0.7 capture-and-slice engine - what the candidate sees is exactly what
// lands in the PDF.

import { exportPagesToPdf, downloadBlob, uploadCompanyDoc } from "./docTemplates";

type FormType = "esi" | "epf" | "nomination";

/** The rendered A4 page elements for a form, in document order. */
function collectPages(pageSelector: string): HTMLElement[] {
  const pages = Array.from(document.querySelectorAll<HTMLElement>(pageSelector));
  if (pages.length === 0) {
    throw new Error("We couldn't find the rendered form on the page just now. Please try again.");
  }
  return pages;
}

/** Build a PDF blob from the rendered form. */
export async function buildFormPdfBlob(pageSelector: string): Promise<Blob> {
  const { blob } = await exportPagesToPdf(collectPages(pageSelector));
  return blob;
}

/** Capture the rendered form and trigger a browser download. */
export async function downloadFormPdf(pageSelector: string, filename: string): Promise<void> {
  const blob = await buildFormPdfBlob(pageSelector);
  downloadBlob(blob, filename);
}

/**
 * Capture the rendered form, upload it to storage and link the resulting URL
 * to the submission so HR and the candidate can download the filed copy
 * later. Best-effort: the caller should not fail the submit if this throws.
 */
export async function storeFormPdf(
  formType: FormType,
  candidateId: string,
  pageSelector: string,
  filename: string,
): Promise<string> {
  const blob = await buildFormPdfBlob(pageSelector);
  const { downloadURL } = await uploadCompanyDoc(blob, filename, "onboarding-forms");
  const res = await fetch(`/api/forms/${formType}/${encodeURIComponent(candidateId)}/pdf`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify({ pdfUrl: downloadURL }),
  });
  if (!res.ok) {
    throw new Error(`Failed to link PDF to submission (status ${res.status})`);
  }
  return downloadURL;
}
