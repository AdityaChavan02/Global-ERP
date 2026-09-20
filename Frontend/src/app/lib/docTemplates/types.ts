import type { ReactNode } from "react";

export interface SignatureInfo {
  label: string;
  /** The typed name that stands in for a digital signature. Blank -> a wet-signature line. */
  signedName?: string | null;
  signedAt?: string | null;
}

export interface DocTemplateDefinition<TData = Record<string, unknown>> {
  id: string;
  title: string;
  /** Suggested filename (without extension) for the downloaded PDF. */
  filename: (data: TData) => string;
  /** Renders the document body only - CompanyDocPage supplies the letterhead. */
  render: (data: TData) => ReactNode;
  /** Signature blocks at the foot of the document, left to right. */
  signatures?: (data: TData) => SignatureInfo[];
}
