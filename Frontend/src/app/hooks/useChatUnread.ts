import { useEffect, useState } from "react";
import { useLocation } from "react-router";
import { canChat, getCurrentUser } from "../utils/auth";

/** How many chat messages the person has not seen. Asks the cheap "anything new?" first; counts only when it moved. */
export function useChatUnread(wanted = true): number {
  const [unread, setUnread] = useState(0);
  const onChat = useLocation().pathname === "/chat";
  useEffect(() => {
    if (!wanted || !canChat(getCurrentUser()) || onChat) { setUnread(0); return; }
    let alive = true;
    let seen: number | null = null;
    const get = async <T,>(url: string): Promise<T | null> => {
      try { const r = await fetch(`/api${url}`, { credentials: "same-origin" }); return r.ok ? ((await r.json()) as T) : null; } catch { return null; }
    };
    const check = async () => {
      if (document.hidden) return;
      const s = await get<{ stamp: number }>("/team-chat/stamp");
      if (!s || s.stamp === seen) return;
      const state = await get<{ unread: number }>("/team-chat/state");
      if (alive && state) { seen = s.stamp; setUnread(state.unread); }
    };
    void check();
    const timer = window.setInterval(check, 10_000);
    return () => { alive = false; window.clearInterval(timer); };
  }, [onChat, wanted]);
  return unread;
}

export const unreadLabel = (n: number) => (n > 9 ? "9+" : String(n));
