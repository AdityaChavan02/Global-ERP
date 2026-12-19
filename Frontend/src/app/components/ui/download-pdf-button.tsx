import { useState } from "react";
import { FileDown } from "lucide-react";
import { Button } from "./button";
import { notify } from "./notify";
import { generatePdfFromHtml } from "../../utils/pdfGenerator";

/**
 * Renders an HTML string to a PDF client-side and hands it to the browser as
 * a download. `html` is a getter so the current form state is captured at
 * click time, not render time.
 */
export default function DownloadPdfButton({
  html, filename, label = "Download PDF", size = "sm", variant = "secondary", disabled,
}: {
  html: () => string;
  filename: string;
  label?: string;
  size?: "sm" | "default";
  variant?: "secondary" | "ghost" | "outline";
  disabled?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      const file = await generatePdfFromHtml(html(), filename.endsWith(".pdf") ? filename : `${filename}.pdf`);
      const url = URL.createObjectURL(file);
      const a = document.createElement("a");
      a.href = url;
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      notify.error("We couldn't generate the PDF just now. Please try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Button type="button" size={size} variant={variant} onClick={run} disabled={busy || disabled}>
      <FileDown className="w-3.5 h-3.5" /> {busy ? "Preparing." : label}
    </Button>
  );
}
