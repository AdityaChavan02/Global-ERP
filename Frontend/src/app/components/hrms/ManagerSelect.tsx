import { useEffect, useRef } from "react";

import { Combobox } from "../ui/combobox";
import { suggestManager, type Person } from "../../utils/reportingManager";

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
  people,
}: {
  empNo?: string;
  department?: string | null;
  level?: string | null;
  /** The old free-text manager name, if any. */
  note?: string | null;
  value: string;
  onChange: (empNo: string) => void;
  people: Person[];
}) {
  const suggestion = people.length ? suggestManager({ empNo, department, level, note }, people) : null;
  const filled = useRef("");
  const touched = useRef(false);

  useEffect(() => {
    if (touched.current || !people.length) return;
    // Only an empty field, or one this component filled itself, is ever changed.
    if (value && value !== filled.current) return;
    const next = suggestion?.empNo ?? "";
    if (next === value) return;
    filled.current = next;
    onChange(next);
  }, [suggestion?.empNo, value, people.length]);

  const options = [
    { value: "", label: "No reporting manager" },
    ...people
      .filter((p) => p.empNo !== empNo)
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((p) => ({ value: p.empNo, label: `${p.name} (${p.empNo})`, hint: p.department || undefined })),
  ];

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
