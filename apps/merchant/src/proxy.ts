import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";
import { fetchServerSession } from "@orion/shared/auth/session";

// Reachable without a session — these are the pages that get someone *to* a
// session (sign in, invitation, account creation, its email verification, or
// password recovery). `/onboarding` is intentionally NOT here: it requires an
// authenticated user, it's just not a *complete* one yet.
const PRE_SESSION_PATHS = ["/sign-in", "/invitation", "/create-account", "/verify-email", "/forgot-password"];

/**
 * Check for a cookie optimistically when routing to protected pages.
 * Real authorization happens server-side in each protected layout:
 * - `(merchant)` resolves a real OrganizationMembership (@/lib/tenant/context)
 *   and redirects to /onboarding itself when there isn't one, or while the
 *   owner hasn't finished setup (Organization.onboardedAt, from the API).
 */
export async function proxy(request: NextRequest) {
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
    // An expired cookie can still be present after a protected layout sends
    // the user to sign-in. Validate it before redirecting back to the app.
    const session = await fetchServerSession(request.cookies.toString());
    if (!session) return NextResponse.next();

    // Let the account-access message render after the dashboard sends an admin back.
    if (pathname === "/sign-in" && request.nextUrl.searchParams.get("reason") === "merchant-required"
      && session.user.platformRole === "SUPER_ADMIN") {
      return NextResponse.next();
    }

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
