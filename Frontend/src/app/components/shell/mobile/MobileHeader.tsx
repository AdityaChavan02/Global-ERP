import { useEffect, useState } from "react";
import { LanguageSwitch } from "../../../i18n/LanguageSwitch";
import { useLocation, useNavigate } from "react-router";
import { ChevronLeft, Bell } from "lucide-react";
import { hrmsApi } from "../../../services/hrmsApi";

import { APP_NAME } from "../../../config/brand";
import { getCurrentUser } from "../../../utils/auth";
import { Avatar } from "../../ui/avatar";

import { tabForPath, tabsFor, titleForPath } from "./hubs";

/** Phone top bar: back, where you are, notifications, your own profile. */
export default function MobileHeader() {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const group = new URLSearchParams(search).get("group");
  const user = getCurrentUser();
  const tabs = tabsFor(user);
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    hrmsApi.unreadCount().then((r) => setUnread(r.count ?? 0)).catch(() => setUnread(0));
  }, [pathname]);

  // An opened HR group is one step inside its tab, so it has a Back button and its own heading.
  const isTabRoot = !group && tabs.some((t) => t.to === pathname);
  // Back goes to the previous screen; opened directly (a notification, a link), it goes to the cards the page lives in.
  const back = () => {
    // A role, record or group opened inside a page closes first; the history step would only bounce back to it.
    const p = new URLSearchParams(search);
    if (p.has("role") || p.has("c")) { p.delete("role"); p.delete("c"); navigate({ pathname, search: p.toString() }, { replace: true }); return; }
    if (window.history.state?.idx > 0) navigate(-1);
    else navigate(tabForPath(tabs, pathname)?.to ?? tabs[0].to, { replace: true });
  };
  return (
    <header className="flex h-14 shrink-0 items-center gap-1 border-b border-border bg-card px-2" style={{ paddingTop: "env(safe-area-inset-top)" }}>
      {isTabRoot ? <span className="w-2" /> : (
        <button type="button" onClick={back} aria-label="Back" className="flex h-11 w-11 items-center justify-center rounded-full text-foreground active:bg-accent">
          <ChevronLeft className="h-6 w-6" aria-hidden />
        </button>
      )}
      <h1 className="line-clamp-2 min-w-0 flex-1 text-section font-semibold leading-tight text-foreground">{group || titleForPath(tabs, pathname) || APP_NAME}</h1>
      <LanguageSwitch className="shrink-0" />
      {/* On a phone the bell opens the notifications screen itself, not a pop-up. */}
      <button type="button" aria-label={unread ? `${unread} new notifications` : "Notifications"} onClick={() => navigate("/inbox")} className="relative flex h-11 w-11 items-center justify-center rounded-full text-foreground active:bg-accent">
        <Bell className="h-5 w-5" aria-hidden />
        {unread > 0 && <span className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full bg-warn" />}
      </button>
      {user?.employee_id && (
        <button type="button" aria-label="My profile" onClick={() => navigate({ search: `?empProfile=${encodeURIComponent(user.employee_id!)}` })} className="flex h-11 w-11 items-center justify-center rounded-full active:bg-accent">
          <Avatar name={user.name ?? "Me"} photo={user.photo} size={30} />
        </button>
      )}
    </header>
  );
}
