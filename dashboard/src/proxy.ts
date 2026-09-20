import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";
import { ONBOARDING_COOKIE, isOnboardingComplete } from "@/lib/onboarding-status";

// Reachable without a session — these are the pages that get someone *to* a
// session (sign in, invitation, account creation, its email verification, or
// password recovery). `/onboarding` is intentionally NOT here: it requires an
// authenticated user, it's just not a *complete* one yet.
const PRE_SESSION_PATHS = ["/sign-in", "/invitation", "/create-account", "/verify-email", "/forgot-password"];

// Reachable regardless of auth state — the standalone design-system showcase
// and the backend-connectivity check used during frontend/backend wiring.
const PUBLIC_PATHS = ["/foundation", "/dev"];

/**
 * Optimistic auth check only — `getSessionCookie` confirms a session cookie
 * exists and is well-formed, it does not validate it against the database
 * (that would mean a network round trip to the backend on every navigation).
 * The protected dashboard layout performs the real, database-backed check
 * via Better Auth's `get-session` endpoint and redirects if the cookie turns
 * out to be stale or invalid — this is Better Auth's documented pattern for
 * a separate-origin backend.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (PUBLIC_PATHS.some((path) => pathname.startsWith(path))) {
    return NextResponse.next();
  }

  const hasSession = Boolean(getSessionCookie(request));
  const isPreSessionPath = PRE_SESSION_PATHS.some((path) => pathname.startsWith(path));
  const isOnboardingPath = pathname.startsWith("/onboarding");

  if (!hasSession) {
    // No real Better Auth session: onboarding is off-limits, same as the
    // dashboard. `onboarding-status` is a UX cookie, never an auth check.
    if (isPreSessionPath) return NextResponse.next();
    const url = request.nextUrl.clone();
    url.pathname = "/sign-in";
    return NextResponse.redirect(url);
  }

  const onboardingComplete = isOnboardingComplete(request.cookies.get(ONBOARDING_COOKIE)?.value);

  if (!onboardingComplete) {
    if (isOnboardingPath) return NextResponse.next();
    const url = request.nextUrl.clone();
    url.pathname = "/onboarding";
    return NextResponse.redirect(url);
  }

  if (isPreSessionPath || isOnboardingPath) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|webp)$).*)"],
};
