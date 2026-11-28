import * as React from "react";
import { Check, Clock } from "lucide-react";

export type StepState = "none" | "submitted" | "done";

const WORDS: Record<StepState, string> = { none: "Waiting", submitted: "To check", done: "Done" };

/** One step of a candidate's onboarding: a round marker, the line leading to the next one, and what can be done now. */
export function Step({ title, state, last, index, children }: { title: string; state: StepState; last?: boolean; index: number; children?: React.ReactNode }) {
  return (
    <li className="ob-step" data-state={state} style={{ "--i": index } as React.CSSProperties}>
      <div className="ob-rail">
        <span className="ob-node" aria-hidden>
          {state === "done" ? <Check className="h-3.5 w-3.5" /> : state === "submitted" ? <Clock className="h-3.5 w-3.5" /> : index + 1}
        </span>
        {!last && <span className="ob-line" aria-hidden />}
      </div>
      <div className="min-w-0 pb-3 @3xl:pb-0 @3xl:pr-3">
        <div className="text-label text-foreground">{title}</div>
        <div className="ob-word text-caption">{WORDS[state]}</div>
        {children && <div className="mt-1">{children}</div>}
      </div>
    </li>
  );
}

/** A candidate: who they are, how far along they are, and the steps. */
export function CandidateTrack({ name, email, department, done, total, index, children }: { name: string; email: string; department?: string | null; done: number; total: number; index: number; children: React.ReactNode }) {
  const initials = name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  return (
    <li className="ob-card" style={{ "--i": Math.min(index, 8) } as React.CSSProperties}>
      <div className="flex items-center gap-3">
        <span className="ob-ring" style={{ "--p": total ? done / total : 0 } as React.CSSProperties}>
          <span>{initials}</span>
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-label text-foreground">{name}</div>
          <div className="truncate text-caption text-muted-foreground">{[department, email].filter(Boolean).join(" · ")}</div>
        </div>
        <div className="shrink-0 text-caption text-muted-foreground tabular">{done} of {total} done</div>
      </div>
      <ol className="mt-3 flex flex-col @3xl:flex-row">{children}</ol>
    </li>
  );
}
