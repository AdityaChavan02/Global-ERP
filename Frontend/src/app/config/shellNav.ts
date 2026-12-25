import {
  HomeIcon,
  WorkIcon,
  FinanceIcon,
  HrIcon,
  ErpIcon,
  PersonalIcon,
  AssetsIcon,
  TrainingIcon,
  BookIcon,
  SettingsIcon,
  type RailIcon,
} from "../components/shell/RailIcons";
import { CurrentUser, canChat } from "../utils/auth";
import { MessageSquare } from "lucide-react";
import { ChatIcon } from "../components/shell/RailIcons";
import {
  DEPARTMENT_ITEMS,
  FINANCE_ITEMS,
  ERP_ITEMS,
  HR_MANAGEMENT_GROUPS,
  myHrSections,
  DIRECTOR_ITEMS,
  ASSET_ITEMS,
  TRAINING_ITEMS,
  AUDIT_ITEM,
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
  erp: "#f472b6",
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

const SETTINGS_PATHS = ["/hrms/policy", "/hrms/access", "/hrms/contractors", "/hrms/company-settings"];

const startsWithAny = (path: string, prefixes: string[]) => prefixes.some((p) => path === p || path.startsWith(p + "/") || path.startsWith(p));

// Assets has its own button on the rail, under HR, so it is left out of the panel lists. The phone menus still use the lists.
const ASSETS_PATH = "/hrms/asset-register";
const withoutAssets = (items: NavItem[]) => items.filter((i) => i.path !== ASSETS_PATH);
const assetsSpace = (user: CurrentUser | null): ShellSpace => ({ id: "assets", label: "Assets", Icon: AssetsIcon, color: SPACE_COLORS.hr, match: (p) => p.startsWith(ASSETS_PATH), sections: [{ items: visibleItems(ASSET_ITEMS, user) }] });

// Training is its own space, apart from HR.
const TRAINING_PATH = "/hrms/training";
const isTraining = (p: string) => p.startsWith(TRAINING_PATH) || /^\/hrms\/forms\/(training_|student_fee)/.test(p);
const trainingSpace = (user: CurrentUser | null): ShellSpace => ({ id: "training", label: "Training", Icon: TrainingIcon, color: SPACE_COLORS.hr, match: isTraining, sections: [{ items: visibleItems(TRAINING_ITEMS, user) }] });

// The black rail reads HR first, Assets second, then everything else in its usual order (sort is stable).
const RAIL_RANK: Record<string, number> = { hr: 0, director: 0, assets: 1, training: 1.5 };
export function shellSpaces(user: CurrentUser | null): ShellSpace[] {
  return buildSpaces(user).sort((a, b) => (RAIL_RANK[a.id] ?? 2) - (RAIL_RANK[b.id] ?? 2));
}

function buildSpaces(user: CurrentUser | null): ShellSpace[] {
  const department = visibleItems(DEPARTMENT_ITEMS, user);
  const finance = visibleItems(FINANCE_ITEMS, user);
  const erp = visibleItems(ERP_ITEMS, user);
  const settingsItems = visibleItems(HR_MANAGEMENT_GROUPS.find((g) => g.id === "hr-setup-group")?.items ?? [], user);
  const auditItems = visibleItems([AUDIT_ITEM], user);
  const hrGroups = HR_MANAGEMENT_GROUPS
    .filter((g) => g.id !== "hr-setup-group")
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
      match: (p) => p !== "/chat" && !p.startsWith(ASSETS_PATH) && !isTraining(p),
      sections: [{ items: withoutAssets(visibleItems(DIRECTOR_ITEMS, user)) }],
    });
    if (visibleItems(ASSET_ITEMS, user).length) spaces.push(assetsSpace(user));
    if (visibleItems(TRAINING_ITEMS, user).length) spaces.push(trainingSpace(user));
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
          "/delivery-head-dashboard", "/design/", "/vendor-management",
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
      match: (p) => p.startsWith("/finance/") || p === "/finance-dashboard",
      sections: [{ items: finance }],
    });
  }

  if (erp.length > 0) spaces.push({ id: "erp", label: "ERP", Icon: ErpIcon, color: SPACE_COLORS.erp, match: (p) => p.startsWith("/erp/"), sections: [{ items: erp }] });

  if (hrGroups.length > 0) {
    spaces.push({
      id: "hr",
      label: "HR",
      Icon: HrIcon,
      color: SPACE_COLORS.hr,
      // "salary-payslips" is the employee's own page (My HR space) even
      // though it is not under the /hrms/my- prefix.
      match: (p) =>
        (p.startsWith("/hrms/") || p.startsWith("/audit")) &&
        !p.startsWith("/hrms/my-") &&
        !p.startsWith(ASSETS_PATH) &&
        !isTraining(p) &&
        !p.startsWith("/hrms/salary-payslips") &&
        !SETTINGS_PATHS.some((x) => p.startsWith(x)) &&
        !p.startsWith("/hrms/help"),
      // Audit Log is the last item in the panel.
      sections: auditItems.length ? [...hrGroups, { items: auditItems }] : hrGroups,
    });
  }

  // Help, Audit Log and Settings sit low on the rail, above My HR, for those who have them.
  if (hrGroups.length > 0 || settingsItems.length > 0) {
    spaces.push({ id: "help", label: "Help", Icon: BookIcon, color: SPACE_COLORS.hr, match: (p) => p.startsWith("/hrms/help"), sections: [{ items: [{ id: "help-guide", label: "Help and guides", path: "/hrms/help", icon: AUDIT_ITEM.icon, visible: () => true }] }] });
  }
  if (settingsItems.length > 0) {
    spaces.push({ id: "settings", label: "Settings", Icon: SettingsIcon, color: SPACE_COLORS.hr, match: (p) => SETTINGS_PATHS.some((x) => p.startsWith(x)), sections: [{ items: settingsItems }] });
  }

  if (visibleItems(ASSET_ITEMS, user).length) spaces.push(assetsSpace(user));
  if (visibleItems(TRAINING_ITEMS, user).length) spaces.push(trainingSpace(user));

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
