import { CurrentUser, hasArea } from "../utils/auth";
import { isDirectorUser } from "./navigationConfig";

/** The first screen after signing in. There is no separate Home page: everyone starts on their own work. */
export function landingPath(user: CurrentUser | null, phone: boolean): string {
  if (isDirectorUser(user)) return "/hrms/insights";
  if (hasArea(user, "dashboard")) return phone ? "/menu/hr" : "/hrms/dashboard";
  return phone ? "/menu/time" : "/hrms/my-dashboard";
}
