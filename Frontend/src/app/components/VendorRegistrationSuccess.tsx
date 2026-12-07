import { useLocation, useNavigate } from "react-router";
import { Download, XCircle } from "lucide-react";

export default function VendorRegistrationSuccess() {
  const navigate = useNavigate();
  const { state } = useLocation() as any; // state includes registrationId
  const registrationId = state?.registrationId;

  const formToken = state?.formToken;

  const handleDownload = async () => {
    if (registrationId && formToken) {
      try {
        const resp = await fetch(`/api/registration-data/${registrationId}?token=${formToken}`, { credentials: "same-origin" });
        if (resp.ok) {
          const result = await resp.json();
          const request = result.data?.request || {};
          const registrationData = result.data?.registrationData || {};
          
          // Import the PDF generator dynamically to avoid circular dependencies
          const { printVendorRegistrationForm } = await import("../utils/vendorPdfGenerator");
          
          // Map the backend record to the expected VendorPDFData format
          const vendorData = {
            vendorId: request.id,
            vendorName: request.vendorCompany || "Vendor",
            email: request.vendorEmail || "",
            companyName: registrationData?.formData?.companyProfile?.legalName || request.vendorCompany,
            contactPerson: registrationData?.formData?.companyProfile?.contactPerson || "",
            phone: registrationData?.formData?.companyProfile?.mobile || "",
            approvedAt: request.updatedAt || request.createdAt,
            registrationData: registrationData?.formData || {}
          };
          
          printVendorRegistrationForm(vendorData);
          return;
        }
      } catch (err) {
        console.error("Failed to fetch from API, falling back to local storage", err);
      }
    }

    // Fallback to local storage if API fails or token is missing
    const localData = localStorage.getItem("vendorRegistrations");
    const registrations = localData ? JSON.parse(localData) : [];
    const record = registrations.find((r: any) => r.id === registrationId) || {};
    
    // Dynamically import the PDF generator for the fallback case too
    import("../utils/vendorPdfGenerator").then(({ printVendorRegistrationForm }) => {
      const vendorData = {
        vendorId: registrationId,
        vendorName: record.companyProfile?.legalName || "Vendor",
        email: record.companyProfile?.email || "",
        companyName: record.companyProfile?.legalName || "",
        contactPerson: record.companyProfile?.contactPerson || "",
        phone: record.companyProfile?.mobile || "",
        approvedAt: new Date().toISOString(),
        registrationData: record || {}
      };
      
      printVendorRegistrationForm(vendorData);
    }).catch(console.error);
  };

  const handleClose = () => {
    // Return to home or dashboard
    navigate("/");
  };

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-muted p-6">
      <div className="bg-card rounded-card shadow-lg max-w-xl w-full p-8 text-center">
        <h2 className="text-page-title font-bold text-good mb-4">✅ Registration Submitted Successfully</h2>
        <p className="text-foreground mb-6">
          Thank you for completing the vendor onboarding process.
          <br />
          Your submission has been sent to the procurement team for review.
        </p>
        <div className="flex justify-center gap-4 mb-4">
          <button
            onClick={handleDownload}
            className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-button hover:bg-primary/90 transition-colors"
          >
            <Download className="w-4 h-4" />
            Download Submitted Copy
          </button>
          <button
            onClick={handleClose}
            className="flex items-center gap-2 px-4 py-2 bg-muted text-foreground border border-border rounded-button hover:bg-secondary transition-colors"
          >
            <XCircle className="w-4 h-4" />
            Close Page
          </button>
        </div>
      </div>
    </div>
  );
}
