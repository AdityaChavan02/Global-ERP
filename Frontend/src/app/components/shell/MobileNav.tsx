import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router";
import { getCurrentUser } from "../../utils/auth";
import { tabForPath, tabsFor } from "./mobile/hubs";
import { unreadLabel, useChatUnread } from "../../hooks/useChatUnread";

/** The bar draws in while the person scrolls or touches the page, and pops back out a moment after they stop. */
function useDrawnIn(): boolean {
  const [drawnIn, setDrawnIn] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const rest = () => { clearTimeout(timer); timer = setTimeout(() => setDrawnIn(false), 650); };
    const act = (e: Event) => {
      if ((e.target as Element | null)?.closest?.(".m-bar")) return; // tapping the bar itself never shrinks it
      setDrawnIn(true);
      rest();
    };
    // Capture phase: the page scrolls inside its own container, and scroll events do not bubble.
    window.addEventListener("scroll", act, { capture: true, passive: true });
    window.addEventListener("pointerdown", act, { passive: true });
    return () => {
      clearTimeout(timer);
      window.removeEventListener("scroll", act, { capture: true });
      window.removeEventListener("pointerdown", act);
    };
  }, []);
  return drawnIn;
}

/** The phone's bottom bar: icons only. Each opens its own screen of cards; the same access rules as the desktop menu apply. */
export default function MobileNav() {
  const { pathname } = useLocation();
  const tabs = tabsFor(getCurrentUser());
  const current = tabForPath(tabs, pathname)?.id;
  const drawnIn = useDrawnIn();
  const unread = useChatUnread();
  return (
    <nav aria-label="Main" data-drawn-in={drawnIn} className="m-bar fixed bottom-0 inset-x-0 z-[150] flex border-t border-border bg-card">
      {tabs.map(({ id, to, label, Icon }) => (
        <Link key={id} to={to} aria-label={label} title={label} aria-current={current === id ? "page" : undefined}
          className={`relative flex h-14 flex-1 items-center justify-center ${current === id ? "text-primary" : "text-muted-foreground"}`}>
          <Icon className="h-6 w-6" aria-hidden />
          {id === "chat" && unread > 0 && <span aria-label={`${unread} unread`} className="absolute left-1/2 top-1.5 ml-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-crit px-1 text-caption font-bold text-white">{unreadLabel(unread)}</span>}
        </Link>
      ))}
    </nav>
  );
}
