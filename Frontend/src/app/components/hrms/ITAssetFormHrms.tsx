import PageContainer from "../shell/PageContainer";
import AssetManagementForm from "../AssetManagementForm";
import { Card, CardContent } from "../ui/card";

export default function ITAssetFormHrms() {
  return (
    <PageContainer title="IT Asset Issuance" >
      <Card className="mt-6">
        <CardContent className="pt-6">
          <AssetManagementForm />
        </CardContent>
      </Card>
    </PageContainer>
  );
}
