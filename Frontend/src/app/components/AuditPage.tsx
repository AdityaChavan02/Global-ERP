import PageContainer from "./shell/PageContainer";
import AuditLogsViewer from "./AuditLogsViewer";

/** F0.5 - the dedicated /audit screen. */
export default function AuditPage() {
  return (
    <PageContainer title="Audit Log">
      <AuditLogsViewer />
    </PageContainer>
  );
}
