// Development-only seed: creates (or repairs) one Super Admin identity you can
// sign in with locally. Not RBAC — "Super Admin" here just means "this row's
// email matches DEV_SUPER_ADMIN_EMAIL"; there is no role column yet. See the
// task report for why that's the deliberate minimal mechanism.
import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { prisma } from "../lib/prisma.js";

async function main(): Promise<void> {
    const email = process.env.DEV_SUPER_ADMIN_EMAIL;
    const password = process.env.DEV_SUPER_ADMIN_PASSWORD;

    if (!email || !password) {
        console.error(
            "DEV_SUPER_ADMIN_EMAIL and DEV_SUPER_ADMIN_PASSWORD must be set in server/.env to seed the dev super admin.",
        );
        process.exit(1);
    }

    const passwordHash = await hashPassword(password);
    const now = new Date();

    const user = await prisma.user.upsert({
        where: { email },
        update: { emailVerified: true },
        create: {
            id: randomUUID(),
            name: "Super Admin (Dev)",
            email,
            emailVerified: true,
        },
    });

    // Better Auth stores the credential password on the Account row (providerId
    // "credential"), not on User — upsert it directly so re-running the seed
    // always leaves sign-in working with the current DEV_SUPER_ADMIN_PASSWORD.
    const existingAccount = await prisma.account.findFirst({
        where: { userId: user.id, providerId: "credential" },
    });

    if (existingAccount) {
        await prisma.account.update({
            where: { id: existingAccount.id },
            data: { password: passwordHash, updatedAt: now },
        });
    } else {
        await prisma.account.create({
            data: {
                id: randomUUID(),
                userId: user.id,
                accountId: user.id,
                providerId: "credential",
                password: passwordHash,
            },
        });
    }

    console.log(`Dev super admin ready: ${email} (user id ${user.id})`);
}

main()
    .catch((err: unknown) => {
        console.error("Seed failed:", err);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
