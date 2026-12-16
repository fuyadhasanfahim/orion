import type { PaginationMeta, TenantRole } from "./types";

export const EMPLOYEES_QUERY_KEY = ["employees"] as const;

export const EMPLOYMENT_STATUS_LABEL = {
  ACTIVE: "Active",
  ON_LEAVE: "On leave",
  INACTIVE: "Inactive",
} as const;

export type EmploymentStatus = keyof typeof EMPLOYMENT_STATUS_LABEL;

export const ATTENDANCE_STATUS_LABEL = { PRESENT: "Present", LATE: "Late", ABSENT: "Absent", LEAVE: "Leave" } as const;
export type AttendanceStatus = keyof typeof ATTENDANCE_STATUS_LABEL;

export interface EmployeeProfile {
  id: string;
  name: string;
  email: string | null;
  department: string | null;
  designation: string | null;
  mobile: string | null;
  salary?: { baseSalary: string; effectiveDate: string };
  hasSalary: boolean;
  requireCheckIn: boolean;
  attendanceStatus: AttendanceStatus | null;
  account: { id: string; email: string; role: TenantRole } | null;
  employmentStatus: EmploymentStatus;
  accountStatus: "LINKED" | "INVITED" | "NONE";
}

export interface EmployeeListResponse {
  data: EmployeeProfile[];
  pagination: PaginationMeta;
}
