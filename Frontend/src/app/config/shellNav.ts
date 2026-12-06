import {
  HomeIcon,
  WorkIcon,
  FinanceIcon,
  HrIcon,
  PersonalIcon,
  AssetsIcon,
  type RailIcon,
} from "../components/shell/RailIcons";
import { CurrentUser, canChat } from "../utils/auth";
import { MessageSquare } from "lucide-react";
import { ChatIcon } from "../components/shell/RailIcons";
import {
  DEPARTMENT_ITEMS,
  FINANCE_ITEMS,
  HR_MANAGEMENT_GROUPS,
  myHrSections,
  DIRECTOR_ITEMS,
  isDirectorUser,
  visibleItems,
  NavItem,
} from "./navigationConfig";

/**
 * The far-left rail is a set of "spaces". Each space owns a slab of the
 * existing navigation config and renders it in the panel beside the rail.
 * This is the ClickUp / Linear shell shape: a permanent thin icon rail, and
 * one contextual panel that swaps with the active space (and collapses away
 * for a full-width main area).
 */

export interface ShellSection {
  label?: string;
  icon?: NavItem["icon"];
  items: NavItem[];
}

/** Per-space tile colour (white glyph on this, ClickUp-style). Fixed hex,
 *  not theme-swapped - the rail is always dark and these read as identity.
 *  Bright/saturated so they pop against the near-black rail. */
export const SPACE_COLORS: Record<string, string> = {
  home: "#64748b",
  department: "#3b82f6",
  finance: "#0fcfbb",
  hr: "#ffb020",
  personal: "#7c83ff",
};

export interface ShellSpace {
  id: string;
  label: string;
  Icon: RailIcon;
  color: string;
  /** does this route live in this space? drives auto-selection on navigation */
  match: (path: string) => boolean;
  sections: ShellSection[];
}

const startsWithAny = (path: string, prefixes: string[]) => prefixes.some((p) => path === p || path.startsWith(p + "/") || path.startsWith(p));

// Assets has its own button on the rail, under HR, so it is left out of the panel lists. The phone menus still use the lists.
const ASSETS_PATH = "/hrms/asset-register";
const withoutAssets = (items: NavItem[]) => items.filter((i) => i.path !== ASSETS_PATH);
const assetsSpace = (item: NavItem): ShellSpace => ({ id: "assets", label: "Assets", Icon: AssetsIcon, color: SPACE_COLORS.hr, match: (p) => p.startsWith(ASSETS_PATH), sections: [{ items: [item] }] });

export function shellSpaces(user: CurrentUser | null): ShellSpace[] {
  const department = visibleItems(DEPARTMENT_ITEMS, user);
  const finance = visibleItems(FINANCE_ITEMS, user);
  const hrGroups = HR_MANAGEMENT_GROUPS
    .map((g) => ({ label: g.label || undefined, icon: g.icon, items: withoutAssets(visibleItems(g.items, user)) }))
    .filter((g) => g.items.length > 0);
  // My HR as drop-downs, each with the icon of its first page.
  const personal: ShellSection[] = myHrSections(user).map((g) => ({ label: g.label, icon: g.items[0].icon, items: g.items }));

  const spaces: ShellSpace[] = [];
  // Chat sits at the top for those who have it.
  const chat: ShellSpace[] = canChat(user)
    ? [{ id: "chat", label: "Chat", Icon: ChatIcon, color: SPACE_COLORS.home, match: (p) => p === "/chat", sections: [{ items: [{ id: "chat", label: "Chat", path: "/chat", icon: MessageSquare, visible: () => true }] }] }]
    : [];
  spaces.push(...chat);

  // Directors and senior management get one short space (Insights, People, Decisions, Reports, Inbox): they keep no
  // fixed hours, so there are no personal HR pages for them - they look after other people's.
  if (isDirectorUser(user)) {
    spaces.push({
      id: "director",

      label: "HR",
      Icon: HomeIcon,
      color: SPACE_COLORS.home,
      match: (p) => p !== "/chat" && !p.startsWith(ASSETS_PATH),
      sections: [{ items: withoutAssets(visibleItems(DIRECTOR_ITEMS, user)) }],
    });
    const owned = visibleItems(DIRECTOR_ITEMS, user).find((i) => i.path === ASSETS_PATH);
    if (owned) spaces.push(assetsSpace(owned));
    return spaces;
  }

  if (department.length > 0) {
    spaces.push({
      id: "department",
      label: "Work",
      Icon: WorkIcon,
      color: SPACE_COLORS.department,
      match: (p) =>
        startsWithAny(p, [
          "/admin-dashboard", "/export-dashboard", "/procurement-dashboard", "/pmg-dashboard",
          "/pmg-projects", "/pmg/", "/mechanical-dashboard",
          "/delivery-head-dashboard",
        ]),
      sections: [{ items: department }],
    });
  }

  if (finance.length > 0) {
    spaces.push({
      id: "finance",
      label: "Finance",
      Icon: FinanceIcon,
      color: SPACE_COLORS.finance,
      match: (p) => p.startsWith("/finance/"),
      sections: [{ items: finance }],
    });
  }

  if (hrGroups.length > 0) {
    spaces.push({
      id: "hr",
      label: "HR",
      Icon: HrIcon,
      color: SPACE_COLORS.hr,
      // "salary-payslips" is the employee's own page (My HR space) even
      // though it is not under the /hrms/my- prefix.
      match: (p) =>
        p.startsWith("/hrms/") &&
        !p.startsWith("/hrms/my-") &&
        !p.startsWith(ASSETS_PATH) &&
        !p.startsWith("/hrms/salary-payslips"),
      sections: hrGroups,
    });
  }

  const assets = HR_MANAGEMENT_GROUPS.flatMap((g) => visibleItems(g.items, user)).find((i) => i.path === ASSETS_PATH);
  if (assets) spaces.push(assetsSpace(assets));

  spaces.push({
    id: "personal",
    label: "My HR",
    Icon: PersonalIcon,
    color: SPACE_COLORS.personal,
    match: (p) => startsWithAny(p, ["/hrms/my-", "/hrms/salary-payslips"]),
    sections: personal,
  });

  return spaces;
}

/** The space that owns the current route, or the first space. */
export function spaceForPath(spaces: ShellSpace[], path: string): ShellSpace {
  return spaces.find((s) => s.match(path)) ?? spaces.find((s) => s.id !== "chat") ?? spaces[0];
}
