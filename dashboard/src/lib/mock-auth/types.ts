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

export interface MockUser {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export interface MockOrganization {
  id: string;
  name: string;
  country: string;
  city: string;
  address: string;
  currency: string;
  timezone: string;
  teamSize: string;
}

export type InvitationStatus = "pending" | "accepted" | "expired";

export interface MockInvitation {
  token: string;
  organizationName: string;
  email: string;
  role: Role;
  invitedBy: string;
  status: InvitationStatus;
}

/** The full mock "session" — deliberately serializable so it can live in a cookie. */
export interface MockSession {
  user: MockUser;
  organization: MockOrganization | null;
  onboardingComplete: boolean;
}
