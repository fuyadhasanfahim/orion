import { auth } from "../lib/auth.js";
import { prisma } from "../lib/prisma.js";

// Creates an email-verified account through Better Auth's own adapter and
// password hasher — the same records sign-up writes, minus the verification
// email. No password = a user who can't sign in (seeded staff listings).
export async function createVerifiedUser(
    email: string,
    name: string,
    password: string | null,
    platformRole: "USER" | "SUPER_ADMIN" = "USER",
): Promise<string> {
    const ctx = await auth.$context;
    if (password !== null && password.length < ctx.password.config.minPasswordLength) {
        throw new Error(
            `Password must be at least ${ctx.password.config.minPasswordLength} characters`,
        );
    }
    const user = await ctx.internalAdapter.createUser(
        { email: email.trim().toLowerCase(), name, emailVerified: true },
        { method: "admin" },
    );
    if (password !== null) {
        await ctx.internalAdapter.linkAccount({
            userId: user.id,
            providerId: "credential",
            accountId: user.id,
            password: await ctx.password.hash(password),
        });
    }
    // platformRole is `input: false` in auth.ts, so set it directly.
    if (platformRole !== "USER") {
        await prisma.user.update({ where: { id: user.id }, data: { platformRole } });
    }
    return user.id;
}
