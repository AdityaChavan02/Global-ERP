import { useState } from "react";
import { Check, ChevronsUpDown, Plus } from "lucide-react";

import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "../ui/command";

/**
 * One or several departments for a person. The first one picked is the main department (it decides who the head
 * is and who approves their requests); the others add the same visibility and approvals for those departments.
 */
export function DepartmentMultiSelect({
  value,
  options,
  onChange,
  allowNew = true,
}: {
  value: string[];
  options: string[];
  onChange: (next: string[]) => void;
  allowNew?: boolean;
}) {
  const [query, setQuery] = useState("");
  const list = [...new Set([...options, ...value])].sort((a, b) => a.localeCompare(b));
  const q = query.trim();
  const has = (d: string) => value.some((x) => x.toLowerCase() === d.toLowerCase());
  const toggle = (d: string) => onChange(has(d) ? value.filter((x) => x.toLowerCase() !== d.toLowerCase()) : [...value, d]);
  const text = !value.length ? "Choose one or more" : value.length === 1 ? value[0] : `${value[0]} and ${value.length - 1} other${value.length > 2 ? "s" : ""}`;
  const canAdd = allowNew && q.length > 1 && !list.some((d) => d.toLowerCase() === q.toLowerCase());

  return (
    <div>
      <Popover onOpenChange={(o) => !o && setQuery("")}>
        <PopoverTrigger asChild>
          <button type="button" aria-label="Departments" className="flex h-9 w-full items-center justify-between gap-2 rounded-field border border-input bg-input-background px-3 text-body outline-none">
            <span className={`truncate ${value.length ? "" : "text-muted-foreground"}`}>{text}</span>
            <ChevronsUpDown className="h-4 w-4 shrink-0 opacity-50" />
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] min-w-[16rem] p-0">
          <Command shouldFilter={false}>
            <CommandInput placeholder="Search departments..." value={query} onValueChange={setQuery} />
            <CommandList>
              <CommandEmpty>No match.</CommandEmpty>
              <CommandGroup>
                {list.filter((d) => !q || d.toLowerCase().includes(q.toLowerCase())).map((d) => (
                  <CommandItem key={d} value={d} onSelect={() => toggle(d)}>
                    <Check className={`h-4 w-4 ${has(d) ? "opacity-100" : "opacity-0"}`} />
                    <span className="truncate">{d}</span>
                    {value[0]?.toLowerCase() === d.toLowerCase() && <span className="ml-auto text-caption text-muted-foreground">Main</span>}
                  </CommandItem>
                ))}
                {canAdd && (
                  <CommandItem value={`add-${q}`} onSelect={() => { toggle(q); setQuery(""); }}>
                    <Plus className="h-4 w-4" /> Add "{q}"
                  </CommandItem>
                )}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      {value.length > 1 && <p className="mt-1 text-caption text-muted-foreground">{value[0]} is the main department. Remove and re-add one to make it the main one.</p>}
    </div>
  );
}
