import { z } from "zod";

export const sendOwnerInvitationSchema = z.object({
    email: z.email().transform((email) => email.trim().toLowerCase()),
});

export const createOrganizationSchema = z.object({
    token: z.string().min(1, "Missing invitation token"),
    name: z.string().min(2, "Enter a hotel or organization name"),
    city: z.string().min(1, "Enter a city"),
    address: z.string().min(4, "Enter an address"),
});

export type CreateOrganizationInput = z.infer<typeof createOrganizationSchema>;

export const organizationIdParamSchema = z.object({
    organizationId: z.string().min(1, "Missing organization id"),
});

export const invitationIdParamSchema = z.object({
    invitationId: z.string().min(1, "Missing invitation id"),
});

export const editOwnerInvitationSchema = z.object({
    email: z.email().transform((email) => email.trim().toLowerCase()),
});
