import { Download, Loader2 } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "./dropdown-menu";

export type DownloadOption = { format: string; run: () => unknown; disabled?: boolean };

/** Every download in the product: one icon, and a short list of the formats on offer. */
export function DownloadMenu({ options, label = "Download", busy = false, disabled = false, className = "" }: {
  options: DownloadOption[]; label?: string; busy?: boolean; disabled?: boolean; className?: string;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={label}
          title={label}
          disabled={disabled || busy}
          // A row that opens on click must not also open when its download icon is pressed.
          onClick={(e) => e.stopPropagation()}
          className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-field border border-border text-foreground transition-colors hover:bg-muted disabled:opacity-40 ${className}`}
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Download className="h-4 w-4" aria-hidden />}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
        <DropdownMenuLabel>{label}</DropdownMenuLabel>
        {options.map((o) => (
          <DropdownMenuItem key={o.format} disabled={o.disabled} onSelect={() => void o.run()}>{o.format}</DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
