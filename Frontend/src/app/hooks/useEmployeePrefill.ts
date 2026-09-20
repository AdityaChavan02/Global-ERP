import { useCallback, useRef, useState } from "react";
import { getEmployeeByEmpNo } from "../services/adminApi";

/**
 * The employee-block fields the HR forms prefill from the Master record
 * (exit slices, IT asset issuance, and any future form with an "employee
 * details" header). Keeping the shape and the mapping in one place so the
 * forms stay consistent and the lookup boilerplate is not copied per screen.
 */
export interface EmployeePrefill {
  empNo: string;
  employeeName: string;
  designation: string;
  department: string;
  /** yyyy-mm-dd, or "" when unknown */
  dateOfJoining: string;
  reportingManager: string;
  contactNumber: string;
  email: string;
}

/** The API returns more than `EmployeeData` declares; read it loosely. */
type RawEmployee = Record<string, unknown>;

const str = (v: unknown): string => (v == null ? "" : String(v));
const dateOnly = (v: unknown): string => {
  const s = str(v);
  return s ? s.slice(0, 10) : "";
};

/** Map a raw Master-employee record to the shared prefill block. Pure. */
export function toEmployeePrefill(emp: RawEmployee | null | undefined): EmployeePrefill | null {
  if (!emp) return null;
  return {
    empNo: str(emp.EMPNO),
    employeeName: str(emp.name),
    designation: str(emp.designation),
    department: str(emp.department),
    dateOfJoining: dateOnly(emp.dateOfJoining),
    reportingManager: str(emp.reportingManager),
    contactNumber: str(emp.presentMobile) || str(emp.permanentMobile),
    email: str(emp.presentEmail) || str(emp.email),
  };
}

export interface UseEmployeePrefillResult {
  /** the raw employee record from the last successful lookup, or null */
  employee: RawEmployee | null;
  /** the normalised employee-block fields, or null */
  prefill: EmployeePrefill | null;
  loading: boolean;
  /** true once a lookup returned no employee for that code */
  notFound: boolean;
  /** run a lookup for `code` (trimmed); pass "" to clear */
  lookup: (code: string) => void;
  /** clear back to the empty state */
  reset: () => void;
}

/**
 * Imperative employee lookup for the HR "employee details" form blocks.
 * Call `lookup(empNo)` from a button / submit handler; read `prefill` for
 * the mapped fields. Stale responses are dropped when a newer lookup starts.
 */
export function useEmployeePrefill(): UseEmployeePrefillResult {
  const [employee, setEmployee] = useState<RawEmployee | null>(null);
  const [loading, setLoading] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const reqId = useRef(0);

  const reset = useCallback(() => {
    reqId.current++;
    setEmployee(null);
    setLoading(false);
    setNotFound(false);
  }, []);

  const lookup = useCallback((code: string) => {
    const c = code.trim();
    const id = ++reqId.current;
    if (!c) {
      setEmployee(null);
      setLoading(false);
      setNotFound(false);
      return;
    }
    setLoading(true);
    setNotFound(false);
    getEmployeeByEmpNo(c)
      .then((emp) => {
        if (id !== reqId.current) return;
        setEmployee(emp as unknown as RawEmployee);
      })
      .catch(() => {
        if (id !== reqId.current) return;
        setEmployee(null);
        setNotFound(true);
      })
      .finally(() => {
        if (id === reqId.current) setLoading(false);
      });
  }, []);

  return {
    employee,
    prefill: toEmployeePrefill(employee),
    loading,
    notFound,
    lookup,
    reset,
  };
}
