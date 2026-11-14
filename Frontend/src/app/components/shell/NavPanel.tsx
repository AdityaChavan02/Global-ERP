import { useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { ChevronDown } from "lucide-react";
import { ShellSpace, ShellSection } from "../../config/shellNav";
import { NavItem, navItemPaths } from "../../config/navigationConfig";

/**
 * The contextual navigation panel beside the rail - its own rounded card.
 * A labelled group is a collapsible section: collapsed by default, opened
 * with the chevron on the right of its header. The section that owns the
 * current route starts open so you can see where you are. Unlabelled
 * groups (e.g. Home) are always shown.
 */

function ItemButton({
  item, active, depth = 0, trailing, onClick,
}: {
  item: NavItem; active: boolean; depth?: number; trailing?: React.ReactNode; onClick: () => void;
}) {
  const Icon = item.icon;
  return (
    <button
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      style={{ paddingLeft: 10 + depth * 16 }}
      className={`group relative w-full flex items-center gap-2.5 rounded-md pr-2 py-[7px] text-label transition-colors ${
        active
          ? "text-sidebar-foreground font-semibold before:absolute before:left-0 before:top-1.5 before:bottom-1.5 before:w-[3px] before:rounded-r before:bg-sidebar-primary"
          : "text-sidebar-foreground/85 hover:text-sidebar-foreground hover:bg-black/[0.03] dark:hover:bg-white/[0.04]"
      }`}
    >
      <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? "text-sidebar-foreground" : "text-sidebar-foreground/55 group-hover:text-sidebar-foreground/80"}`} />
      <span className="truncate">{item.label}</span>
      {trailing}
    </button>
  );
}

function ParentItem({ item, activePath, onNavigate }: { item: NavItem; activePath: string; onNavigate: (p: string) => void }) {
  const childActive = (item.children ?? []).some((c) => c.path === activePath);
  const selfActive = activePath === item.path;
  const [override, setOverride] = useState<boolean | null>(null);
  const open = override ?? (selfActive || childActive);
  return (
    <div className="flex flex-col">
      <ItemButton
        item={item}
        active={selfActive}
        onClick={() => onNavigate(item.path)}
        trailing={
          <span
            role="button"
            tabIndex={0}
            onClick={(e) => { e.stopPropagation(); setOverride(!open); }}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.stopPropagation(); e.preventDefault(); setOverride(!open); } }}
            className="ml-auto -mr-1 p-0.5 rounded text-sidebar-foreground/40 hover:text-sidebar-foreground/80"
          >
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? "" : "-rotate-90"}`} />
          </span>
        }
      />
      {open && (item.children ?? []).map((c) => (
        <ItemButton key={c.id} item={c} depth={1} active={activePath === c.path} onClick={() => onNavigate(c.path)} />
      ))}
    </div>
  );
}

function ItemList({ section, activePath, onNavigate }: { section: ShellSection; activePath: string; onNavigate: (p: string) => void }) {
  return (
    <div className="flex flex-col gap-0.5">
      {section.items.map((item) =>
        item.children && item.children.length > 0 ? (
          <ParentItem key={item.id} item={item} activePath={activePath} onNavigate={onNavigate} />
        ) : (
          <ItemButton key={item.id} item={item} active={activePath === item.path} onClick={() => onNavigate(item.path)} />
        ),
      )}
    </div>
  );
}

function CollapsibleSection({
  section, activePath, hasActive, onNavigate,
}: {
  section: ShellSection;
  activePath: string;
  hasActive: boolean;
  onNavigate: (p: string) => void;
}) {
  // null = follow the route (open when this section owns the page);
  // once the user clicks the chevron their choice sticks.
  const [override, setOverride] = useState<boolean | null>(null);
  const open = override ?? hasActive;
  const Icon = section.icon;
  return (
    <div className="flex flex-col">
      <button
        onClick={() => setOverride(!open)}
        style={{ paddingLeft: 10 }}
        className="w-full flex items-center gap-2.5 rounded-md pr-2 py-[7px] text-label text-sidebar-foreground/85 hover:text-sidebar-foreground hover:bg-black/[0.03] dark:hover:bg-white/[0.04] transition-colors"
      >
        {Icon && <Icon className="w-3.5 h-3.5 shrink-0 text-sidebar-foreground/55" />}
        <span className="truncate">{section.label}</span>
        <ChevronDown className={`ml-auto w-3.5 h-3.5 shrink-0 text-sidebar-foreground/55 transition-transform ${open ? "" : "-rotate-90"}`} />
      </button>
      {open && (
        <div className="mt-0.5 ml-[17px] pl-1 border-l border-sidebar-border">
          <ItemList section={section} activePath={activePath} onNavigate={onNavigate} />
        </div>
      )}
    </div>
  );
}

export default function NavPanel({ space }: { space: ShellSpace }) {
  const location = useLocation();
  const navigate = useNavigate();
  const activePath = location.pathname;

  const sections = useMemo(
    () => space.sections.map((section) => ({
      section,
      hasActive: section.items.some((it) => navItemPaths(it).includes(activePath)),
    })),
    [space, activePath],
  );

  return (
    <div className="h-full w-[224px] shrink-0 bg-sidebar border border-sidebar-border rounded-md flex flex-col overflow-hidden">
      <div className="flex-1 min-h-0 overflow-y-auto scroll-thin px-2 py-2.5 flex flex-col gap-1.5">
        {sections.map(({ section, hasActive }, i) =>
          section.label ? (
            <CollapsibleSection
              key={section.label}
              section={section}
              activePath={activePath}
              hasActive={hasActive}
              onNavigate={navigate}
            />
          ) : (
            <ItemList key={`sec-${i}`} section={section} activePath={activePath} onNavigate={navigate} />
          ),
        )}
      </div>
    </div>
  );
}
