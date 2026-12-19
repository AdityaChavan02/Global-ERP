import { useState } from "react";
import { Download, Loader2, MoreVertical } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../ui/dropdown-menu";
import { notify } from "../ui/notify";
import { API_BASE, refreshOnce } from "../../services/apiClient";

/** The three-dot menu on Employee Master: the full master sheet (Excel) and a zip with one PDF folder per employee. */
export function EmployeeDownloadsMenu() {
  const [busy, setBusy] = useState<string | null>(null);
  const get = async (path: string, label: string) => {
    setBusy(label);
    try {
      const send = () => fetch(`${API_BASE}${path}`, { credentials: "same-origin" });
      let r = await send();
      if (r.status === 401 && (await refreshOnce())) r = await send();
      if (!r.ok) { notify.error((await r.json().catch(() => ({}))).message || "We couldn't prepare the download just now. Please try again."); return; }
      const name = /filename="([^"]+)"/.exec(r.headers.get("Content-Disposition") ?? "")?.[1] ?? label;
      const url = URL.createObjectURL(await r.blob());
      const a = Object.assign(document.createElement("a"), { href: url, download: name });
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
    } catch { notify.error("We couldn't prepare the download just now. Please try again."); }
    finally { setBusy(null); }
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" aria-label="More actions" title="More actions" className="flex h-8 w-8 items-center justify-center rounded-field border border-border text-muted-foreground hover:bg-muted hover:text-foreground">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <MoreVertical className="h-4 w-4" />}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuItem disabled={!!busy} onSelect={() => void get("/employees/export-master.xlsx", "employee_master.xlsx")}>
          <Download className="h-4 w-4" /> Download Employee Master (Excel)
        </DropdownMenuItem>
        <DropdownMenuItem disabled={!!busy} onSelect={() => void get("/employees/export-pack.zip", "employee_records.zip")}>
          <Download className="h-4 w-4" /> Download all employees (ZIP of PDFs)
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
