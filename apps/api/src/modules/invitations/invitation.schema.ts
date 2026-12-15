import { z } from "zod";

export const sendInvitationSchema = z.object({
    email: z.email().transform((email) => email.trim().toLowerCase()),
});

export type SendInvitationInput = z.infer<typeof sendInvitationSchema>;

// Deliberately no `email` field — the invitation (resolved server-side from
// the URL token) is the only source of truth for which address this account
// gets created for. Password strength itself isn't re-validated here
// beyond presence; the actual rule (min length, etc.) is enforced by
// Better Auth's own emailAndPassword config when setupTenantInvitation
// calls auth.api.signUpEmail — this schema doesn't duplicate/invent it.
export const setupTenantInvitationSchema = z
    .object({
        name: z.string().trim().min(2, "Enter your full name"),
        password: z.string().min(1, "Password is required"),
        confirmPassword: z.string().min(1, "Please confirm your password"),
    })
    .refine((data) => data.password === data.confirmPassword, {
        message: "Passwords don't match",
        path: ["confirmPassword"],
    });

export type SetupTenantInvitationInput = z.infer<typeof setupTenantInvitationSchema>;
