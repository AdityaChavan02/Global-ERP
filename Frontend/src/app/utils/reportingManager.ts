import { useCallback, useEffect, useState } from "react";
import { hrmsApi } from "../services/hrmsApi";

export interface Person {
  empNo: string;
  name: string;
  department: string;
  designation: string;
  level: Level;
  reportingManagerId: string;
}

export type Level = "JUNIOR" | "MANAGER" | "SENIOR";

/** The stored level label or the add-form value. Anything else (blank, an old pay grade) counts as junior. */
export function levelOf(v?: string | null): Level {
  const s = String(v ?? "").trim().toUpperCase();
  if (s === "MANAGER") return "MANAGER";
  if (s === "SENIOR" || s === "SENIOR MANAGEMENT") return "SENIOR";
  return "JUNIOR";
}

const plain = (s?: string | null) => String(s ?? "").toLowerCase().replace(/[^a-z]/g, "");

export interface Suggestion {
  empNo: string;
  why: string;
}

/**
 * Who someone most likely reports to. A suggestion only: it is saved when HR saves it, and it never
 * replaces a manager already chosen. No answer when more than one person fits - HR picks then.
 */
export function suggestManager(
  of: { empNo?: string; department?: string | null; level?: string | null; note?: string | null },
  people: Person[],
): Suggestion | null {
  const others = people.filter((p) => p.empNo !== of.empNo && !reportsUpTo(p.empNo, of.empNo, people));
  const only = (list: Person[]) => (list.length === 1 ? list[0] : null);

  // What was typed in the old free-text box is the closest thing to what HR meant.
  const note = plain(of.note);
  const named = note ? only(others.filter((p) => plain(p.name).length > 4 && note.includes(plain(p.name)))) : null;
  if (named) return { empNo: named.empNo, why: "matches the name typed earlier" };

  const level = levelOf(of.level);
  // Senior management reports to one of the senior management: HR picks which, so nothing is filled in.
  if (level === "SENIOR") return null;
  const dept = plain(of.department);
  const head = (list: Person[]) => only(list) ?? only(list.filter((p) => /^(head|manager)/.test(plain(p.designation)) || plain(p.designation).includes("head")));
  // A person in a department reports to that department's head by default. A manager who is that head reports to senior management.
  const inDept = dept ? others.filter((p) => p.level !== "JUNIOR" && plain(p.department) === dept) : [];
  const deptHead = level === "JUNIOR" ? head(inDept) : head(inDept.filter((p) => p.level === "SENIOR"));
  if (deptHead) return { empNo: deptHead.empNo, why: level === "JUNIOR" ? `head of ${of.department}` : "senior management" };
  const seniors = others.filter((p) => p.level === "SENIOR");
  const pick = level === "MANAGER" ? only(seniors) : null;
  if (!pick) return null;
  return { empNo: pick.empNo, why: "senior management" };
}

/** The people who may be chosen as someone's reporting manager: managers and senior management; senior management report to senior management only. */
export function managerChoices(of: { empNo?: string; level?: string | null }, people: Person[]): Person[] {
  const mine = (of.empNo && people.find((p) => p.empNo === of.empNo)?.level) || levelOf(of.level);
  // A junior reports to a manager or senior management; a manager or senior management only to senior management.
  return people.filter((p) => p.empNo !== of.empNo && (mine === "JUNIOR" ? p.level !== "JUNIOR" : p.level === "SENIOR"));
}

/** True when `empNo` already reports, directly or through others, to `boss` (so the reverse would be a loop). */
function reportsUpTo(empNo: string, boss: string | undefined, people: Person[]): boolean {
  if (!boss) return false;
  const byId = new Map(people.map((p) => [p.empNo, p.reportingManagerId]));
  const seen = new Set<string>();
  for (let at = byId.get(empNo); at && !seen.has(at); at = byId.get(at)) {
    if (at === boss) return true;
    seen.add(at);
  }
  return false;
}

/** Everyone currently employed, a hundred at a time (the list endpoint's largest page). */
async function empNosAtLevel(level: "MANAGER" | "SENIOR"): Promise<Set<string>> {
  const set = new Set<string>();
  try {
    for (let offset = 0; ; offset += 100) {
      const res = await hrmsApi.listEmployees({ limit: 100, offset, level });
      const rows = (res.data ?? []) as any[];
      rows.forEach((e) => set.add(e.EMPNO));
      if (!rows.length || offset + rows.length >= (res.total ?? 0)) break;
    }
  } catch { /* the saved Level still decides */ }
  return set;
}

export async function loadPeople(): Promise<Person[]> {
  const out: Person[] = [];
  for (let offset = 0; ; offset += 100) {
    const res = await hrmsApi.listEmployees({ limit: 100, offset });
    const rows = (res.data ?? []) as any[];
    out.push(
      ...rows.map((e) => ({
        empNo: e.EMPNO,
        name: e.name || e.EMPNO,
        department: e.department || "",
        designation: e.designation || "",
        level: levelOf(e.grade),
        reportingManagerId: e.reportingManagerId || "",
      })),
    );
    if (!rows.length || out.length >= (res.total ?? 0)) break;
  }
  // A person is a manager or senior manager by the Level saved on the record or by their login role.
  const [managers, seniors] = await Promise.all([empNosAtLevel("MANAGER"), empNosAtLevel("SENIOR")]);
  return out.map((p) => ({ ...p, level: p.level === "SENIOR" || seniors.has(p.empNo) ? "SENIOR" : p.level === "MANAGER" || managers.has(p.empNo) ? "MANAGER" : "JUNIOR" }));
}

/** The people list for a screen. Someone who may not list employees simply gets an empty list. */
export function usePeople(enabled = true) {
  const [people, setPeople] = useState<Person[]>([]);
  const reload = useCallback(() => {
    loadPeople().then(setPeople).catch(() => setPeople([]));
  }, []);
  useEffect(() => {
    if (enabled) reload();
  }, [enabled, reload]);
  return { people, reload };
}

export const GENDER_LABEL: Record<string, string> = { MALE: "Male", FEMALE: "Female", OTHER: "Other" };
