import { randomUUID } from "node:crypto";
import { z } from "zod";
import { auth } from "../lib/auth.js";
import { prisma } from "../lib/prisma.js";
import { redis } from "../lib/redis.js";

async function seedMerchant(): Promise<void> {
    const { password } = await auth.$context;
    const email = z.email().parse(process.env.MERCHANT_SEED_EMAIL?.trim().toLowerCase());
    const credential = z
        .string()
        .min(password.config.minPasswordLength)
        .max(password.config.maxPasswordLength)
        .parse(process.env.MERCHANT_SEED_PASSWORD);

    if (await prisma.user.findUnique({ where: { email }, select: { id: true } })) {
        console.log("A user with this email already exists. Merchant bootstrap skipped.");
        return;
    }

    const id = randomUUID();
    await prisma.user.create({
        data: {
            id,
            email,
            name: "Merchant Owner",
            emailVerified: true,
            accounts: {
                create: {
                    id: randomUUID(),
                    accountId: id,
                    providerId: "credential",
                    password: await password.hash(credential),
                },
            },
        },
    });
    console.log("Merchant account created.");
}

seedMerchant()
    .catch(() => {
        console.error("Merchant bootstrap failed. Check the seed values and database connectivity.");
        process.exitCode = 1;
    })
    .finally(() => Promise.all([prisma.$disconnect(), redis.quit()]));
