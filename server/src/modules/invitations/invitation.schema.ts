import { z } from "zod";

export const sendInvitationSchema = z.object({
    email: z.email().transform((email) => email.trim().toLowerCase()),
});

export type SendInvitationInput = z.infer<typeof sendInvitationSchema>;
