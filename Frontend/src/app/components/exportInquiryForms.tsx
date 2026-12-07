import React, { useState, useEffect } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { OceanFreightInquiryForm } from "./OceanFreightInquiryForm";
import { PackingLabellingWarehouseRFQForm } from "./PackingLabellingWarehouseRFQForm";
import { AirFreightInquiryForm } from "./AirFreightInquiryForm";
import { inquiryApi } from "../services/apiClient";
import { useFormNavigation } from "../hooks/useFormNavigation";

/**
 * ExportInquiryForms - Router/wrapper component for all export inquiry form types.
 *
 * Currently supports:
 *   - OCEAN_FREIGHT              →  OceanFreightInquiryForm
 *   - AIR_FREIGHT                →  AirFreightInquiryForm
 *   - PACKING_LABELLING_WH_RFQ  →  PackingLabellingWarehouseRFQForm
 *
 * Vendor access flow:
 *   URL: /export/inquiry-form?token=<accessToken>&formType=OCEAN_FREIGHT
 */
export const ExportInquiryForms: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [resolvedFormType, setResolvedFormType] = useState<string | null>(null);
  const [loadingType, setLoadingType] = useState(false);

  const token = searchParams.get("token");
  const formType = resolvedFormType || searchParams.get("formType") || "OCEAN_FREIGHT";

  const containerRef = React.useRef<HTMLDivElement>(null);
  useFormNavigation(containerRef);

  useEffect(() => {
    if (!token) {
      setError("Invalid inquiry link. Token is missing.");
      return;
    }
    let active = true;
    setLoadingType(true);
    inquiryApi.getInquiryByToken(token)
      .then((res: any) => {
        if (active) {
            if (res?.data?.formMode === "EXPIRED") {
                setError("This inquiry has expired and can no longer be filled.");
            } else {
                setResolvedFormType(res?.data?.inquiry?.formType || searchParams.get("formType") || "OCEAN_FREIGHT");
            }
        }
      })
      .catch(() => {
        if (active) setError("Invalid or expired inquiry link.");
      })
      .finally(() => {
        if (active) setLoadingType(false);
      });
    return () => { active = false; };
  }, [token, searchParams]);

  if (error) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-muted">
        <div className="bg-card rounded-lg shadow-lg p-8 text-center max-w-md">
          <div className="text-crit text-display mb-4">⚠</div>
          <h1 className="text-page-title font-bold text-foreground mb-2">Error</h1>
          <p className="text-muted-foreground mb-6">{error}</p>
          <button
            onClick={() => navigate("/")}
            className="bg-primary hover:bg-primary/90 text-primary-foreground font-bold py-2 px-6 rounded-lg"
          >
            Go Home
          </button>
        </div>
      </div>
    );
  }

  if (!token || loadingType || !resolvedFormType) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-muted">
        <div className="text-center">
          <div className="animate-spin h-10 w-10 border-4 border-primary border-t-transparent rounded-full mx-auto mb-4" />
          <p className="text-section text-muted-foreground">Loading inquiry form...</p>
        </div>
      </div>
    );
  }


  // Route to the correct form component based on formType
  const formComponent = (() => {
    switch (formType) {
      case "PACKING_LABELLING_WH_RFQ":
        return (
          <PackingLabellingWarehouseRFQForm
            token={token}
            onSubmitSuccess={() => {
              console.log("Packing/Labelling/Warehouse RFQ submitted successfully");
            }}
          />
        );

      case "AIR_FREIGHT":
        return (
          <AirFreightInquiryForm
            token={token}
            onSubmitSuccess={() => {
              console.log("Air Freight Inquiry submitted successfully");
            }}
          />
        );

      case "OCEAN_FREIGHT":
        return (
          <OceanFreightInquiryForm
            token={token}
            onSubmitSuccess={() => {
              console.log("Form submitted successfully");
            }}
          />
        );
      default:
        return (
          <div className="flex min-h-screen items-center justify-center bg-muted">
            <div className="max-w-md rounded-lg bg-card p-8 text-center shadow-lg">
              <h1 className="mb-2 text-page-title font-bold text-foreground">Unsupported Inquiry Form</h1>
              <p className="text-muted-foreground">This inquiry type is not mapped to an active vendor form. Please contact the export team.</p>
            </div>
          </div>
        );
    }
  })();

  return (
    <div ref={containerRef} className="w-full h-full">
      {formComponent}
    </div>
  );
};

export default ExportInquiryForms;
