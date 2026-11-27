import {
  HomeIcon,
  WorkIcon,
  FinanceIcon,
  HrIcon,
  PersonalIcon,
  type RailIcon,
} from "../components/shell/RailIcons";
import { CurrentUser } from "../utils/auth";
import {
  OVERVIEW_ITEMS,
  DEPARTMENT_ITEMS,
  FINANCE_ITEMS,
  HR_MANAGEMENT_GROUPS,
  MY_HR_ITEMS,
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

export function shellSpaces(user: CurrentUser | null): ShellSpace[] {
  const overview = visibleItems(OVERVIEW_ITEMS, user);
  const department = visibleItems(DEPARTMENT_ITEMS, user);
  const finance = visibleItems(FINANCE_ITEMS, user);
  const hrGroups = HR_MANAGEMENT_GROUPS
    .map((g) => ({ label: g.label || undefined, icon: g.icon, items: visibleItems(g.items, user) }))
    .filter((g) => g.items.length > 0);
  const personal = visibleItems(MY_HR_ITEMS, user);

  const spaces: ShellSpace[] = [];

  // The Director gets one short space (Insights, People, Decisions, Reports, Inbox) plus their own HR.
  if (isDirectorUser(user)) {
    spaces.push({
      id: "director",
      label: "Director",
      Icon: HomeIcon,
      color: SPACE_COLORS.home,
      match: (p) => !startsWithAny(p, ["/hrms/my-", "/hrms/salary-payslips"]),
      sections: [{ items: visibleItems(DIRECTOR_ITEMS, user) }],
    });
    spaces.push({
      id: "personal", label: "My HR", Icon: PersonalIcon, color: SPACE_COLORS.personal,
      match: (p) => startsWithAny(p, ["/hrms/my-", "/hrms/salary-payslips"]),
      sections: [{ items: personal }],
    });
    return spaces;
  }

  spaces.push({
    id: "home",
    label: "Home",
    Icon: HomeIcon,
    color: SPACE_COLORS.home,
    match: (p) => startsWithAny(p, ["/dashboard", "/inbox", "/audit", "/chat", "/tasks", "/channels"]),
    sections: [{ items: overview }],
  });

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
        !p.startsWith("/hrms/salary-payslips"),
      sections: hrGroups,
    });
  }

  spaces.push({
    id: "personal",
    label: "My HR",
    Icon: PersonalIcon,
    color: SPACE_COLORS.personal,
    match: (p) => startsWithAny(p, ["/hrms/my-", "/hrms/salary-payslips"]),
    sections: [{ items: personal }],
  });

  return spaces;
}

/** The space that owns the current route, or the first space. */
export function spaceForPath(spaces: ShellSpace[], path: string): ShellSpace {
  return spaces.find((s) => s.match(path)) ?? spaces[0];
}
