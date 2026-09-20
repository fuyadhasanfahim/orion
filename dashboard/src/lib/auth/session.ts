import { cache } from "react";
import { cookies } from "next/headers";

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  image?: string | null;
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
