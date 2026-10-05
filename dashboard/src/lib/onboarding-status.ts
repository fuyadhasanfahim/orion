// Tracks onboarding-wizard completion only. Not a security boundary and not
// backed by the database (the Organization model exists, but has no
// onboarded flag yet — see CHECKLIST 2.14). The Better Auth session is the
// only real authentication boundary; this cookie purely decides whether to
// route an authenticated user through the onboarding wizard or straight to
// the dashboard.
export const ONBOARDING_COOKIE = "orion_onboarding_complete";

export function isOnboardingComplete(raw: string | undefined | null): boolean {
  return raw === "1";
}

export function markOnboardingComplete(): void {
  if (typeof document === "undefined") return;
  document.cookie = `${ONBOARDING_COOKIE}=1; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
}
