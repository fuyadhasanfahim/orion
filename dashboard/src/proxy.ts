import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

// Reachable without a session — these are the pages that get someone *to* a
// session (sign in, invitation, account creation, its email verification, or
// password recovery). `/onboarding` is intentionally NOT here: it requires an
// authenticated user, it's just not a *complete* one yet.
const PRE_SESSION_PATHS = ["/sign-in", "/invitation", "/create-account", "/verify-email", "/forgot-password"];

/**
 * Optimistic auth check only — `getSessionCookie` confirms a session cookie
 * exists and is well-formed, it does not validate it against the database
 * (that would mean a network round trip to the backend on every navigation).
 * Real authorization happens server-side in each protected layout:
 * - `(tenant)` resolves a real OrganizationMembership (@/lib/tenant/context)
 *   and redirects to /onboarding itself when there isn't one. The
 *   `orion_onboarding_complete` cookie is a UX convenience only — this proxy
 *   deliberately does not route on it, since it can be stale relative to the
 *   real membership (e.g. present for a Super Admin, who has no hotel) and
 *   routing on it here previously caused a "/" <-> "/onboarding" loop.
 * - `(super-admin)` resolves the real `platformRole` (@/lib/auth/session).
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const hasSession = Boolean(getSessionCookie(request));
  // Exact segment match, not a raw prefix check — `startsWith` alone would
  // treat "/invitations" (the tenant Invitation Directory) as a match for
  // the pre-session "/invitation" page and misroute it here.
  const isPreSessionPath = PRE_SESSION_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  );

  if (!hasSession) {
    if (isPreSessionPath) return NextResponse.next();
    const url = request.nextUrl.clone();
    url.pathname = "/sign-in";
    return NextResponse.redirect(url);
  }

  if (isPreSessionPath) {
    const url = request.nextUrl.clone();
    // Already signed in and invited to (another) hotel: accept it as this
    // account rather than being bounced to the dashboard.
    url.pathname = pathname === "/invitation" && url.searchParams.get("token") ? "/join" : "/dashboard";
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|webp)$).*)"],
};
