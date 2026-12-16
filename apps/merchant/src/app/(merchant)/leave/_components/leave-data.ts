export const LEAVE_TYPES = { SICK: "Sick", REGULAR: "Regular", PAID: "Paid" } as const;

export const LEAVE_STATUSES = {
  PENDING: { label: "Pending", variant: "warning" },
  APPROVED: { label: "Approved", variant: "success" },
  REJECTED: { label: "Rejected", variant: "destructive" },
} as const;

export type EmployeeOption = { id: string; name: string; department: string | null };

export interface LeaveRequest {
  id: string;
  employee: EmployeeOption;
  type: keyof typeof LEAVE_TYPES;
  status: keyof typeof LEAVE_STATUSES;
  startDate: string;
  endDate: string;
  subject: string;
  description: string;
  submittedByName: string;
  submittedAt: string;
  decidedByName: string | null;
  decidedAt: string | null;
}

export interface LeaveWorkspace {
  ownEmployee: EmployeeOption | null;
  employees: EmployeeOption[];
  requests: LeaveRequest[];
}
