import { useLocation, useNavigate } from "react-router";
import { ShellSpace, ShellSection } from "../../config/shellNav";
import { NavItem } from "../../config/navigationConfig";

/**
 * The contextual navigation panel beside the rail. No header or section
 * headings - the top-bar breadcrumb carries the "where am I" context, and
 * a hairline divider is enough to separate item groups.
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
  return (
    <div className="flex flex-col gap-0.5">
      {section.items.map((item) => (
        <ItemButton key={item.id} item={item} active={activePath === item.path} onClick={() => onNavigate(item.path)} />
      ))}
    </div>
  );
}

export default function NavPanel({ space }: { space: ShellSpace }) {
  const location = useLocation();
  const navigate = useNavigate();

  return (
    <div className="h-full w-[224px] shrink-0 bg-sidebar border-r border-sidebar-border flex flex-col">
      <div className="flex-1 min-h-0 overflow-y-auto px-2 py-2.5 flex flex-col divide-y divide-sidebar-border/70">
        {space.sections.map((section, i) => (
          <div key={section.label ?? `sec-${i}`} className={i === 0 ? "pb-1.5" : "py-1.5 first:pt-0 last:pb-0"}>
            <Section section={section} activePath={location.pathname} onNavigate={navigate} />
          </div>
        ))}
      </div>
    </div>
  );
}
