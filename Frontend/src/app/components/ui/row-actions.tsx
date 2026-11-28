"use client";

import * as React from "react";
import { Trash2, Check, X, Eye, Download, MoreVertical, Send, type LucideIcon } from "lucide-react";
import { cn } from "./utils";
import { useViewOnly } from "./view-only";
import { useIsMobile } from "./use-mobile";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./dropdown-menu";

/**
 * The one action-icon vocabulary for every table in the product (F0.1).
 * Always borderless, no background fill - the icon and its semantic colour
 * are the whole affordance.
 */
export type RowActionKind = "delete" | "approve" | "reject" | "view" | "download" | "send" | "custom";

export interface RowAction {
  kind: RowActionKind;
  label: string;
  onClick: () => void;
  /** Required when kind is "custom"; ignored (a fixed preset icon is used) otherwise. */
  icon?: LucideIcon;
  /** Colour for the icon in the "more" menu. Defaults per kind. */
  iconClassName?: string;
  disabled?: boolean;
  hidden?: boolean;
  /** A "custom" action that changes something (delete, approve, reject and send always do). */
  write?: boolean;
}

const PRESET: Record<Exclude<RowActionKind, "custom">, { icon: LucideIcon; className: string }> = {
  delete: { icon: Trash2, className: "text-crit" },
  approve: { icon: Check, className: "text-good" },
  reject: { icon: X, className: "text-crit" },
  view: { icon: Eye, className: "text-muted-foreground hover:text-primary" },
  download: { icon: Download, className: "text-muted-foreground hover:text-primary" },
  send: { icon: Send, className: "text-muted-foreground hover:text-primary" },
};

const WRITE_KINDS: RowActionKind[] = ["delete", "approve", "reject", "send"];

/** Icon colour for a "more"-menu row, in colour so the options scan fast. */
const MENU_ICON_COLOR: Record<RowActionKind, string> = {
  view: "text-primary",
  download: "text-good",
  send: "text-primary",
  approve: "text-good",
  reject: "text-crit",
  delete: "text-crit",
  custom: "text-muted-foreground",
};

function ActionButton({ action }: { action: RowAction }) {
  const preset = action.kind === "custom" ? null : PRESET[action.kind];
  const Icon = action.icon ?? preset?.icon;
  if (!Icon) return null;
  return (
    <button
      type="button"
      title={action.label}
      aria-label={action.label}
      disabled={action.disabled}
      onClick={(e) => {
        e.stopPropagation();
        action.onClick();
      }}
      className={cn(
        "inline-flex size-7 items-center justify-center rounded-field border-none bg-transparent",
        "text-muted-foreground transition-colors hover:bg-transparent",
        "disabled:pointer-events-none disabled:opacity-40",
        preset?.className,
      )}
    >
      <Icon className="w-3.5 h-3.5" strokeWidth={2} />
    </button>
  );
}

export interface RowActionsProps {
  /** Shown inline, in order. */
  actions?: RowAction[];
  /** Folded into a three-dot "more" menu instead of shown inline. */
  moreActions?: RowAction[];
  className?: string;
}

/** One row's action icons, in the shared vocabulary. Stops row-click bubbling. */
export function RowActions({ actions = [], moreActions, className }: RowActionsProps) {
  const viewOnly = useViewOnly();
  const shown = (a: RowAction) => !a.hidden && !(viewOnly && (a.write || WRITE_KINDS.includes(a.kind)));
  // On a phone every action lives in the one "more" menu: no row of tiny icons.
  const phone = useIsMobile();
  const visible = phone ? [] : actions.filter(shown);
  const more = [...(phone ? actions.filter(shown) : []), ...(moreActions ?? []).filter(shown)];
  if (visible.length === 0 && more.length === 0) return null;
  return (
    <div className={cn("flex items-center justify-end gap-0.5", className)} onClick={(e) => e.stopPropagation()}>
      {visible.map((a, i) => (
        <ActionButton key={`${a.kind}-${i}`} action={a} />
      ))}
      {more.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              title="More"
              aria-label="More actions"
              className="inline-flex size-7 max-md:size-11 items-center justify-center rounded-field border-none bg-transparent text-muted-foreground transition-colors hover:bg-transparent hover:text-primary"
            >
              <MoreVertical className="w-3.5 h-3.5" strokeWidth={2} />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {more.map((a, i) => {
              const Icon = a.kind === "custom" ? a.icon : PRESET[a.kind].icon;
              const iconColor = a.iconClassName ?? MENU_ICON_COLOR[a.kind];
              const destructive = a.kind === "delete" || a.kind === "reject";
              return (
                <DropdownMenuItem
                  key={`${a.kind}-${i}`}
                  disabled={a.disabled}
                  onClick={a.onClick}
                  className={destructive ? "text-crit focus:text-crit" : undefined}
                >
                  {Icon && <Icon className={cn("h-3.5 w-3.5 shrink-0", iconColor)} strokeWidth={2} />}
                  {a.label}
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}
