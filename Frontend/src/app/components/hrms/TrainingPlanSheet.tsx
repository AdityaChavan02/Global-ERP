import { useEffect, useState } from "react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/table";
import { createPortal } from "react-dom";
import { Button } from "../ui/button";
import { notify } from "../ui/notify";
import { request } from "../../services/apiClient";
import { formatDisplayDate } from "../../utils/dateFormat";

interface Plan {
  employee: { EMPNO: string; name: string; department: string | null; designation: string | null };
  rows: { id: string; title: string; topics: string | null; priority: string; startDate: string | null; dueDate: string | null; trainer: string | null; hours: number | null; status: string }[];
}
const STATUS: Record<string, string> = { ASSIGNED: "To do", ATTENDED: "Attended", COMPLETED: "Completed", NO_SHOW: "Missed" };
const date = (v: string | null) => (v ? formatDisplayDate(v) : "-");
// Only the sheet reaches the paper; on screen it is a full-page preview.
const PRINT = "@media print { body > :not(.plan-sheet) { display: none !important } .plan-sheet { position: static !important; overflow: visible !important } .plan-sheet .no-print { display: none !important } }";

/** One person's training plan as a page to print or save as PDF. */
export default function TrainingPlanSheet({ empNo, onClose }: { empNo: string; onClose: () => void }) {
  const [plan, setPlan] = useState<Plan | null>(null);
  useEffect(() => {
    request<Plan>(`/training/plan/${encodeURIComponent(empNo)}`).then(setPlan).catch(() => { notify.error("We couldn't open the plan just now. Please try again."); onClose(); });
  }, [empNo]);
  return createPortal(
    <div className="plan-sheet fixed inset-0 z-[100] overflow-auto bg-white p-4 text-black sm:p-8" style={{ pointerEvents: "auto" }}>
      <style>{PRINT}</style>
      <div className="no-print mb-4 flex justify-end gap-2">
        <Button variant="outline" onClick={onClose}>Close</Button>
        <Button disabled={!plan} onClick={() => window.print()}>Print / Save as PDF</Button>
      </div>
      {!plan ? <p>Loading...</p> : (
        <div className="mx-auto max-w-4xl">
          <h1 className="text-section font-bold">Individual training plan</h1>
          <p className="mt-1 text-body">{[plan.employee.name, plan.employee.EMPNO, plan.employee.designation, plan.employee.department].filter(Boolean).join(" · ")}</p>
          <p className="text-body">Printed on {formatDisplayDate(new Date().toISOString().slice(0, 10))}</p>
          <div className="mt-4 overflow-x-auto">
            <Table className="w-full table-fixed border-collapse text-caption sm:text-sm">
              <TableHeader><TableRow>{["Training and topics", "Priority", "Starts", "Complete by", "Trainer", "Status"].map((h) => <TableHead key={h} className="break-words border border-black/40 px-1 py-1 sm:px-2 text-left">{h}</TableHead>)}</TableRow></TableHeader>
              <TableBody>
                {plan.rows.map((r) => (
                  <TableRow key={r.id} className="align-top">
                    <TableCell className="break-words border border-black/40 px-1 py-1 sm:px-2"><b>{r.title}</b>{r.hours ? ` (${r.hours} h)` : ""}{r.topics ? <div>{r.topics}</div> : null}</TableCell>
                    <TableCell className="break-words border border-black/40 px-1 py-1 sm:px-2">{r.priority.charAt(0) + r.priority.slice(1).toLowerCase()}</TableCell>
                    <TableCell className="break-words border border-black/40 px-1 py-1 sm:px-2">{date(r.startDate)}</TableCell>
                    <TableCell className="break-words border border-black/40 px-1 py-1 sm:px-2">{date(r.dueDate)}</TableCell>
                    <TableCell className="break-words border border-black/40 px-1 py-1 sm:px-2">{r.trainer ?? "-"}</TableCell>
                    <TableCell className="break-words border border-black/40 px-1 py-1 sm:px-2">{STATUS[r.status] ?? r.status}</TableCell>
                  </TableRow>
                ))}
                {plan.rows.length === 0 && <TableRow><TableCell colSpan={6} className="border border-black/40 px-2 py-3 text-center">No training is planned yet.</TableCell></TableRow>}
              </TableBody>
            </Table>
          </div>
          <div className="mt-16 flex justify-between text-body"><span>Employee</span><span>Department head</span><span>HR</span></div>
        </div>
      )}
    </div>,
    document.body,
  );
}
