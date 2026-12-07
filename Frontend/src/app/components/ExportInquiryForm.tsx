import React, { useState, useEffect } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { OceanFreightInquiryForm } from "./OceanFreightInquiryForm";
import { PackingLabellingWarehouseRFQForm } from "./PackingLabellingWarehouseRFQForm";
import { AirFreightInquiryForm } from "./AirFreightInquiryForm";
import { inquiryApi } from "../services/apiClient";
import { useFormNavigation } from "../hooks/useFormNavigation";

export const ExportInquiryForm: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [resolvedFormType, setResolvedFormType] = useState<string | null>(null);
  const [loadingType, setLoadingType] = useState(false);

  const token = searchParams.get("token");
  const formType = resolvedFormType || searchParams.get("formType");

  // Hooks must run on every render - keep them above the loading/error
  // early-returns below, or React throws "rendered more hooks than during
  // the previous render" once the form data arrives.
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
        <div className="bg-card rounded-lg shadow p-8 text-center max-w-md">
          <h1 className="text-page-title font-bold text-crit mb-4">Error</h1>
          <p className="text-foreground mb-6">{error}</p>
          <button
            onClick={() => navigate("/")}
            className="bg-primary hover:bg-primary text-primary-foreground font-bold py-2 px-6 rounded"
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
        <div className="bg-card rounded-lg shadow p-8 text-center max-w-md">
          <h1 className="text-page-title font-bold text-foreground mb-4">Loading...</h1>
          <p className="text-foreground">Please wait while we load your inquiry form.</p>
        </div>
      </div>
    );
  }

  const formComponent = (() => {
    if (formType === "PACKING_LABELLING_WH_RFQ") {
      return (
        <PackingLabellingWarehouseRFQForm
          token={token}
          onSubmitSuccess={() => {
            console.log("Packing/Labelling/Warehouse RFQ submitted successfully");
          }}
        />
      );
    }

    if (formType === "AIR_FREIGHT") {
      return (
        <AirFreightInquiryForm
          token={token}
          onSubmitSuccess={() => {
            console.log("Air Freight Inquiry submitted successfully");
          }}
        />
      );
    }

    if (formType === "OCEAN_FREIGHT") return (
      <OceanFreightInquiryForm
        token={token}
        onSubmitSuccess={() => {
          console.log("Form submitted successfully");
        }}
      />
    );

    return (
      <div className="flex min-h-screen items-center justify-center bg-muted">
        <div className="max-w-md rounded-lg bg-card p-8 text-center shadow">
          <h1 className="mb-2 text-page-title font-bold text-foreground">Unsupported Inquiry Form</h1>
          <p className="text-foreground">This inquiry type is not mapped to an active vendor form. Please contact the export team.</p>
        </div>
      </div>
    );
  })();

  return (
    <div ref={containerRef} className="w-full h-full">
      {formComponent}
    </div>
  );
};
