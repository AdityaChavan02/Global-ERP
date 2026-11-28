import { Clock, Fingerprint, IndianRupee, UserRound, Users, BarChart3, CheckCircle2, Inbox, type LucideIcon } from "lucide-react";
import { CurrentUser } from "../../../utils/auth";
import { DIRECTOR_ITEMS, HR_MANAGEMENT_GROUPS, MY_HR_ITEMS, NavItem, isDirectorUser, visibleItems } from "../../../config/navigationConfig";

export interface HubSection { label?: string; items: NavItem[] }
/** One icon in the phone's bottom bar. With `sections` it opens a screen of cards; otherwise it opens that page. */
export interface Tab { id: string; label: string; Icon: LucideIcon; to: string; sections?: HubSection[]; account?: boolean }

// Phone Punch is not a card here: it has its own bottom-bar icon and the large button on this screen.
const TIME = ["my-attendance", "my-leave", "my-holidays", "my-late-stay"];

const SHOWN_ELSEWHERE = ["my-punch", "my-inbox"];
const PAY = ["my-salary-payslips", "my-reimbursement"];

export function tabsFor(user: CurrentUser | null): Tab[] {
  const mine = visibleItems(MY_HR_ITEMS, user);
  const pick = (ids: string[]) => ids.map((id) => mine.find((i) => i.id === id)).filter(Boolean) as NavItem[];
  const rest = mine.filter((i) => !TIME.includes(i.id) && !PAY.includes(i.id) && !SHOWN_ELSEWHERE.includes(i.id));
  const hub = (id: string, label: string, Icon: LucideIcon, sections: HubSection[], account?: boolean): Tab => ({ id, label, Icon, to: `/menu/${id}`, sections, account });

  if (isDirectorUser(user)) {
    const dir = visibleItems(DIRECTOR_ITEMS, user);
    const people = dir.find((d) => d.id === "dir-people");
    return [
      { id: "insights", label: "Insights", Icon: BarChart3, to: "/hrms/insights" },
      hub("people", "People", Users, [{ items: people ? [{ ...people, label: "Overview" }, ...(people.children ?? [])] : [] }]),
      { id: "decisions", label: "Decisions", Icon: CheckCircle2, to: "/decisions" },
      { id: "inbox", label: "Inbox", Icon: Inbox, to: "/inbox" },
      hub("me", "Me", UserRound, [{ label: "My records", items: mine.filter((i) => i.id !== "my-inbox") }], true),
    ];
  }

  const groups = HR_MANAGEMENT_GROUPS.map((g) => ({ label: g.label || "Everyday", items: visibleItems(g.items, user) })).filter((g) => g.items.length > 0);
  return [
    ...(groups.length ? [hub("hr", "HR", Users, groups)] : []),
    hub("time", "My time", Clock, [{ items: pick(TIME) }]),
    { id: "punch", label: "Punch", Icon: Fingerprint, to: "/hrms/my-punch" },
    hub("pay", "Pay", IndianRupee, [{ items: pick(PAY) }]),
    hub("me", "Me", UserRound, [{ items: rest }], true),
  ];
}

/** The bottom-bar icon a page belongs to, so it stays highlighted while the person is inside it. */
export function tabForPath(tabs: Tab[], path: string): Tab | undefined {
  return (
    tabs.find((t) => t.to === path) ??
    tabs.find((t) => t.sections?.some((s) => s.items.some((i) => path === i.path || path.startsWith(i.path + "/"))))
  );
}

/** The heading of a page on a phone. */
export function titleForPath(tabs: Tab[], path: string): string {
  const items = tabs.flatMap((t) => t.sections?.flatMap((s) => s.items) ?? []);
  const item = items.find((i) => path === i.path) ?? items.find((i) => path.startsWith(i.path + "/"));
  const tab = tabs.find((t) => t.to === path);
  return tab?.label ?? item?.label ?? (path === "/inbox" ? "Inbox" : path === "/settings" ? "Settings" : "");
}
