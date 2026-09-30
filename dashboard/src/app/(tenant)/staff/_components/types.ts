export type TenantRole =
  | "OWNER"
  | "ADMIN"
  | "MANAGER"
  | "RECEPTIONIST"
  | "HOUSEKEEPER"
  | "ACCOUNTANT"
  | "MAINTENANCE";

export interface StaffListItem {
  id: string;
  name: string;
  email: string;
  role: TenantRole;
}

export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface StaffListResponse {
  data: StaffListItem[];
  pagination: PaginationMeta;
}

export type StaffDetailResponse = StaffListItem;

// Excludes OWNER/ADMIN on purpose — matches the backend's
// staffInvitableRoleSchema (staff.schema.ts): inviting someone straight into
// an OWNER/ADMIN role is a privilege-escalation path this phase doesn't
// support.
export type StaffInvitableRole =
  | "MANAGER"
  | "RECEPTIONIST"
  | "HOUSEKEEPER"
  | "ACCOUNTANT"
  | "MAINTENANCE";
