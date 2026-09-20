import * as React from "react";
import { Check, ChevronsUpDown, Plus } from "lucide-react";
import { cn } from "./utils";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "./command";

export type ComboboxOption = { value: string; label?: string; hint?: string };

/**
 * Searchable single-select. Type to filter; with `allowCreate`, typing a value
 * that is not in the list and pressing Enter (or clicking "Add ...") commits it
 * as the value - the caller decides whether to persist it as a future option.
 * Drop-in for a <Select> (categorical, known set) or a free-text <Input> where
 * a short controlled vocabulary reduces friction.
 */
export function Combobox({
  value,
  onChange,
  options,
  placeholder = "Select...",
  searchPlaceholder = "Search or type...",
  emptyText = "No match.",
  allowCreate = false,
  disabled = false,
  className,
  contentClassName,
  id,
  name,
  defaultOpen = false,
  onClose,
  "aria-label": ariaLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  options: Array<string | ComboboxOption>;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  allowCreate?: boolean;
  disabled?: boolean;
  className?: string;
  contentClassName?: string;
  id?: string;
  name?: string;
  /** Open the dropdown immediately on mount (inline table-cell editing). */
  defaultOpen?: boolean;
  /** Called when the dropdown closes without a pick (Escape / click-away) -
   * lets an inline editor exit edit mode. */
  onClose?: () => void;
  "aria-label"?: string;
}) {
  const [open, setOpen] = React.useState(defaultOpen);
  const [query, setQuery] = React.useState("");

  const opts = React.useMemo<ComboboxOption[]>(
    () => options.map((o) => (typeof o === "string" ? { value: o } : o)),
    [options],
  );
  const labelOf = (o: ComboboxOption) => o.label ?? o.value;
  const current = opts.find((o) => o.value === value);
  const q = query.trim();
  const hasExact = opts.some((o) => labelOf(o).toLowerCase() === q.toLowerCase());
  const showCreate = allowCreate && q.length > 0 && !hasExact;

  const commit = (v: string) => {
    onChange(v);
    setOpen(false);
    setQuery("");
  };

  return (
    <Popover open={open} onOpenChange={(o) => { setOpen(o); if (!o) { setQuery(""); onClose?.(); } }}>
      <PopoverTrigger asChild>
        <button
          type="button"
          id={id}
          disabled={disabled}
          aria-label={ariaLabel}
          className={cn(
            "flex h-9 w-full items-center justify-between gap-2 rounded-field border border-input bg-input-background px-3 text-body outline-none focus-visible:outline-none",
            "transition-[border-color] duration-fast",
            "disabled:cursor-not-allowed disabled:opacity-50",
            !current && !value && "text-muted-foreground",
            className,
          )}
        >
          <span className="truncate">{current ? labelOf(current) : value || placeholder}</span>
          <ChevronsUpDown className="h-4 w-4 shrink-0 opacity-50" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className={cn("w-[var(--radix-popover-trigger-width)] min-w-[12rem] p-0", contentClassName)}
      >
        <Command>
          <CommandInput
            placeholder={searchPlaceholder}
            value={query}
            onValueChange={setQuery}
            onKeyDown={(e) => {
              if (e.key === "Enter" && showCreate) {
                e.preventDefault();
                commit(q);
              }
            }}
          />
          <CommandList>
            {!showCreate && <CommandEmpty>{emptyText}</CommandEmpty>}
            <CommandGroup>
              {opts.map((o) => (
                <CommandItem key={o.value} value={labelOf(o)} onSelect={() => commit(o.value)}>
                  <Check className={cn("h-4 w-4", o.value === value ? "opacity-100" : "opacity-0")} />
                  <span className="truncate">{labelOf(o)}</span>
                  {o.hint && <span className="ml-auto text-caption text-muted-foreground">{o.hint}</span>}
                </CommandItem>
              ))}
              {showCreate && (
                <CommandItem value={`__create__${q}`} onSelect={() => commit(q)}>
                  <Plus className="h-4 w-4" />
                  Add "{q}"
                </CommandItem>
              )}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
      {name && <input type="hidden" name={name} value={value} readOnly />}
    </Popover>
  );
}
