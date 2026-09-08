import {
  HouseIcon,
  BuildingsIcon,
  RulerIcon,
  BankIcon,
  UsersThreeIcon,
  UserCircleIcon,
  type Icon,
} from "@phosphor-icons/react";
import { CurrentUser } from "../utils/auth";
import {
  OVERVIEW_ITEMS,
  DEPARTMENT_ITEMS,
  DESIGN_ITEMS,
  FINANCE_ITEMS,
  HR_MANAGEMENT_GROUPS,
  MY_HR_ITEMS,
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
  items: NavItem[];
}

/** Per-space tile colour (white glyph on this, ClickUp-style). Fixed hex,
 *  not theme-swapped - the rail is always dark and these read as identity. */
export const SPACE_COLORS: Record<string, string> = {
  home: "#4b5563",
  department: "#3b6ef5",
  design: "#a855f7",
  finance: "#14b8a6",
  hr: "#f59e0b",
  personal: "#6366f1",
};

export interface ShellSpace {
  id: string;
  label: string;
  Icon: Icon;
  color: string;
  /** does this route live in this space? drives auto-selection on navigation */
  match: (path: string) => boolean;
  sections: ShellSection[];
}

const startsWithAny = (path: string, prefixes: string[]) => prefixes.some((p) => path === p || path.startsWith(p + "/") || path.startsWith(p));

export function shellSpaces(user: CurrentUser | null): ShellSpace[] {
  const overview = visibleItems(OVERVIEW_ITEMS, user);
  const department = visibleItems(DEPARTMENT_ITEMS, user);
  const design = visibleItems(DESIGN_ITEMS, user);
  const finance = visibleItems(FINANCE_ITEMS, user);
  const hrGroups = HR_MANAGEMENT_GROUPS
    .map((g) => ({ label: g.label || undefined, items: visibleItems(g.items, user) }))
    .filter((g) => g.items.length > 0);
  const personal = visibleItems(MY_HR_ITEMS, user);

  const spaces: ShellSpace[] = [];

  spaces.push({
    id: "home",
    label: "Home",
    Icon: HouseIcon,
    color: SPACE_COLORS.home,
    match: (p) => startsWithAny(p, ["/dashboard", "/inbox", "/audit", "/chat", "/tasks", "/channels"]),
    sections: [{ items: overview }],
  });

  if (department.length > 0 || design.length > 0) {
    spaces.push({
      id: "department",
      label: "Work",
      Icon: BuildingsIcon,
      color: SPACE_COLORS.department,
      match: (p) =>
        startsWithAny(p, [
          "/admin-dashboard", "/export-dashboard", "/procurement-dashboard", "/pmg-dashboard",
          "/pmg-projects", "/structural-dashboard", "/architecture-dashboard", "/mechanical-dashboard",
          "/electrical-dashboard", "/plumbing-dashboard", "/delivery-head-dashboard",
        ]),
      sections: [{ items: [...department, ...design] }],
    });
  }

  if (design.length > 0) {
    spaces.push({
      id: "design",
      label: "Design",
      Icon: RulerIcon,
      color: SPACE_COLORS.design,
      match: (p) => p.startsWith("/design/"),
      sections: [{ items: design }],
    });
  }

  if (finance.length > 0) {
    spaces.push({
      id: "finance",
      label: "Finance",
      Icon: BankIcon,
      color: SPACE_COLORS.finance,
      match: (p) => p.startsWith("/finance/"),
      sections: [{ items: finance }],
    });
  }

  if (hrGroups.length > 0) {
    spaces.push({
      id: "hr",
      label: "HR",
      Icon: UsersThreeIcon,
      color: SPACE_COLORS.hr,
      match: (p) => p.startsWith("/hrms/") && !p.startsWith("/hrms/my-"),
      sections: hrGroups,
    });
  }

  spaces.push({
    id: "personal",
    label: "My HR",
    Icon: UserCircleIcon,
    color: SPACE_COLORS.personal,
    match: (p) => startsWithAny(p, ["/hrms/my-", "/hrms/my-dashboard", "/hrms/my-salary", "/hrms/my-payslips"]),
    sections: [{ items: personal }],
  });

  return spaces;
}

/** The space that owns the current route, or the first space. */
export function spaceForPath(spaces: ShellSpace[], path: string): ShellSpace {
  return spaces.find((s) => s.match(path)) ?? spaces[0];
}
