import type { TenantRole } from "@/app/(merchant)/staff/_components/types";

export type { TenantRole };

export type InvitationStatus = "PENDING" | "ACCEPTED" | "EXPIRED" | "REVOKED";

export interface StaffInvitationListItem {
  id: string;
  email: string;
  type: "TENANT_MEMBER";
  role: TenantRole;
  status: InvitationStatus;
  invitedBy: { id: string; name: string; email: string } | null;
  createdAt: string;
  expiresAt: string;
  acceptedAt: string | null;
}

export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface StaffInvitationSummary {
  pending: number;
  accepted: number;
  expired: number;
  revoked: number;
}

export interface StaffInvitationListResponse {
  data: StaffInvitationListItem[];
  pagination: PaginationMeta;
  summary: StaffInvitationSummary;
}
