import { api, ApiError } from "@/lib/api";

export type InvitationType = "PLATFORM_OWNER" | "TENANT_MEMBER" | "LEGACY";

// Mirrors TenantRole (server/prisma/schema.prisma) — only ever populated on
// a TENANT_MEMBER invitation.
export type TenantRole =
  | "OWNER"
  | "ADMIN"
  | "MANAGER"
  | "RECEPTIONIST"
  | "HOUSEKEEPER"
  | "ACCOUNTANT"
  | "MAINTENANCE";

export type InvitationValidation =
  | {
      valid: true;
      email: string;
      expiresAt: string;
      type: InvitationType;
      hasAccount: boolean;
      role?: TenantRole;
      organizationName?: string;
    }
  | { valid: false; reason: "invalid" | "expired" | "revoked" | "accepted" };

export async function validateInvitationToken(
  token: string | undefined,
): Promise<InvitationValidation> {
  if (!token) return { valid: false, reason: "invalid" };

  try {
    return await api.get<InvitationValidation>(`/api/invitations/${encodeURIComponent(token)}`);
  } catch (err) {
    if (err instanceof ApiError) return { valid: false, reason: "invalid" };
    throw err;
  }
}
