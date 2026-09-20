import { CompanyDocPage, SignatureRow } from "./companyDocLayout";
import { getDocTemplate } from "./registry";

/**
 * The one entry point every template consumer calls: template id + data ->
 * the document's JSX (letterhead + body + signature row), ready to render
 * for an on-screen preview or hand to `exportPagesToPdf` for a download.
 */
export function renderCompanyDoc(templateId: string, data: Record<string, unknown>) {
  const definition = getDocTemplate(templateId);
  if (!definition) throw new Error(`Unknown document template: "${templateId}"`);
  const signatures = definition.signatures?.(data) ?? [];
  return (
    <CompanyDocPage title={definition.title}>
      {definition.render(data)}
      <SignatureRow signatures={signatures} />
    </CompanyDocPage>
  );
}
