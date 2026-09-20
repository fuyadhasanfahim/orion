export type InvitationValidation =
    | { valid: true; email: string; expiresAt: string }
    | { valid: false; reason: "invalid" | "expired" | "revoked" | "accepted" };
