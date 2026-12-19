import { useState } from "react";

import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../ui/dialog";
import { Button } from "../ui/button";
import { notify } from "../ui/notify";
import { updateEmployee } from "../../services/adminApi";
import { suggestManager, type Person, type Suggestion } from "../../utils/reportingManager";

export interface MissingManager { person: Person; suggestion: Suggestion }

/** People with no reporting manager for whom department and level give one clear answer. */
export function missingManagers(people: Person[]): MissingManager[] {
  return people.flatMap((person) => {
    if (person.reportingManagerId) return [];
    const suggestion = suggestManager({ empNo: person.empNo, department: person.department, level: person.level }, people);
    return suggestion ? [{ person, suggestion }] : [];
  });
}

/** Shows every change before it is made; only empty reporting managers are filled. */
export function FillManagersDialog({
  open,
  onClose,
  people,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  people: Person[];
  onDone: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const rows = missingManagers(people);
  const nameOf = (id: string) => people.find((p) => p.empNo === id)?.name ?? id;
  const left = people.filter((p) => !p.reportingManagerId).length - rows.length;

  const apply = async () => {
    setSaving(true);
    let failed = 0;
    for (const r of rows) {
      try {
        await updateEmployee(r.person.empNo, { reportingManagerId: r.suggestion.empNo } as any);
      } catch {
        failed++;
      }
    }
    setSaving(false);
    if (failed) notify.error(`${failed} could not be saved.`);
    else notify.success(`Reporting manager set for ${rows.length} people.`);
    onDone();
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-[560px]">
        <DialogHeader>
          <DialogTitle>Add reporting managers who are still needed</DialogTitle>
        </DialogHeader>
        <p className="text-body text-muted-foreground">
          Each person below has no reporting manager. They get the manager of their department. Check the list before saving; any one can be changed later in Edit.
          {left > 0 ? ` ${left} more have no single clear answer and stay empty.` : ""}
        </p>
        <ul className="divide-y divide-border rounded-field border border-border">
          {rows.map((r) => (
            <li key={r.person.empNo} className="flex justify-between gap-3 px-3 py-2 text-body">
              <span className="min-w-0 truncate">{r.person.name} <span className="text-caption text-muted-foreground">{r.person.department}</span></span>
              <span className="shrink-0 font-medium">{nameOf(r.suggestion.empNo)}</span>
            </li>
          ))}
          {!rows.length && <li className="px-3 py-4 text-center text-body text-muted-foreground">All caught up. Nothing to fill in.</li>}
        </ul>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button write onClick={apply} disabled={saving || !rows.length}>{saving ? "Saving..." : `Set ${rows.length}`}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
