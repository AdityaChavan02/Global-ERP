import { useEffect, useRef } from "react";

import { Combobox } from "../ui/combobox";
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

  // A manager's old stored manager (a person, or typed text such as "Rajesh Chavan MD") is cleared: they report to senior management.
  useEffect(() => {
    if (toSenior && people.length && (value || note)) onChange("");
  }, [toSenior, people.length, value, note]);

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
    return (
      <div>
        <div className="flex h-9 items-center rounded-field border border-input bg-muted px-3 text-body text-foreground">Senior management</div>
        <p className="mt-1 text-caption text-muted-foreground">Managers report to senior management, who have no employee number, so nobody is picked here.</p>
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
