import { prisma } from "./prisma.js";
import type { PlatformSetting } from "../generated/prisma/client.js";

// The single PlatformSetting row (created by the level2 migration). Read on
// every tenant request for the grace period, so it's cached briefly in
// process; a Super Admin edit clears the cache on this instance and other
// instances pick it up within the TTL.
// ponytail: per-process cache, 30s staleness across instances; move to a
// Redis pub/sub invalidation if instant propagation ever matters.

const TTL_MS = 30_000;
let cached: { value: PlatformSetting; at: number } | null = null;

export async function getPlatformSettings(): Promise<PlatformSetting> {
    if (cached && Date.now() - cached.at < TTL_MS) return cached.value;
    // Recreated with defaults if a restored database lacks the seed row.
    const value =
        (await prisma.platformSetting.findUnique({ where: { id: 1 } })) ??
        (await prisma.platformSetting.upsert({ where: { id: 1 }, create: {}, update: {} }));
    cached = { value, at: Date.now() };
    return value;
}

export function clearPlatformSettingsCache(): void {
    cached = null;
}
