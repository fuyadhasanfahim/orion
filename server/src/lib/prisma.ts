import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.js";
import { env } from "../config/env.js";

declare global {
    var prismaGlobal: PrismaClient | undefined;
}

const adapter = new PrismaPg({ connectionString: env.DATABASE_URL });

export const prisma = globalThis.prismaGlobal ?? new PrismaClient({ adapter });

if (env.NODE_ENV !== "production") {
    globalThis.prismaGlobal = prisma;
}
