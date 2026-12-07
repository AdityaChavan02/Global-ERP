import { CurrentUser } from "../utils/auth";
import { HR_MANAGEMENT_GROUPS, isDirectorUser, visibleItems } from "./navigationConfig";

/** The first screen after signing in. There is no separate Home page: whoever has the HR menu starts in HR (the HR
 *  Dashboard, or their first HR page other than Assets without it), everyone else on their own work. */
export function landingPath(user: CurrentUser | null, phone: boolean): string {
  if (isDirectorUser(user)) return "/hrms/insights";
  const hr = HR_MANAGEMENT_GROUPS.flatMap((g) => visibleItems(g.items, user));
  // The HR Dashboard comes first; Assets sits at the top of the menu but is not where people start.
  const first = hr.find((i) => i.id === "hr-dashboard") ?? hr.find((i) => i.id !== "hr-assets") ?? hr[0];
  if (first) return phone ? "/menu/hr" : first.path;
  return phone ? "/menu/time" : "/hrms/my-dashboard";
}
