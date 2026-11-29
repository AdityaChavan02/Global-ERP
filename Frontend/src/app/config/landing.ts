import { CurrentUser } from "../utils/auth";
import { HR_MANAGEMENT_GROUPS, isDirectorUser, visibleItems } from "./navigationConfig";

/** The first screen after signing in. There is no separate Home page: whoever has the HR menu starts in HR (the HR
 *  Dashboard, or their first HR page without it), everyone else on their own work. */
export function landingPath(user: CurrentUser | null, phone: boolean): string {
  if (isDirectorUser(user)) return "/hrms/insights";
  const hr = HR_MANAGEMENT_GROUPS.flatMap((g) => visibleItems(g.items, user));
  if (hr.length) return phone ? "/menu/hr" : hr[0].path;
  return phone ? "/menu/time" : "/hrms/my-dashboard";
}
