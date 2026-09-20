export const ROLES = [
  "SUPER_ADMIN",
  "OWNER",
  "ADMIN",
  "MANAGER",
  "RECEPTIONIST",
  "HOUSEKEEPER",
  "ACCOUNTANT",
  "MAINTENANCE",
] as const;

export type Role = (typeof ROLES)[number];

export type InvitationStatus = "pending" | "accepted" | "expired";

export interface MockInvitation {
  token: string;
  organizationName: string;
  email: string;
  role: Role;
  invitedBy: string;
  status: InvitationStatus;
}
