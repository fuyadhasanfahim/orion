import { NextResponse, type NextRequest } from "next/server";
import { MOCK_SESSION_COOKIE, parseMockSession } from "@/lib/mock-auth/mock-session";

const AUTH_PATHS = [
  "/sign-in",
  "/invitation",
  "/create-account",
  "/verify-email",
  "/onboarding",
  "/forgot-password",
];

// Reachable regardless of auth state — the standalone design-system showcase
// and the backend-connectivity check used during frontend/backend wiring.
const PUBLIC_PATHS = ["/foundation", "/dev"];

/**
 * Frontend-only UX simulation, not a security boundary — this exists purely
 * so the mock authentication flow behaves like a real app while there's no
 * backend yet. It reads a plain (non-httpOnly) cookie set by the browser.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (PUBLIC_PATHS.some((path) => pathname.startsWith(path))) {
    return NextResponse.next();
  }

  const session = parseMockSession(request.cookies.get(MOCK_SESSION_COOKIE)?.value);
  const isAuthPath = AUTH_PATHS.some((path) => pathname.startsWith(path));

  if (!session) {
    if (isAuthPath) return NextResponse.next();
    const url = request.nextUrl.clone();
    url.pathname = "/sign-in";
    return NextResponse.redirect(url);
  }

  if (!session.onboardingComplete) {
    if (pathname.startsWith("/onboarding") || pathname.startsWith("/verify-email")) {
      return NextResponse.next();
    }
    const url = request.nextUrl.clone();
    url.pathname = "/onboarding";
    return NextResponse.redirect(url);
  }

  if (isAuthPath) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|webp)$).*)"],
};
