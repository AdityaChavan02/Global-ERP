import PageContainer from "../shell/PageContainer";
import { ContractorsTab } from "./CompanySettingsHrms";

/** Contractors, reachable by HR directly (the rest of Company Settings stays Admin/Director only). */
export default function ContractorsHrms() {
  return (
    <PageContainer title="Contractors">
      <p className="text-body text-muted-foreground mb-6 max-w-2xl">
        Add the manpower contractors whose workers punch in at the factory. Deleting a contractor also exits every worker under it.
      </p>
      <ContractorsTab />
    </PageContainer>
  );
}
