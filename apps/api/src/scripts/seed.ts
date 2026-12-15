// Super Admin setup:
//   pnpm db:seed <email>              promote an existing account
//   pnpm db:seed <email> <password>   or create it (email already verified)
// Accounts are created through Better Auth (see seed-users.ts). Authorization
// itself comes from the persisted User.platformRole column.
import { prisma } from "../lib/prisma.js";
import { redis } from "../lib/redis.js";
import { createVerifiedUser } from "./seed-users.js";

async function main(): Promise<void> {
    const email = process.argv[2]?.trim().toLowerCase();
    const password = process.argv[3];

    if (!email) {
        console.error("Usage: pnpm db:seed <email> [password]");
        process.exit(1);
    }

    const user = await prisma.user.findUnique({ where: { email } });
    if (user) {
        await prisma.user.update({ where: { id: user.id }, data: { platformRole: "SUPER_ADMIN" } });
        console.log(`Super admin ready: ${email} (existing account, user id ${user.id})`);
        return;
    }
    if (!password) {
        console.error(
            `No account for ${email} — pass a password to create one: pnpm db:seed ${email} <password>`,
        );
        process.exit(1);
    }
    const id = await createVerifiedUser(email, "Super Admin", password, "SUPER_ADMIN");
    console.log(`Super admin created: ${email} (user id ${id})`);
}

main()
    .catch((err: unknown) => {
        console.error("Seed failed:", err);
        process.exitCode = 1;
    })
    .finally(() => Promise.all([prisma.$disconnect(), redis.quit()]));
