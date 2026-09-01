/* Shared auth/session helpers used across the app shell. */

export interface CurrentUser {
  id?: number;
  employee_id?: string;
  department_id?: string | null;
  role?: "EMPLOYEE" | "HR" | "ADMIN";
  email?: string;
  name?: string;
}

export function getCurrentUser(): CurrentUser | null {
  try {
    const raw = localStorage.getItem("user");
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function isHr(user: CurrentUser | null): boolean {
  return user?.role === "HR" && user.department_id === "dept-hr";
}

export function isAdmin(user: CurrentUser | null): boolean {
  return user?.role === "ADMIN" && user.department_id === "dept-admin";
}

/** Employee Master is the only HRMS view shared with the Admin department. */
export function canReadEmployeeMaster(user: CurrentUser | null): boolean {
  return isHr(user) || isAdmin(user);
}

export function getUserInitials(name?: string): string {
  if (!name) return "U";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function logout(navigate: (path: string) => void) {
  localStorage.removeItem("token");
  localStorage.removeItem("user");
  navigate("/");
}
