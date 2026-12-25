import { Clock, Fingerprint, UserRound, Users, BarChart3, CheckCircle2, Inbox, MessageSquare, ListChecks, type LucideIcon } from "lucide-react";
import { CurrentUser, canChat, hasArea } from "../../../utils/auth";
import { DIRECTOR_ITEMS, HR_MANAGEMENT_GROUPS, MY_HR_ITEMS, TRAINING_ITEMS, NavItem, isDirectorUser, myHrSections, visibleItems } from "../../../config/navigationConfig";

export interface HubSection { label?: string; icon?: NavItem["icon"]; items: NavItem[] }
/** One icon in the phone's bottom bar. With `sections` it opens a screen of cards; otherwise it opens that page. */
export interface Tab { id: string; label: string; Icon: LucideIcon; to: string; sections?: HubSection[]; account?: boolean }

// Phone Punch is not a card here: it is the large button on this screen, for those who have it.
const TIME = ["my-attendance", "my-leave", "my-holidays", "my-late-stay", "my-arrear"];

export function tabsFor(user: CurrentUser | null): Tab[] {
  const mine = visibleItems(MY_HR_ITEMS, user);
  const pick = (ids: string[]) => ids.map((id) => mine.find((i) => i.id === id)).filter(Boolean) as NavItem[];
  // Everything personal that is not about time sits under My HR, in a few cards.
  const personal = myHrSections(user)
    .filter((g) => g.id !== "time")
    .map((g) => ({ label: g.label, icon: g.items[0].icon, items: g.items }));
  const hub = (id: string, label: string, Icon: LucideIcon, sections: HubSection[], account?: boolean): Tab => ({ id, label, Icon, to: `/menu/${id}`, sections, account });
  // One tap to punch, only for the people an administrator has switched on.
  const punch: Tab[] = user?.phonePunch ? [{ id: "punch", label: "Punch", Icon: Fingerprint, to: "/hrms/my-punch" }] : [];

  // The chat icon opens the conversation itself.
  const chat: Tab[] = canChat(user) ? [{ id: "chat", label: "Chat", Icon: MessageSquare, to: "/chat" }] : [];

  // Tasks: the board for management and managers, and for everyone else the list of what is tagged to them.
  const tasks: Tab[] = hasArea(user, "mgmt_tasks") ? [{ id: "tasks", label: "Tasks", Icon: ListChecks, to: "/hrms/my-mgmt-tasks" }] : [];

  const training = visibleItems(TRAINING_ITEMS, user);
  const trainingSection: HubSection[] = training.length ? [{ label: "Training", icon: training[0].icon, items: training }] : [];

  if (isDirectorUser(user)) {
    const dir = visibleItems(DIRECTOR_ITEMS, user);
    const people = dir.find((d) => d.id === "dir-people");
    return [
      { id: "insights", label: "Insights", Icon: BarChart3, to: "/hrms/insights" },
      hub("people", "People", Users, [{ items: people ? [{ ...people, label: "Overview" }, ...(people.children ?? [])] : [] }, ...trainingSection]),
      { id: "decisions", label: "Decisions", Icon: CheckCircle2, to: "/decisions" },
      ...tasks,
      ...chat,
      { id: "inbox", label: "Inbox", Icon: Inbox, to: "/inbox" },
      ...punch,
      // No personal HR pages: only their account (settings, theme, sign out).
      hub("me", "Account", UserRound, [], true),
    ];
  }

  const groups = HR_MANAGEMENT_GROUPS.map((g) => ({ label: g.label || "Everyday", icon: g.icon, items: visibleItems(g.items, user) })).filter((g) => g.items.length > 0);
  groups.push(...(trainingSection as typeof groups));
  return [
    ...(groups.length ? [hub("hr", "HR", Users, groups)] : []),
    hub("time", "My time", Clock, [{ items: pick(TIME) }]),
    ...tasks,
    ...punch,
    ...chat,
    hub("me", "My HR", UserRound, personal, true),
  ];
}

/** The bottom-bar icon a page belongs to, so it stays highlighted while the person is inside it. A page that is listed
 *  under the profile icon as well as somewhere more specific belongs to the specific one. */
export function tabForPath(tabs: Tab[], path: string): Tab | undefined {
  const holds = (t: Tab) => !!t.sections?.some((s) => s.items.some((i) => path === i.path || path.startsWith(i.path + "/")));
  return tabs.find((t) => t.to === path) ?? tabs.find((t) => !t.account && holds(t)) ?? tabs.find(holds);
}

/** Pages reached from inside another page, so no menu card names them. */
const OTHER_TITLES: Record<string, string> = {
  "/inbox": "Inbox", "/settings": "Settings", "/chat": "Chat", "/audit": "Audit Log", "/hrms/attendance": "Attendance", "/hrms/attendance/biometric": "Biometric devices",
  "/hrms/offer-letters": "Offer Letters", "/hrms/performance": "Performance", "/hrms/reports": "HR Reports", "/hrms/company-settings": "Company Settings",
  "/hrms/access": "Access", "/hrms/insights": "Insights", "/hrms/asset-register": "Assets", "/hrms/my-salary": "Salary and Payslips", "/hrms/my-payslips": "Salary and Payslips", "/hrms/salary-payslips": "Salary and Payslips",
};

/** The heading of a page on a phone. */
export function titleForPath(tabs: Tab[], path: string): string {
  const items = tabs.flatMap((t) => t.sections?.flatMap((s) => s.items) ?? []);
  const item = items.find((i) => path === i.path) ?? items.find((i) => path.startsWith(i.path + "/"));
  const tab = tabs.find((t) => t.to === path);
  const exact = items.find((i) => i.path === path);
  return tab?.label ?? exact?.label ?? OTHER_TITLES[path] ?? item?.label ?? "";
}
