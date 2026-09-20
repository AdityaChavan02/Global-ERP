import type { DocTemplateDefinition } from "./types";
import { reimbursementExpenseSheetTemplate } from "./reimbursementExpenseSheet";

/**
 * Every company-format document template, keyed by id. Still to come:
 *   F9  - ESI form 1, EPF form 11, nomination form 2
 *   F12 - exit checklist, exit interview, handover, no-dues, full-and-final
 * A template's field list and layout come from `docs/reference/hr-forms/`.
 */
// Each template has its own concrete data shape, erased here since the
// registry is keyed by id at runtime, not by type - render.tsx calls
// through with Record<string, unknown> and it's each template's own job to
// know its own fields. An explicit cast at insertion is the standard shape
// for this kind of heterogeneous-by-id registry.
export const DOC_TEMPLATES: Record<string, DocTemplateDefinition> = {
  [reimbursementExpenseSheetTemplate.id]: reimbursementExpenseSheetTemplate as unknown as DocTemplateDefinition,
};

export function getDocTemplate(id: string): DocTemplateDefinition | undefined {
  return DOC_TEMPLATES[id];
}
