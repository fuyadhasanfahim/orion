import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ONBOARDING_COOKIE, isOnboardingComplete } from "@/lib/onboarding-status";

export type PlatformRole = "USER" | "SUPER_ADMIN";

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  image?: string | null;
  platformRole: PlatformRole;
}

export interface ServerSession {
  user: SessionUser;
  session: { id: string; userId: string; expiresAt: string };
}

// Cached per request (React `cache`) so layout + page can both call this
// without doubling the network round trip to the Express backend.
export const getServerSession = cache(async (): Promise<ServerSession | null> => {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL;
  if (!apiUrl) return null;

  const cookieStore = await cookies();

  try {
    const res = await fetch(`${apiUrl}/api/auth/get-session`, {
      headers: { cookie: cookieStore.toString() },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data: unknown = await res.json();
    if (!data || typeof data !== "object" || !("user" in data)) return null;
    return data as ServerSession;
  } catch {
    return null;
  }
});

/**
 * Server-side authorization gate for `(super-admin)` routes. The real check
 * is `session.user.platformRole` from Better Auth's database-backed session
 * (never trusted from the client) — this is not a permissions system, just
 * the one gate the platform currently needs.
 */
export async function requireSuperAdminSession(): Promise<ServerSession> {
  const session = await getServerSession();
  if (!session) redirect("/sign-in");

  if (session.user.platformRole !== "SUPER_ADMIN") {
    const cookieStore = await cookies();
    const onboardingComplete = isOnboardingComplete(cookieStore.get(ONBOARDING_COOKIE)?.value);
    redirect(onboardingComplete ? "/" : "/onboarding");
  }

  return session;
}
