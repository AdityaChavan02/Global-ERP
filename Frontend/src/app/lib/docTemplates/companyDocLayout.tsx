import type { ReactNode } from "react";
import logo from "../../../imports/image-1.png";
import type { SignatureInfo } from "./types";
import { COMPANY_INFO } from "./companyInfo";

const A4_PAGE_STYLE: React.CSSProperties = {
  width: "210mm",
  minHeight: "297mm",
  padding: "15mm",
  background: "#ffffff",
  color: "#0f1521",
  fontFamily: "Arial, Helvetica, sans-serif",
  fontSize: "10pt",
  lineHeight: 1.5,
  boxSizing: "border-box",
};

/**
 * One physical A4 page of a company-format document: letterhead (logo +
 * company name + address, {{ORGANIZATION_NAME}} blue rule) + a title + the template's body.
 * A document with more content than fits one page renders multiple
 * `CompanyDocPage`s in sequence - `exportPagesToPdf` paginates each one.
 */
export function CompanyDocPage({
  title,
  children,
  pageRef,
  showLetterhead = true,
}: {
  title: string;
  children: ReactNode;
  pageRef?: React.Ref<HTMLDivElement>;
  /** false for a continuation page - the letterhead only repeats on page one. */
  showLetterhead?: boolean;
}) {
  return (
    <div ref={pageRef} style={A4_PAGE_STYLE}>
      {showLetterhead && (
        <header
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderBottom: "2px solid #010073",
            paddingBottom: "6mm",
            marginBottom: "8mm",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <img src={logo} alt="{{ORGANIZATION_NAME}}" style={{ height: "12mm" }} />
            <div>
              <div style={{ fontWeight: 700, fontSize: "13pt", color: "#010073" }}>
                {COMPANY_INFO.name}
                {COMPANY_INFO.gstin ? ` (GST: ${COMPANY_INFO.gstin})` : ""}
              </div>
              {COMPANY_INFO.addressLines.map((line) => (
                <div key={line} style={{ fontSize: "7.5pt", color: "#586074" }}>
                  {line}
                </div>
              ))}
            </div>
          </div>
          <div style={{ textAlign: "right", fontSize: "10.5pt", fontWeight: 700, textTransform: "uppercase" }}>
            {title}
          </div>
        </header>
      )}
      {children}
    </div>
  );
}

/**
 * The signature row at the foot of a document. A signature with a
 * `signedName` renders as a digitally-signed line (name + timestamp); one
 * without renders a blank line for a wet signature.
 */
export function SignatureRow({ signatures }: { signatures: SignatureInfo[] }) {
  if (signatures.length === 0) return null;
  return (
    <div style={{ display: "flex", gap: "12mm", marginTop: "16mm", paddingTop: "6mm", borderTop: "1px solid #e6e8ec" }}>
      {signatures.map((sig) => (
        <div key={sig.label} style={{ flex: 1 }}>
          <div
            style={{
              borderBottom: "1px solid #0f1521",
              minHeight: "10mm",
              display: "flex",
              alignItems: "flex-end",
              paddingBottom: "1mm",
            }}
          >
            {sig.signedName ? <span style={{ fontFamily: "cursive", fontSize: "13pt" }}>{sig.signedName}</span> : null}
          </div>
          <div style={{ fontSize: "8pt", marginTop: "1mm" }}>{sig.label}</div>
          <div style={{ fontSize: "7pt", color: "#586074" }}>
            {sig.signedAt ? `Signed ${new Date(sig.signedAt).toLocaleString()}` : "Signature"}
          </div>
        </div>
      ))}
    </div>
  );
}
