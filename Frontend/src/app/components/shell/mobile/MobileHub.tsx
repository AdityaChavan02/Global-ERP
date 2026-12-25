import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router";
import { LogOut, Settings, Fingerprint, ChevronRight } from "lucide-react";
import { getCurrentUser, getUserInitials, logout } from "../../../utils/auth";
import { landingPath } from "../../../config/landing";
import ThemeToggle from "../../../../theme/ThemeToggle";
import { tabsFor } from "./hubs";
import NotificationSwitch, { AppLockSwitch } from "./NotificationSwitch";
import { useIsMobile } from "../../ui/use-mobile";

/** The screen behind a bottom-bar icon: everything inside it as small cards. */
export default function MobileHub() {
  const { hubId } = useParams();
  const navigate = useNavigate();
  const user = getCurrentUser();
  const [params] = useSearchParams();
  const phone = useIsMobile();
  const tab = tabsFor(user).find((t) => t.id === hubId && t.sections);
  if (!tab) return <Navigate to={landingPath(user, false)} replace />;

  const filled = tab.sections!.filter((s) => s.items.length > 0);
  // Many pages: first one card per heading, then that heading's pages. The address remembers which, so Back works.
  // A computer has the room to show every heading and its pages at once.
  const wide = !phone;
  const grouped = !wide && (tab.id === "hr" || tab.id === "me") && filled.length > 1;
  const opened = grouped ? filled.find((s) => s.label === params.get("group")) : undefined;
  const shown = grouped ? (opened ? [opened] : []) : filled;

  const row = "flex min-h-14 w-full items-center gap-3 rounded-xl border border-border bg-card px-4 text-left text-body text-foreground active:bg-accent";
  return (
    <div className={wide ? "mx-auto max-w-5xl space-y-6 px-8 py-8" : "mx-auto max-w-xl space-y-5 px-4 py-4"}>
      {tab.account && !opened && (
        <button type="button" disabled={!user?.employee_id} onClick={() => navigate({ search: `?empProfile=${encodeURIComponent(user!.employee_id!)}` })} className="flex w-full items-center gap-3 text-left active:opacity-70">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary text-body font-semibold text-primary-foreground">{getUserInitials(user?.name)}</div>
          <div className="min-w-0">
            <div className="truncate text-section font-semibold text-foreground">{user?.name ?? "My account"}</div>
            <div className="truncate text-body text-muted-foreground">{user?.employee_id ? "View and edit my profile" : user?.email}</div>
          </div>
          {user?.employee_id && <ChevronRight className="ml-auto h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />}
        </button>
      )}
      {tab.id === "time" && user?.phonePunch && (
        <Link to="/hrms/my-punch" className="flex min-h-20 items-center gap-4 rounded-2xl bg-primary px-5 !text-white active:opacity-90">
          <Fingerprint className="h-9 w-9 shrink-0" aria-hidden />
          <span className="flex-1">
            <span className="block text-section font-semibold !text-white">Punch in or out</span>
            <span className="block text-body opacity-80 !text-white">{new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}</span>
          </span>
          <ChevronRight className="h-5 w-5" aria-hidden />
        </Link>
      )}
      {tab.id === "time" && <NotificationSwitch />}
      {tab.account && !opened && <NotificationSwitch />}
      {tab.account && !opened && <AppLockSwitch />}
      {grouped && !opened && (
        <div className="grid grid-cols-2 gap-3">
          {filled.map((section, i) => {
            const GroupIcon = section.icon ?? section.items[0].icon;
            return (
              <Link key={section.label} to={`/menu/${tab.id}?group=${encodeURIComponent(section.label!)}`} className="m-group" style={{ animationDelay: `${i * 45}ms` }}>
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/10 text-primary"><GroupIcon className="h-6 w-6" aria-hidden /></span>
                <span className="mt-3 block text-body font-semibold leading-tight text-foreground">{section.label}</span>
                <span className="block text-caption text-muted-foreground">{section.items.length} {section.items.length === 1 ? "page" : "pages"}</span>
              </Link>
            );
          })}
        </div>
      )}
      {shown.map((section, i) => (
        <section key={section.label ?? i}>
          {section.label && !opened && <h2 className="mb-2 text-body font-semibold text-muted-foreground">{section.label}</h2>}
          <div className={wide ? "grid grid-cols-[repeat(auto-fill,minmax(148px,1fr))] gap-3" : "grid grid-cols-[repeat(auto-fill,minmax(96px,1fr))] gap-2.5"}>
            {section.items.map((item, j) => (
              <Link key={item.id} to={item.path} className={wide ? "flex min-h-28 flex-col items-center gap-2 rounded-card border border-border bg-card px-3 py-4 text-center text-body text-foreground transition-colors hover:border-primary hover:bg-muted" : "m-tile"} style={{ animationDelay: `${Math.min(j, 11) * 25}ms` }}>
                {/* Fixed icon and label boxes, so icons and text line up across every card in a row. */}
                <span className="flex h-8 w-full items-center justify-center text-primary"><item.icon className="h-7 w-7" aria-hidden /></span>
                <span className="m-tile-label">{item.label}</span>
              </Link>
            ))}
          </div>
        </section>
      ))}
      {tab.account && !opened && (
        <div className="space-y-2">
          <div className={`${row} justify-between`}><span>Light or dark screen</span><ThemeToggle /></div>
          <Link to="/settings" className={row}><Settings className="h-5 w-5 text-muted-foreground" aria-hidden />Settings</Link>
          <button type="button" className={`${row} text-destructive`} onClick={() => logout(navigate)}><LogOut className="h-5 w-5" aria-hidden />Sign out</button>
        </div>
      )}
    </div>
  );
}
