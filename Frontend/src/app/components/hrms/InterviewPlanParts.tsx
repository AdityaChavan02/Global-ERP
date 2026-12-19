import { WriteButton } from "../ui/view-only";
import { useState } from "react";
import { Plus, Trash2, StickyNote } from "lucide-react";
import { Button } from "../ui/button";
import { Combobox } from "../ui/combobox";
import { notify } from "../ui/notify";
import { recruitmentApi, RecruitmentCandidate, InterviewRound } from "../../services/recruitmentApi";

export const ROUND_KINDS = ["HR", "Technical", "Managerial", "Practical test", "Final", "Other"];
const fmt = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

type Patch = (c: RecruitmentCandidate) => void;

/** Under each round card: what kind of round it is, and HR's remarks on it. */
export function RoundExtras({ candidateId, round, onPatch }: { candidateId: string; round: InterviewRound; onPatch: Patch }) {
  const [remarks, setRemarks] = useState(round.remarks ?? "");
  const [busy, setBusy] = useState(false);
  const dirty = remarks.trim() !== (round.remarks ?? "").trim();
  const save = async (body: { kind?: string; remarks?: string }) => {
    setBusy(true);
    try {
      const res = await recruitmentApi.updateRound(candidateId, round.roundNumber, body);
      if (res.success) { onPatch(res.candidate); if (body.remarks !== undefined) notify.success("Remarks saved."); }
      else notify.error("Could not save.");
    } catch { notify.error("Could not reach the server."); }
    finally { setBusy(false); }
  };
  return (
    <div className="mt-2 space-y-1.5">
      <Combobox value={round.kind ?? ""} onChange={(v) => save({ kind: v })} options={ROUND_KINDS} allowCreate placeholder="Kind of round" searchPlaceholder="Search or type..." />
      <textarea
        value={remarks}
        onChange={(e) => setRemarks(e.target.value)}
        rows={2}
        placeholder="Remarks for this round"
        className="w-full rounded-field border border-border bg-background px-2 py-1.5 text-caption resize-none"
      />
      {dirty && <Button write size="xs" variant="secondary" disabled={busy} onClick={() => save({ remarks })}>Save remarks</Button>}
    </div>
  );
}

/** How many interview rounds this candidate has: add one at the end, or remove the last one if it has not started. */
export function RoundPlanBar({ candidate, onPatch }: { candidate: RecruitmentCandidate; onPatch: Patch }) {
  const [kind, setKind] = useState("Technical");
  const [busy, setBusy] = useState(false);
  const last = candidate.rounds[candidate.rounds.length - 1];
  const closed = ["Rejected", "Withdrawn", "Hired"].includes(candidate.stage);
  const canRemove = !!last && candidate.rounds.length > 1 && ["Locked", "Pending"].includes(last.status) && !last.scheduledAt && !last.interviewerEmail;
  const run = async (fn: () => Promise<{ success: boolean; candidate: RecruitmentCandidate; error?: string }>, ok: string) => {
    setBusy(true);
    try {
      const res = await fn();
      if (res.success) { onPatch(res.candidate); notify.success(ok); } else notify.error(res.error || "That was not allowed.");
    } catch { notify.error("Could not reach the server."); }
    finally { setBusy(false); }
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-caption text-muted-foreground">{candidate.rounds.length} interview round{candidate.rounds.length === 1 ? "" : "s"}</span>
      {!closed && (
        <>
          <div className="w-44"><Combobox value={kind} onChange={setKind} options={ROUND_KINDS} allowCreate placeholder="Kind" searchPlaceholder="Search or type..." /></div>
          <Button write size="xs" variant="secondary" disabled={busy} onClick={() => run(() => recruitmentApi.addRound(candidate.id, kind), "Round added.")}>
            <Plus className="w-3.5 h-3.5" /> Add round
          </Button>
          {canRemove && (
            <Button write size="xs" variant="ghost" disabled={busy} onClick={() => run(() => recruitmentApi.removeRound(candidate.id, last.roundNumber), "Round removed.")}>
              <Trash2 className="w-3.5 h-3.5" /> Remove last round
            </Button>
          )}
        </>
      )}
    </div>
  );
}

/** Dated notes HR keeps on a candidate. */
export function CandidateNotes({ candidate, onPatch }: { candidate: RecruitmentCandidate; onPatch: Patch }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const notes = candidate.notesLog ?? [];
  const add = async () => {
    if (!text.trim()) return;
    setBusy(true);
    try {
      const res = await recruitmentApi.addNote(candidate.id, text.trim());
      if (res.success) { onPatch(res.candidate); setText(""); } else notify.error(res.error || "Could not save the note.");
    } catch { notify.error("Could not reach the server."); }
    finally { setBusy(false); }
  };
  const remove = async (noteId: string) => {
    try { const res = await recruitmentApi.deleteNote(candidate.id, noteId); if (res.success) onPatch(res.candidate); } catch { notify.error("We couldn't remove the note just now. Please try again."); }
  };
  return (
    <div className="space-y-2 border-t border-border pt-3">
      <div className="inline-flex items-center gap-1.5 text-label text-foreground"><StickyNote className="w-3.5 h-3.5 text-muted-foreground" /> Notes and remarks</div>
      <div className="flex gap-2">
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} placeholder="Add a note about this candidate (call outcome, salary talk, concerns...)"
          className="flex-1 rounded-field border border-border bg-background px-2 py-1.5 text-caption resize-none" />
        <Button write size="sm" onClick={add} disabled={busy || !text.trim()} className="self-end">Add note</Button>
      </div>
      {notes.length === 0 ? (
        <p className="text-caption text-muted-foreground">No notes yet.</p>
      ) : (
        <ul className="space-y-1.5">
          {notes.map((n) => (
            <li key={n.id} className="rounded-field border border-border px-3 py-2 text-caption">
              <div className="flex items-center justify-between gap-2 text-muted-foreground">
                <span>{n.authorName || "HR"} · {fmt(n.createdAt)}</span>
                <WriteButton className="hover:text-crit" onClick={() => remove(n.id)} title="Delete note"><Trash2 className="w-3 h-3" /></WriteButton>
              </div>
              <p className="text-foreground whitespace-pre-wrap mt-0.5">{n.note}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
