// Promotes an existing account to Super Admin: `pnpm db:seed you@example.com`.
// The account must already exist via the normal Better Auth sign-up flow —
// this never creates users or touches passwords, so it can't lock anyone out.
// Authorization itself comes from the persisted User.platformRole column.
import { prisma } from "../lib/prisma.js";

async function main(): Promise<void> {
    const email = process.argv[2]?.trim().toLowerCase();

    if (!email) {
        console.error("Usage: pnpm db:seed <email-of-an-existing-account>");
        process.exit(1);
    }

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
        console.error(`No account for ${email} — sign up through the app first, then re-run.`);
        process.exit(1);
    }

    await prisma.user.update({ where: { id: user.id }, data: { platformRole: "SUPER_ADMIN" } });
    console.log(`Super admin ready: ${email} (user id ${user.id})`);
}

main()
    .catch((err: unknown) => {
        console.error("Seed failed:", err);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
