import PageContainer from "../shell/PageContainer";
import { ContractorsTab } from "./CompanySettingsHrms";

/** Contractors, reachable by HR directly (the rest of Company Settings stays Admin/Director only). */
export default function ContractorsHrms() {
  return (
    <PageContainer title="Contractors">
      <ContractorsTab />
    </PageContainer>
  );
}
