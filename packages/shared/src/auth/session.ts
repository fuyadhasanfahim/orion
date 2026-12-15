import { serverApiUrl } from "../api/server-url";

export type PlatformRole = "USER" | "SUPER_ADMIN";

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  image?: string | null;
  platformRole: PlatformRole;
  adminPasswordChangeRequired?: boolean;
}

export interface ServerSession {
  user: SessionUser;
  session: { id: string; userId: string; expiresAt: string; adminBootstrapSession?: boolean };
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
