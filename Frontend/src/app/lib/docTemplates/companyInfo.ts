/**
 * Company identity for every generated document. Sourced from the address
 * block already drawn into the real offer-letter PDF in
 * OfferLetterOutput.tsx's `buildPdfBase64` footer - the one place this data
 * existed in the product before this module. CIN is not recorded anywhere
 * yet; leave it blank rather than guess it for a statutory form (ESI/EPF).
 */
// Edit these with your own company's real details - they print on every
// generated offer letter, NDA, and vendor/export document.
// The name comes from Company Settings (fetched once, remembered on the device).
let companyName = (typeof localStorage !== "undefined" && localStorage.getItem("companyName")) || "Sukhakarta Engineering Cluster Pune";
export async function loadCompanyName(apiBase: string): Promise<void> {
  const name = (await fetch(`${apiBase}/api/public/company`).then((r) => r.json()).catch(() => null))?.name;
  if (name) { companyName = name; localStorage.setItem("companyName", name); }
}

export const COMPANY_INFO = {
  get name() { return companyName; },
  gstin: "",
  addressLines: [
    "J535, Near Gavali Matha, MIDC, Bhosari, Pune, Pimpri-Chinchwad, Maharashtra 411026",
    "Email: training@enggclusterpune.com  |  Website: www.enggclusterpune.com",
  ],
};
