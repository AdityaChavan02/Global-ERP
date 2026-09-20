export type { DocTemplateDefinition, SignatureInfo } from "./types";
export { CompanyDocPage, SignatureRow } from "./companyDocLayout";
export { COMPANY_INFO } from "./companyInfo";
export { DOC_TEMPLATES, getDocTemplate } from "./registry";
export { renderCompanyDoc } from "./render";
export { exportPagesToPdf, downloadBlob, uploadCompanyDoc, type ExportedPdf } from "./pdf";
