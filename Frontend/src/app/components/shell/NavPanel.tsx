import { useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { ChevronDown } from "lucide-react";
import { ShellSpace, ShellSection } from "../../config/shellNav";
import { NavItem } from "../../config/navigationConfig";

/**
 * The contextual navigation panel beside the rail. Renders the active
 * space's sections; a labelled section is a collapsible group, an unlabelled
 * one is a flat list.
 */

function ItemButton({ item, active, onClick }: { item: NavItem; active: boolean; onClick: () => void }) {
  const Icon = item.icon;
  return (
    <button
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={`group relative w-full flex items-center gap-2.5 rounded-md pl-2.5 pr-2 py-[7px] text-label transition-colors ${
        active
          ? "bg-sidebar-primary/[0.10] text-sidebar-primary font-semibold before:absolute before:left-0 before:top-1.5 before:bottom-1.5 before:w-[3px] before:rounded-r before:bg-sidebar-primary"
          : "text-sidebar-foreground/85 hover:bg-sidebar-accent/70 hover:text-sidebar-foreground"
      }`}
    >
      <Icon size={15} className={active ? "text-sidebar-primary" : "text-sidebar-foreground/55 group-hover:text-sidebar-foreground/80"} />
      <span className="truncate">{item.label}</span>
    </button>
  );
}

function Section({ section, activePath, onNavigate }: { section: ShellSection; activePath: string; onNavigate: (p: string) => void }) {
  const hasActive = section.items.some((i) => i.path === activePath);
  // null = follow the route (open while a child is active); a click pins it.
  const [pinned, setPinned] = useState<boolean | null>(null);
  const open = pinned ?? hasActive;

  if (!section.label) {
    return (
      <div className="flex flex-col gap-0.5">
        {section.items.map((item) => (
          <ItemButton key={item.id} item={item} active={activePath === item.path} onClick={() => onNavigate(item.path)} />
        ))}
      </div>
    );
  }

  return (
    <div className="flex flex-col">
      <button
        onClick={() => setPinned(!open)}
        className="flex items-center gap-1 px-2.5 py-1 text-overline text-muted-foreground/70 hover:text-muted-foreground transition-colors"
      >
        <ChevronDown size={12} className={`transition-transform ${open ? "" : "-rotate-90"}`} />
        {section.label}
      </button>
      {open && (
        <div className="flex flex-col gap-0.5 mt-0.5">
          {section.items.map((item) => (
            <ItemButton key={item.id} item={item} active={activePath === item.path} onClick={() => onNavigate(item.path)} />
          ))}
        </div>
      )}
    </div>
  );
}

export default function NavPanel({ space }: { space: ShellSpace }) {
  const location = useLocation();
  const navigate = useNavigate();

  const Icon = space.Icon;
  return (
    <div className="h-full w-[224px] shrink-0 bg-sidebar border-r border-sidebar-border flex flex-col">
      <div className="h-11 shrink-0 flex items-center gap-2 px-3 border-b border-sidebar-border">
        <span className="w-5 h-5 rounded flex items-center justify-center shrink-0" style={{ backgroundColor: space.color }}>
          <Icon size={12} className="text-white" />
        </span>
        <span className="text-body font-semibold text-sidebar-foreground truncate">{space.label}</span>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto px-2 py-2 flex flex-col gap-2">
        {space.sections.map((section, i) => (
          <Section key={section.label ?? `flat-${i}`} section={section} activePath={location.pathname} onNavigate={navigate} />
        ))}
      </div>
    </div>
  );
}
