import { Link, Navigate, useNavigate, useParams } from "react-router";
import { LogOut, Settings, Fingerprint, ChevronRight } from "lucide-react";
import { getCurrentUser, getUserInitials, logout } from "../../../utils/auth";
import { landingPath } from "../../../config/landing";
import ThemeToggle from "../../../../theme/ThemeToggle";
import { tabsFor } from "./hubs";
import NotificationSwitch from "./NotificationSwitch";

/** The screen behind a bottom-bar icon: everything inside it as small cards. */
export default function MobileHub() {
  const { hubId } = useParams();
  const navigate = useNavigate();
  const user = getCurrentUser();
  const tab = tabsFor(user).find((t) => t.id === hubId && t.sections);
  if (!tab) return <Navigate to={landingPath(user, false)} replace />;

  const row = "flex min-h-14 w-full items-center gap-3 rounded-xl border border-border bg-card px-4 text-left text-[15px] text-foreground active:bg-accent";
  return (
    <div className="mx-auto max-w-xl space-y-5 px-4 py-4">
      {tab.account && (
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary text-base font-semibold text-primary-foreground">{getUserInitials(user?.name)}</div>
          <div className="min-w-0">
            <div className="truncate text-lg font-semibold text-foreground">{user?.name ?? "My account"}</div>
            <div className="truncate text-sm text-muted-foreground">{user?.email}</div>
          </div>
        </div>
      )}
      {tab.id === "time" && (
        <Link to="/hrms/my-punch" className="flex min-h-20 items-center gap-4 rounded-2xl bg-primary px-5 text-primary-foreground active:opacity-90">
          <Fingerprint className="h-9 w-9 shrink-0" aria-hidden />
          <span className="flex-1">
            <span className="block text-lg font-semibold">Punch in or out</span>
            <span className="block text-sm opacity-80">{new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}</span>
          </span>
          <ChevronRight className="h-5 w-5" aria-hidden />
        </Link>
      )}
      {tab.id === "time" && <NotificationSwitch />}
      {tab.account && <NotificationSwitch always />}
      {tab.sections!.filter((s) => s.items.length > 0).map((section, i) => (
        <section key={section.label ?? i}>
          {section.label && <h2 className="mb-2 text-sm font-semibold text-muted-foreground">{section.label}</h2>}
          <div className="grid grid-cols-[repeat(auto-fill,minmax(96px,1fr))] gap-2.5">
            {section.items.map((item) => (
              <Link key={item.id} to={item.path} className="m-tile">
                {/* Fixed icon and label boxes, so icons and text line up across every card in a row. */}
                <span className="flex h-8 w-full items-center justify-center text-primary"><item.icon className="h-7 w-7" aria-hidden /></span>
                <span className="m-tile-label">{item.label}</span>
              </Link>
            ))}
          </div>
        </section>
      ))}
      {tab.account && (
        <div className="space-y-2">
          <div className={`${row} justify-between`}><span>Light or dark screen</span><ThemeToggle /></div>
          <Link to="/settings" className={row}><Settings className="h-5 w-5 text-muted-foreground" aria-hidden />Settings</Link>
          <button type="button" className={`${row} text-destructive`} onClick={() => logout(navigate)}><LogOut className="h-5 w-5" aria-hidden />Sign out</button>
        </div>
      )}
    </div>
  );
}
