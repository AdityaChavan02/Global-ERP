import type { HrmsNotification } from "../services/hrmsApi";

/**
 * Notifications about the same subject (the same record: a salary decision, a requisition, a leave request...) are one
 * thread. The inbox holds only what is unread; reading something moves it to History, and the thread comes back to the
 * inbox only when there is new activity on it.
 */
export interface NotificationThread {
  key: string;
  /** The original (oldest) item shown in the thread. */
  head: HrmsNotification;
  /** Later activity on the same subject, newest first. */
  updates: HrmsNotification[];
  /** Time of the latest activity, for ordering threads. */
  latest: number;
}

export const threadKeyOf = (n: HrmsNotification): string =>
  n.relatedEntityType && n.relatedEntityId ? `${n.relatedEntityType}:${n.relatedEntityId}` : `solo:${n.id}`;

/**
 * mode "inbox": only unread items, grouped by subject. mode "history": only read items, grouped the same way.
 * Threads are ordered by their latest activity, newest first.
 */
export function buildThreads(items: HrmsNotification[], mode: "inbox" | "history"): NotificationThread[] {
  const wanted = items.filter((n) => (mode === "inbox" ? !n.readAt : !!n.readAt));
  const by = new Map<string, HrmsNotification[]>();
  for (const n of wanted) {
    const k = threadKeyOf(n);
    const list = by.get(k);
    if (list) list.push(n); else by.set(k, [n]);
  }
  const threads: NotificationThread[] = [];
  for (const [key, list] of by) {
    const asc = [...list].sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt));
    const [head, ...rest] = asc;
    threads.push({ key, head, updates: rest.reverse(), latest: +new Date(asc[asc.length - 1].createdAt) });
  }
  return threads.sort((a, b) => b.latest - a.latest);
}

export type DayGroup = "Today" | "Yesterday" | "Earlier";
/** Which heading a time falls under, by the calendar day on this device. */
export function dayGroup(time: number | string, now: Date = new Date()): DayGroup {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const at = new Date(time).getTime();
  return at >= start ? "Today" : at >= start - 86_400_000 ? "Yesterday" : "Earlier";
}
