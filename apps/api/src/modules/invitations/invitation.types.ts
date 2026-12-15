import type { TenantRole } from "../../generated/prisma/enums.js";

export type InvitationType = "PLATFORM_OWNER" | "TENANT_MEMBER" | "LEGACY";

export type InvitationValidation =
    | {
          valid: true;
          email: string;
          expiresAt: string;
          type: InvitationType;
          // Lets the frontend route an existing account to sign-in instead of
          // create-account — the invitation flow supports both (see
          // acceptInvitation's TENANT_MEMBER branch).
          hasAccount: boolean;
          // Only meaningful (and only ever set) for TENANT_MEMBER.
          role?: TenantRole;
          organizationName?: string;
      }
    | { valid: false; reason: "invalid" | "expired" | "revoked" | "accepted" };
