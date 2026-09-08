import { useMemo } from "react";
import { useLocation } from "react-router";
import { ChevronRight } from "lucide-react";
import { getCurrentUser } from "../../utils/auth";
import { shellSpaces, spaceForPath } from "../../config/shellNav";

/**
 * The "where you are" directory line in the top bar: workspace / space /
 * page. Replaces the per-panel titles and section headings - the trail
 * itself tells you the context.
 */
export default function Breadcrumb() {
  const location = useLocation();
  const user = getCurrentUser();

  const trail = useMemo(() => {
    const spaces = shellSpaces(user);
    const space = spaceForPath(spaces, location.pathname);
    const page =
      spaces
        .flatMap((s) => s.sections.flatMap((sec) => sec.items))
        .find((it) => it.path === location.pathname)?.label ?? null;
    return { space, page };
  }, [location.pathname, user]);

  const sep = <ChevronRight className="w-3.5 h-3.5 text-muted-foreground/50 shrink-0" />;

  return (
    <nav className="flex items-center gap-1.5 min-w-0 text-caption">
      <span className="w-5 h-5 rounded-md bg-primary text-primary-foreground text-overline font-semibold flex items-center justify-center shrink-0">A</span>
      <span className="text-muted-foreground shrink-0">COMPANY</span>
      {sep}
      <span className={`shrink-0 ${trail.page ? "text-muted-foreground" : "text-foreground font-semibold"}`}>{trail.space.label}</span>
      {trail.page && (
        <>
          {sep}
          <span className="text-foreground font-semibold truncate">{trail.page}</span>
        </>
      )}
    </nav>
  );
}
