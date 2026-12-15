// Shared between /invitation and /invitation/setup — both render the same
// "why can't I accept this" states for an invalid/expired/revoked/already-
// accepted token.
export const INVITATION_REASON_COPY: Record<string, { title: string; description: string }> = {
  invalid: {
    title: "Invalid invitation link",
    description:
      "This invitation link is missing or no longer valid. Ask your hotel administrator to send a new one.",
  },
  expired: {
    title: "This invitation has expired",
    description: "Ask your hotel administrator to send a new invitation.",
  },
  revoked: {
    title: "This invitation was revoked",
    description: "Ask your hotel administrator to send a new invitation.",
  },
  accepted: {
    title: "This invitation was already accepted",
    description: "Sign in to your existing account instead.",
  },
};
