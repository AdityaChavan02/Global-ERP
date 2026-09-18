import { ReactNode } from "react";
import { CheckCircle2, AlertTriangle } from "lucide-react";
import { useForceLightTheme } from "../../../theme/useForceLightTheme";

type State = "loading" | "ready" | "submitted" | "error";

export default function PublicFormShell({
  title, subtitle, state, errorMessage, children, submittedExtra,
}: {
  title: string;
  subtitle?: string;
  state: State;
  errorMessage?: string | null;
  children: ReactNode;
  /** rendered under the "Thank you" confirmation, e.g. a "download a copy" button */
  submittedExtra?: ReactNode;
}) {
  useForceLightTheme();
  return (
    <div className="light min-h-screen bg-muted px-4 py-10" style={{ colorScheme: "light" }}>
      <div className="mx-auto w-full max-w-2xl">
        <div className="mb-6 flex flex-col items-center">
          <span
            style={{ fontFamily: "Squada One, sans-serif", color: "#010073", fontSize: "2.25rem", letterSpacing: "0.04em", lineHeight: 1 }}
          >
            global-erp
          </span>
          <span className="text-caption text-muted-foreground mt-1">{"{{ORGANIZATION_NAME}}"}</span>
        </div>

        <div className="bg-card border border-border rounded-card shadow-raised p-6 sm:p-8">
          {state === "loading" ? (
            <p className="py-12 text-center text-muted-foreground">Loading the form.</p>
          ) : state === "error" ? (
            <div className="py-10 text-center">
              <AlertTriangle className="w-8 h-8 mx-auto text-crit mb-3" />
              <p className="text-body text-foreground">{errorMessage || "This form link is not valid."}</p>
            </div>
          ) : state === "submitted" ? (
            <div className="py-10 text-center">
              <CheckCircle2 className="w-8 h-8 mx-auto text-good mb-3" />
              <p className="text-section text-foreground">Thank you</p>
              <p className="text-caption text-muted-foreground mt-1">Your response has been recorded. You can close this page.</p>
              {submittedExtra && <div className="mt-5 flex justify-center">{submittedExtra}</div>}
            </div>
          ) : (
            <>
              <div className="mb-5">
                <h1 className="text-page-title text-foreground">{title}</h1>
                {subtitle && <p className="text-caption text-muted-foreground mt-1">{subtitle}</p>}
              </div>
              {children}
            </>
          )}
        </div>
        <p className="text-overline text-muted-foreground text-center mt-4">
          Confidential recruitment document
        </p>
      </div>
    </div>
  );
}
