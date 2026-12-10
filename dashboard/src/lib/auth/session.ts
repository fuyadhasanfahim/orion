import { cache } from "react";
import { serverApiUrl } from "@/lib/api/server-url";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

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

export async function fetchServerSession(cookieHeader: string): Promise<ServerSession | null> {
  const apiUrl = serverApiUrl();
  if (!apiUrl) return null;

  try {
    const res = await fetch(`${apiUrl}/api/auth/get-session`, {
      headers: { cookie: cookieHeader },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data: unknown = await res.json();
    if (!data || typeof data !== "object" || !("user" in data)) return null;
    return data as ServerSession;
  } catch {
    return null;
  }
}

// Cached per request so layouts and pages can share the session lookup.
export const getServerSession = cache(async (): Promise<ServerSession | null> => {
  const cookieStore = await cookies();
  return fetchServerSession(cookieStore.toString());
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

  // The tenant layout sends them on to their hotel or to setup.
  if (session.user.platformRole !== "SUPER_ADMIN") redirect("/dashboard");

  return session;
}
