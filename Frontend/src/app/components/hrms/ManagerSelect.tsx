import { useEffect, useRef, useState } from "react";
import { Check, ChevronsUpDown } from "lucide-react";

import { Combobox } from "../ui/combobox";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "../ui/command";
import { suggestManager, managerChoices, levelOf, type Person } from "../../utils/reportingManager";

/**
 * Reporting manager as a dropdown of employees. While nobody has been chosen by hand, it fills itself
 * from the person's department and level, and says why; saving the record keeps it.
 */
export function ManagerSelect({
  empNo,
  department,
  level,
  note,
  value,
  onChange,
  values,
  onChangeMany,
  people,
}: {
  empNo?: string;
  department?: string | null;
  level?: string | null;
  /** The old free-text manager name, if any. */
  note?: string | null;
  value: string;
  onChange: (empNo: string) => void;
  /** Everyone chosen, for people who report to senior management (one or several). */
  values?: string[];
  onChangeMany?: (empNos: string[]) => void;
  people: Person[];
}) {
  const [query, setQuery] = useState("");
  // Their level comes from the people list when they are in it (record and login role), else from the form.
  const myLevel = (empNo && people.find((p) => p.empNo === empNo)?.level) || levelOf(level);
  // The parent hides the old typed name once a manager is chosen. Keep it, or the suggestion changes the moment it is
  // filled in, undoes itself, and the field flickers up and down forever.
  const firstNote = useRef(note);
  if (note && !firstNote.current) firstNote.current = note;
  const suggestion = people.length ? suggestManager({ empNo, department, level: myLevel, note: firstNote.current }, people) : null;
  const filled = useRef("");
  const touched = useRef(false);
  const doneFor = useRef("");
  // Senior management have no employee record to point at, so a manager (or one of them) reports to "senior management" as a group.
  const toSenior = myLevel !== "JUNIOR";

  useEffect(() => {
    if (toSenior || touched.current || !people.length) return;
    // Fill in once for each department and level, never back and forth.
    const key = `${department ?? ""}|${myLevel}|${people.length}`;
    if (doneFor.current === key) return;
    doneFor.current = key;
    // Only an empty field, or one this component filled itself, is ever changed.
    if (value && value !== filled.current) return;
    const next = suggestion?.empNo ?? "";
    if (next === value) return;
    filled.current = next;
    onChange(next);
  }, [suggestion?.empNo, value, people.length]);

  const options = [
    { value: "", label: "No reporting manager" },
    // Only managers and senior management; a manager already chosen stays in the list so the field never goes blank.
    ...people
      .filter((p) => managerChoices({ empNo, level: myLevel }, people).includes(p) || (!!value && p.empNo === value && p.empNo !== empNo))
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((p) => ({ value: p.empNo, label: `${p.name} (${p.empNo})`, hint: p.department || undefined })),
  ];

  if (toSenior) {
    // A manager, or senior management, reports to one or more of senior management.
    const chosen = values ?? (value ? [value] : []);
    const pool = managerChoices({ empNo, level: myLevel }, people).sort((a, b) => a.name.localeCompare(b.name));
    const nameOf = (id: string) => people.find((p) => p.empNo === id)?.name ?? id;
    const text = !chosen.length ? "Choose one or more" : chosen.length === 1 ? nameOf(chosen[0]) : `${nameOf(chosen[0])} and ${chosen.length - 1} other${chosen.length > 2 ? "s" : ""}`;
    const toggle = (id: string) => onChangeMany?.(chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id]);
    const q = query.trim().toLowerCase();
    return (
      <div>
        <Popover onOpenChange={(o) => !o && setQuery("")}>
          <PopoverTrigger asChild>
            <button type="button" aria-label="Reporting managers" className="flex h-9 w-full items-center justify-between gap-2 rounded-field border border-input bg-input-background px-3 text-body outline-none">
              <span className={`truncate ${chosen.length ? "" : "text-muted-foreground"}`}>{text}</span>
              <ChevronsUpDown className="h-4 w-4 shrink-0 opacity-50" />
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] min-w-[16rem] p-0">
            <Command shouldFilter={false}>
              <CommandInput placeholder="Search senior management..." value={query} onValueChange={setQuery} />
              <CommandList>
                <CommandEmpty>No match.</CommandEmpty>
                <CommandGroup>
                  {pool.filter((p) => !q || `${p.name} ${p.empNo}`.toLowerCase().includes(q)).map((p) => (
                    <CommandItem key={p.empNo} value={p.empNo} onSelect={() => toggle(p.empNo)}>
                      <Check className={`h-4 w-4 ${chosen.includes(p.empNo) ? "opacity-100" : "opacity-0"}`} />
                      <span className="truncate">{p.name}</span>
                      <span className="ml-auto text-caption text-muted-foreground">{p.empNo}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
        <p className="mt-1 text-caption text-muted-foreground">Pick one or more from senior management. The first one picked is the main manager for approvals.</p>
      </div>
    );
  }

  return (
    <div>
      <Combobox
        value={value}
        onChange={(v) => { touched.current = true; onChange(v); }}
        options={options}
        placeholder="Choose a person"
        searchPlaceholder="Search people..."
        aria-label="Reporting manager"
      />
      <p className="mt-1 text-caption text-muted-foreground">
        {value && value === filled.current && suggestion
          ? `Filled in automatically: ${suggestion.why}. Save to keep it.`
          : !value && note
            ? `Typed earlier: ${note.trim()}`
            : ""}
      </p>
    </div>
  );
}
