import { useMemo, useState } from "react";
import { NavLink, useLocation } from "react-router";
import { Home, Fingerprint, CalendarCheck, CalendarDays, Menu, X, BarChart3, Users, CheckCircle2, Inbox, LayoutDashboard, UserCircle } from "lucide-react";
import { getCurrentUser, hasArea } from "../../utils/auth";
import { isDirectorUser } from "../../config/navigationConfig";
import { shellSpaces } from "../../config/shellNav";

type Tab = { to: string; label: string; Icon: typeof Home };

/** The phone's bottom bar, chosen by role. Same access rules as the desktop: it only links to screens the person may open. */
function tabsFor(user: ReturnType<typeof getCurrentUser>): Tab[] {
  if (isDirectorUser(user)) {
    return [
      { to: "/hrms/insights", label: "Insights", Icon: BarChart3 },
      { to: "/hrms/dashboard", label: "People", Icon: Users },
      { to: "/decisions", label: "Decisions", Icon: CheckCircle2 },
      { to: "/inbox", label: "Inbox", Icon: Inbox },
    ];
  }
  if (hasArea(user, "dashboard")) {
    return [
      { to: "/hrms/dashboard", label: "Dashboard", Icon: LayoutDashboard },
      { to: hasArea(user, "attendance") ? "/hrms/attendance/compliance" : "/hrms/my-attendance", label: "Attendance", Icon: CalendarCheck },
      { to: hasArea(user, "leave") ? "/hrms/leave" : "/hrms/my-leave", label: "Leave", Icon: CalendarDays },
      { to: "/hrms/my-dashboard", label: "My HR", Icon: UserCircle },
    ];
  }
  return [
    { to: "/hrms/my-dashboard", label: "Home", Icon: Home },
    { to: "/hrms/my-punch", label: "Punch", Icon: Fingerprint },
    { to: "/hrms/my-attendance", label: "Attendance", Icon: CalendarCheck },
    { to: "/hrms/my-leave", label: "Leave", Icon: CalendarDays },
  ];
}

export default function MobileNav() {
  const user = getCurrentUser();
  const location = useLocation();
  const [more, setMore] = useState(false);
  const tabs = useMemo(() => tabsFor(user), [user]);
  const spaces = useMemo(() => shellSpaces(user), [user]);
  const cls = (active: boolean) => `flex flex-1 flex-col items-center justify-center gap-0.5 py-1.5 text-[11px] ${active ? "text-primary font-semibold" : "text-muted-foreground"}`;

  return (
    <>
      <nav aria-label="Main" className="md:hidden fixed bottom-0 inset-x-0 z-[150] flex border-t border-border bg-card" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
        {tabs.map(({ to, label, Icon }) => (
          <NavLink key={to} to={to} className={({ isActive }) => cls(isActive || location.pathname === to)} onClick={() => setMore(false)}>
            <Icon className="h-5 w-5" aria-hidden />{label}
          </NavLink>
        ))}
        <button type="button" className={cls(more)} onClick={() => setMore((v) => !v)} aria-expanded={more}>
          {more ? <X className="h-5 w-5" aria-hidden /> : <Menu className="h-5 w-5" aria-hidden />}More
        </button>
      </nav>
      {more && (
        <div className="md:hidden fixed inset-0 z-[140]" onClick={() => setMore(false)}>
          <div className="absolute inset-0 bg-black/40" />
          <div className="absolute inset-x-0 bottom-0 max-h-[75vh] overflow-y-auto rounded-t-2xl bg-card border-t border-border pb-24 pt-3" onClick={(e) => e.stopPropagation()}>
            {spaces.map((space) => (
              <div key={space.id} className="px-4 pb-3">
                <div className="text-overline text-muted-foreground py-1.5">{space.label}</div>
                {space.sections.map((sec, i) => (
                  <div key={i}>
                    {sec.label && <div className="text-caption text-muted-foreground pt-2 pb-1">{sec.label}</div>}
                    <ul>
                      {sec.items.flatMap((it) => [it, ...(it.children ?? [])]).map((it) => (
                        <li key={it.id}>
                          <NavLink to={it.path} onClick={() => setMore(false)} className={({ isActive }) => `flex items-center gap-3 rounded-field px-2 py-3 text-body ${isActive ? "bg-accent text-primary" : "text-foreground"}`}>
                            <it.icon className="h-4 w-4 text-muted-foreground" aria-hidden />{it.label}
                          </NavLink>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
