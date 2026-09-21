import type { InvitationStatus } from "../../generated/prisma/enums.js";

export interface OwnerInvitationListItem {
    id: string;
    email: string;
    status: InvitationStatus;
    invitedByName: string | null;
    invitedByEmail: string | null;
    expiresAt: string;
    acceptedAt: string | null;
    createdAt: string;
}

export interface OrganizationOwnerSummary {
    id: string;
    name: string;
    email: string;
}

export interface OrganizationListItem {
    id: string;
    name: string;
    slug: string;
    city: string;
    country: string;
    currency: string;
    timezone: string;
    createdAt: string;
    updatedAt: string;
    owner: OrganizationOwnerSummary | null;
    memberCount: number;
}

export interface PlatformSummary {
    totalOrganizations: number;
    pendingInvitations: number;
    totalUsers: number;
}

export interface OrganizationDetail {
    organization: {
        id: string;
        name: string;
        slug: string;
        country: string;
        currency: string;
        timezone: string;
        city: string;
        address: string;
        createdAt: string;
        updatedAt: string;
    };
    owner: OrganizationOwnerSummary | null;
    memberCount: number;
}
