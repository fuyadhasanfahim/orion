import { randomUUID } from "node:crypto";
import { z } from "zod";
import { auth } from "../lib/auth.js";
import { prisma } from "../lib/prisma.js";
import { redis } from "../lib/redis.js";

async function seedAdmin(): Promise<void> {
    if (await prisma.user.count({ where: { platformRole: "SUPER_ADMIN" } })) {
        console.log("An Admin already exists. Bootstrap skipped.");
        return;
    }

    const { password: passwordConfig } = await auth.$context;
    const email = z.email().safeParse(process.env.ADMIN_SEED_EMAIL?.trim().toLowerCase());
    const password = z.string().min(16).max(passwordConfig.config.maxPasswordLength)
        .refine((value) => value.trim().length >= 16)
        .safeParse(process.env.ADMIN_SEED_PASSWORD);
    if (!email.success || !password.success) {
        console.error(
            "Set ADMIN_SEED_EMAIL to a valid email and ADMIN_SEED_PASSWORD to a strong password of at least 16 characters.",
        );
        process.exitCode = 1;
        return;
    }

    const passwordHash = await passwordConfig.hash(password.data);
    const result = await prisma.$transaction(async (tx) => {
        // Serialize concurrent bootstrap commands and user changes during this check.
        await tx.$executeRaw`LOCK TABLE "user" IN SHARE ROW EXCLUSIVE MODE`;
        if (await tx.user.count({ where: { platformRole: "SUPER_ADMIN" } })) return "already-seeded";
        if (await tx.user.findUnique({ where: { email: email.data }, select: { id: true } })) return "email-in-use";

        const id = randomUUID();
        await tx.user.create({
            data: {
                id,
                name: "Orion Admin",
                email: email.data,
                emailVerified: true,
                platformRole: "SUPER_ADMIN",
                adminPasswordChangeRequired: true,
                accounts: {
                    create: { id: randomUUID(), accountId: id, providerId: "credential", password: passwordHash },
                },
            },
        });
        return "created";
    });

    if (result === "email-in-use") {
        console.error("ADMIN_SEED_EMAIL is already associated with an account. Use a dedicated Admin email.");
        process.exitCode = 1;
        return;
    }
    console.log(result === "created"
        ? "Bootstrap Admin created. A password change is required at first sign-in."
        : "An Admin already exists. Bootstrap skipped.");
}

seedAdmin()
    .catch(() => {
        console.error("Admin bootstrap failed. Check database connectivity and apply pending migrations.");
        process.exitCode = 1;
    })
    .finally(() => Promise.all([prisma.$disconnect(), redis.quit()]));
