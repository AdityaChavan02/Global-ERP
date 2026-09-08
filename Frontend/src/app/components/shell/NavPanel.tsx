import { useLocation, useNavigate } from "react-router";
import { ShellSpace, ShellSection } from "../../config/shellNav";
import { NavItem } from "../../config/navigationConfig";

/**
 * The contextual navigation panel beside the rail - its own rounded card.
 * Groups with a label render that label as a small overline heading so the
 * split between a section and its items is visible again; unlabelled groups
 * are just separated by spacing.
 */

function ItemButton({ item, active, onClick }: { item: NavItem; active: boolean; onClick: () => void }) {
  const Icon = item.icon;
  return (
    <button
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={`group relative w-full flex items-center gap-2.5 rounded-md pl-2.5 pr-2 py-[7px] text-label transition-colors ${
        active
          ? "text-sidebar-primary font-semibold before:absolute before:left-0 before:top-1.5 before:bottom-1.5 before:w-[3px] before:rounded-r before:bg-sidebar-primary"
          : "text-sidebar-foreground/85 hover:text-sidebar-foreground hover:bg-black/[0.03] dark:hover:bg-white/[0.04]"
      }`}
    >
      <Icon size={15} className={active ? "text-sidebar-primary" : "text-sidebar-foreground/55 group-hover:text-sidebar-foreground/80"} />
      <span className="truncate">{item.label}</span>
    </button>
  );
}

function Section({ section, activePath, onNavigate }: { section: ShellSection; activePath: string; onNavigate: (p: string) => void }) {
  return (
    <div className="flex flex-col">
      {section.label && (
        <div className="px-2.5 pt-1 pb-1 text-overline text-sidebar-foreground/45 select-none">
          {section.label}
        </div>
      )}
      <div className="flex flex-col gap-0.5">
        {section.items.map((item) => (
          <ItemButton key={item.id} item={item} active={activePath === item.path} onClick={() => onNavigate(item.path)} />
        ))}
      </div>
    </div>
  );
}

export default function NavPanel({ space }: { space: ShellSpace }) {
  const location = useLocation();
  const navigate = useNavigate();

  return (
    <div className="h-full w-[224px] shrink-0 bg-sidebar border border-sidebar-border rounded-md flex flex-col overflow-hidden">
      <div className="flex-1 min-h-0 overflow-y-auto px-2 py-2.5 flex flex-col gap-2.5">
        {space.sections.map((section, i) => (
          <Section key={section.label ?? `sec-${i}`} section={section} activePath={location.pathname} onNavigate={navigate} />
        ))}
      </div>
    </div>
  );
}
