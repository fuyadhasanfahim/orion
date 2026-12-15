import type { InvitationStatus, TenantRole } from "../../generated/prisma/enums.js";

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

export interface StaffListResult {
    data: StaffListItem[];
    pagination: PaginationMeta;
}

export type StaffDetail = StaffListItem;

export interface StaffInvitationListItem {
    id: string;
    email: string;
    type: "TENANT_MEMBER";
    role: TenantRole;
    // Derived (see invitation.service.ts's deriveInvitationStatus), not the
    // raw DB column — a PENDING row past its expiresAt displays as EXPIRED.
    status: InvitationStatus;
    invitedBy: { id: string; name: string; email: string } | null;
    createdAt: string;
    expiresAt: string;
    acceptedAt: string | null;
}

export interface StaffInvitationSummary {
    pending: number;
    accepted: number;
    expired: number;
    revoked: number;
}

export interface StaffInvitationListResult {
    data: StaffInvitationListItem[];
    pagination: PaginationMeta;
    summary: StaffInvitationSummary;
}
