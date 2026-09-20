export type InvitationType = "PLATFORM_OWNER" | "TENANT_MEMBER" | "LEGACY";

export type InvitationValidation =
    | { valid: true; email: string; expiresAt: string; type: InvitationType }
    | { valid: false; reason: "invalid" | "expired" | "revoked" | "accepted" };
