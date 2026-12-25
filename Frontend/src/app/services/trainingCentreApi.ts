import { request } from "./apiClient";

export type Attendance = { present: number; total: number };
export interface StudentRow { id: string; studentNo: string; name: string; mobile: string | null; age: number; status: string; loginEnabled: boolean; courses: string[] }
export interface Enrolment {
  id: string; status: string; marks: number | null; maxMarks: number | null; result: string | null; certificateNo: string | null;
  placedAt: string | null; placementRole: string | null; placedOn: string | null; attendance: Attendance; today?: string | null;
  student?: { id: string; name: string; studentNo: string };
  batch?: { id: string; name: string; course: { name: string } };
}
export type StudentRecord = { [field: string]: any; id: string; studentNo: string; age: number; loginEnabled: boolean; consentAt: string | null; enrolments: Enrolment[] };
export interface Batch { id: string; name: string; startDate: string | null; endDate: string | null; trainer: string | null; venue: string | null; timing: string | null; status: string; _count: { enrolments: number } }
export interface Course { id: string; name: string; durationHours: number | null; batches: Batch[] }
export type BatchDetail = Omit<Batch, "_count"> & { course: { name: string }; enrolments: Enrolment[] };

const base = "/training-centre";
const send = <T>(method: string, path: string, body?: unknown) => request<any>(base + path, { method, body: body === undefined ? undefined : JSON.stringify(body) }) as Promise<T>;

export const trainingCentreApi = {
  students: () => send<{ students: StudentRow[] }>("GET", "/students"),
  student: (id: string) => send<{ student: StudentRecord }>("GET", `/students/${id}`),
  addStudent: (data: object) => send<{ id: string; studentNo: string }>("POST", "/students", data),
  saveStudent: (id: string, data: object) => send("PATCH", `/students/${id}`, data),
  consent: (id: string, by: string, method: string) => send("POST", `/students/${id}/consent`, { by, method }),
  openLogin: (id: string) => send<{ studentNo: string; startingPin: string }>("POST", `/students/${id}/login`, {}),
  closeLogin: (id: string) => send("DELETE", `/students/${id}/login`),
  courses: () => send<{ courses: Course[] }>("GET", "/courses"),
  addCourse: (data: object) => send("POST", "/courses", data),
  addBatch: (data: object) => send("POST", "/batches", data),
  batch: (id: string, date: string) => send<{ batch: BatchDetail }>("GET", `/batches/${id}?date=${date}`),
  batchStatus: (id: string, status: string) => send("PATCH", `/batches/${id}`, { status }),
  enrol: (id: string, studentIds: string[]) => send<{ added: number }>("POST", `/batches/${id}/enrol`, { studentIds }),
  markAttendance: (id: string, date: string, marks: { studentId: string; status: string }[]) => send("PUT", `/batches/${id}/attendance`, { date, marks }),
  saveEnrolment: (id: string, data: object) => send("PATCH", `/enrolments/${id}`, data),
  certificate: (id: string) => send<{ certificateNo: string }>("POST", `/enrolments/${id}/certificate`, {}),
};
