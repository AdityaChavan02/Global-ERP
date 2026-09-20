import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { Building2, Clock, Mail } from "lucide-react";
import VendorRegistrationForm from "./VendorRegistrationForm";

type PageState = "loading" | "expired" | "not_found" | "ready";

interface ExpiredInfo {
  deadline?: string;
  vendorCompany?: string;
}

export default function VendorRegistrationPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const token = params.get("token") || params.get("formToken") || "";
  const requestId = params.get("requestId") || "";
  const vendorCompany = params.get("company") || "";
  const includeNda = params.get("nda") === "1";
  const includeTechnical = params.get("builder") === "1";

  const [pageState, setPageState] = useState<PageState>(requestId ? "loading" : "ready");
  const [expiredInfo, setExpiredInfo] = useState<ExpiredInfo>({});
  const [registrationDeadline, setRegistrationDeadline] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (!requestId) {
      setPageState("ready");
      return;
    }

    const checkExpiry = async () => {
      try {
        const resp = await fetch(`/api/registration-data/${requestId}?token=${token}`, { credentials: "same-origin" });
        if (resp.status === 410) {
          const body = await resp.json();
          setExpiredInfo({
            deadline: body.deadline,
            vendorCompany: body.vendorCompany,
          });
          setPageState("expired");
          return;
        }
        if (resp.status === 404) {
          setPageState("not_found");
          return;
        }
        // Read deadline from successful response to pass to the form
        if (resp.ok) {
          const body = await resp.json();
          const dl = body?.data?.request?.submissionDeadline;
          if (dl) setRegistrationDeadline(dl);
        }
        setPageState("ready");
      } catch {
        // Network error - still show the form, the form itself will handle errors
        setPageState("ready");
      }
    };

    checkExpiry();
  }, [requestId]);

  // ── Loading ────────────────────────────────────────────────────────────────
  if (pageState === "loading") {
    return (
      <div className="min-h-screen flex flex-col bg-muted">
        <header className="sticky top-0 z-40 shadow-md" style={{ backgroundColor: "var(--primary)" }}>
          <div className="max-w-[1400px] mx-auto px-6 py-3.5 flex items-center gap-3">
            <div className="w-8 h-8 rounded bg-card/15 flex items-center justify-center">
              <Building2 className="w-4.5 h-4.5 text-primary-foreground" />
            </div>
            <div>
              <p className="text-caption text-primary-foreground/60 font-medium tracking-widest uppercase">
                Your Company Name
              </p>
              <h1 className="text-sm font-bold text-primary-foreground tracking-wide">Vendor Onboarding Portal</h1>
            </div>
          </div>
        </header>
        <div className="flex-1 flex items-center justify-center">
          <div className="flex flex-col items-center gap-3">
            <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
            <p className="text-sm text-muted-foreground">Verifying registration link...</p>
          </div>
        </div>
      </div>
    );
  }

  // ── Expired ────────────────────────────────────────────────────────────────
  if (pageState === "expired") {
    const formattedDeadline = expiredInfo.deadline
      ? new Date(expiredInfo.deadline).toLocaleDateString("en-IN", {
          day: "numeric",
          month: "long",
          year: "numeric",
        })
      : null;

    return (
      <div className="min-h-screen flex flex-col bg-muted">
        <header className="sticky top-0 z-40 shadow-md" style={{ backgroundColor: "var(--primary)" }}>
          <div className="max-w-[1400px] mx-auto px-6 py-3.5 flex items-center gap-3">
            <div className="w-8 h-8 rounded bg-card/15 flex items-center justify-center">
              <Building2 className="w-4.5 h-4.5 text-primary-foreground" />
            </div>
            <div>
              <p className="text-caption text-primary-foreground/60 font-medium tracking-widest uppercase">
                Your Company Name
              </p>
              <h1 className="text-sm font-bold text-primary-foreground tracking-wide">Vendor Onboarding Portal</h1>
            </div>
          </div>
        </header>

        <div className="flex-1 flex items-center justify-center px-4 py-16">
          <div className="max-w-md w-full bg-card rounded-card border border-border shadow-sm overflow-hidden">
            {/* Red top bar */}
            <div className="h-1.5 w-full bg-crit" />
            <div className="p-8 flex flex-col items-center text-center">
              <div className="w-16 h-16 rounded-full bg-crit-soft border border-crit/20 flex items-center justify-center mb-5">
                <Clock className="w-8 h-8 text-crit" />
              </div>
              <h2 className="text-lg font-bold text-foreground mb-2">Registration Link Expired</h2>
              {expiredInfo.vendorCompany && (
                <p className="text-sm text-muted-foreground mb-1">
                  For: <span className="font-semibold text-foreground">{expiredInfo.vendorCompany}</span>
                </p>
              )}
              {formattedDeadline && (
                <p className="text-xs text-crit font-medium mb-4">
                  Deadline was {formattedDeadline}
                </p>
              )}

              <p className="text-sm text-muted-foreground leading-relaxed mb-6">
                This vendor registration link is no longer active. The submission deadline has passed and the form can no longer be accessed or submitted.
              </p>
              <div className="w-full rounded-card border border-warn/40 bg-warn-soft px-4 py-3.5 flex items-start gap-3 text-left">
                <Mail className="w-4 h-4 text-warn flex-shrink-0 mt-0.5" />
                <p className="text-xs text-warn leading-relaxed">
                  Please contact the <span className="font-semibold">Procurement Department</span> to request a new registration link or an extension.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ── Not found ──────────────────────────────────────────────────────────────
  if (pageState === "not_found") {
    return (
      <div className="min-h-screen flex flex-col bg-muted">
        <header className="sticky top-0 z-40 shadow-md" style={{ backgroundColor: "var(--primary)" }}>
          <div className="max-w-[1400px] mx-auto px-6 py-3.5 flex items-center gap-3">
            <div className="w-8 h-8 rounded bg-card/15 flex items-center justify-center">
              <Building2 className="w-4.5 h-4.5 text-primary-foreground" />
            </div>
            <div>
              <p className="text-caption text-primary-foreground/60 font-medium tracking-widest uppercase">
                Your Company Name
              </p>
              <h1 className="text-sm font-bold text-primary-foreground tracking-wide">Vendor Onboarding Portal</h1>
            </div>
          </div>
        </header>
        <div className="flex-1 flex items-center justify-center px-4 py-16">
          <div className="max-w-md w-full bg-card rounded-card border border-border shadow-sm p-8 text-center">
            <p className="text-4xl mb-4">🔍</p>
            <h2 className="text-lg font-bold text-foreground mb-2">Link Not Found</h2>
            <p className="text-sm text-muted-foreground">
              This registration link is invalid or has been removed. Please contact the Procurement Department.
            </p>
          </div>
        </div>
      </div>
    );
  }

  // ── Ready - render the form ────────────────────────────────────────────────
  return (
    <VendorRegistrationForm
      onClose={() => navigate("/")}
      formToken={token}
      vendorEmail={""}
      vendorCompany={vendorCompany}
      requestId={requestId}
      includeNda={includeNda}
      includeTechnical={includeTechnical}
      deadline={registrationDeadline}
    />
  );
}
