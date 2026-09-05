import type { DocTemplateDefinition } from "./types";

/**
 * Every company-format document template, keyed by id. Empty for now (F0.7
 * ships the engine only) - each phase registers its own template(s) here as
 * it lands:
 *   F2  - reimbursement expense sheet
 *   F9  - ESI form 1, EPF form 11, nomination form 2
 *   F12 - exit checklist, exit interview, handover, no-dues, full-and-final
 * A template's field list and layout come from `docs/reference/hr-forms/`.
 */
export const DOC_TEMPLATES: Record<string, DocTemplateDefinition> = {};

export function getDocTemplate(id: string): DocTemplateDefinition | undefined {
  return DOC_TEMPLATES[id];
}
