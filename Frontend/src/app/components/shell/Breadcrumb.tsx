import { useMemo } from "react";
import { useLocation, useNavigate } from "react-router";
import { ChevronRight } from "lucide-react";
import { getCurrentUser } from "../../utils/auth";
import { shellSpaces, spaceForPath } from "../../config/shellNav";

/**
 * The "where you are" directory line in the top bar: workspace / space /
 * page. Each segment is clickable; the space segment carries its identity
 * colour dot so it reads at a glance, the same way the rail does.
 */
export default function Breadcrumb() {
  const location = useLocation();
  const navigate = useNavigate();
  const user = getCurrentUser();

  const trail = useMemo(() => {
    const spaces = shellSpaces(user);
    const space = spaceForPath(spaces, location.pathname);
    const firstPath = space.sections.flatMap((s) => s.items)[0]?.path ?? "/dashboard";
    const page =
      spaces
        .flatMap((s) => s.sections.flatMap((sec) => sec.items))
        .find((it) => it.path === location.pathname)?.label ?? null;
    return { space, page, firstPath };
  }, [location.pathname, user]);

  const sep = <ChevronRight className="w-3.5 h-3.5 text-muted-foreground/40 shrink-0" />;
  const seg = "shrink-0 rounded px-1 -mx-1 hover:text-foreground hover:bg-black/[0.03] dark:hover:bg-white/[0.05] transition-colors";

  return (
    <nav className="flex items-center gap-1.5 min-w-0 text-label">
      <button onClick={() => navigate("/dashboard")} className={`flex items-center gap-1.5 ${seg}`} title="Home">
        <span className="w-[18px] h-[18px] rounded-md bg-primary text-primary-foreground text-overline font-bold flex items-center justify-center shrink-0">A</span>
        <span className="text-muted-foreground hidden sm:inline">Global-ERP</span>
      </button>
      {sep}
      <button
        onClick={() => navigate(trail.firstPath)}
        className={`flex items-center gap-1.5 ${seg} ${trail.page ? "text-muted-foreground" : "text-foreground font-semibold"}`}
      >
        <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: trail.space.color }} />
        {trail.space.label}
      </button>
      {trail.page && (
        <>
          {sep}
          <span className="text-foreground font-semibold truncate">{trail.page}</span>
        </>
      )}
    </nav>
  );
}
