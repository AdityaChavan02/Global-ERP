/**
 * Company identity for every generated document. Sourced from the address
 * block already drawn into the real offer-letter PDF in
 * OfferLetterOutput.tsx's `buildPdfBase64` footer - the one place this data
 * existed in the product before this module. CIN is not recorded anywhere
 * yet; leave it blank rather than guess it for a statutory form (ESI/EPF).
 */
export const COMPANY_INFO = {
  name: "{{ORGANIZATION_NAME}}",
  gstin: "{{ORGANIZATION_GSTIN}}",
  addressLines: [
    "Office: [registered office address]",
    "Phone: +91-9019265551  |  Email: no-reply@example.com  |  Website: www.example.com",
  ],
};
