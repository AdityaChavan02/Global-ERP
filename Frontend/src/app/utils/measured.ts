/** Senior management is not measured in any analytics: only the real departments are. */
export const isMeasured = (department?: string | null) => (department ?? "").trim().toLowerCase() !== "management";
export const measured = <T extends { department?: string | null }>(rows: T[]): T[] => rows.filter((r) => isMeasured(r.department));
