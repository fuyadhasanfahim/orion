import { serverApiUrl } from "@orion/shared/api/server-url";

import type { InvitationType } from "@orion/shared/invitation-types";
export type { InvitationType } from "@orion/shared/invitation-types";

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
  const apiUrl = serverApiUrl();
  if (!token || !apiUrl) return { valid: false, reason: "invalid" };

  const response = await fetch(`${apiUrl}/api/invitations/${encodeURIComponent(token)}`, {
    cache: "no-store",
  });
  if (!response.ok) return { valid: false, reason: "invalid" };
  return (await response.json()) as InvitationValidation;
}
