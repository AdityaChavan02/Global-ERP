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
  if (level === "SENIOR") return null;
  const wanted: Level = level === "MANAGER" ? "SENIOR" : "MANAGER";
  const atLevel = others.filter((p) => p.level === wanted);
  const dept = plain(of.department);
  const inDept = dept ? atLevel.filter((p) => plain(p.department) === dept) : [];
  const pick =
    only(inDept) ??
    only(inDept.filter((p) => plain(p.designation) === "manager")) ??
    (level === "MANAGER" ? only(atLevel) : null);
  if (!pick) return null;
  return { empNo: pick.empNo, why: level === "MANAGER" ? "senior management" : `manager of ${of.department}` };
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
    if (!rows.length || out.length >= (res.total ?? 0)) return out;
  }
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
