/**
 * Company identity for every generated document. Sourced from the address
 * block already drawn into the real offer-letter PDF in
 * OfferLetterOutput.tsx's `buildPdfBase64` footer - the one place this data
 * existed in the product before this module. CIN is not recorded anywhere
 * yet; leave it blank rather than guess it for a statutory form (ESI/EPF).
 */
// Edit these with your own company's real details - they print on every
// generated offer letter, NDA, and vendor/export document.
export const COMPANY_INFO = {
  name: "Your Company Name",
  gstin: "",
  addressLines: [
    "Your company address",
    "Phone: +91-XXXXXXXXXX  |  Email: your-email@example.com  |  Website: www.example.com",
  ],
};
