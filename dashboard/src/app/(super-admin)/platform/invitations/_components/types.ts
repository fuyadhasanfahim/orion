export type OwnerInvitationStatus = "PENDING" | "ACCEPTED" | "EXPIRED" | "REVOKED";

export interface OwnerInvitation {
  id: string;
  email: string;
  status: OwnerInvitationStatus;
  invitedByName: string | null;
  invitedByEmail: string | null;
  expiresAt: string;
  acceptedAt: string | null;
  createdAt: string;
}
