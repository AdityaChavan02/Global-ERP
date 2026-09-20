import PageContainer from "../shell/PageContainer";
import MasterVendorsTable from "../MasterVendorsTable";

/**
 * PMG sidebar sub-item: the approved-vendor master list. Was a War Room
 * tab; now its own page. Reuses the shared MasterVendorsTable (search,
 * category filter, Excel export) against the real procurement API.
 */
export default function PmgVendorMasterData() {
  return (
    <PageContainer title="Vendor Master Data">
      <p className="text-caption text-muted-foreground mb-4">
        Every approved vendor, searchable and exportable.
      </p>
      <MasterVendorsTable />
    </PageContainer>
  );
}
