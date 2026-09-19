import type { MockSession } from "./types";

/**
 * Everything lives in one cookie (not localStorage) so both the browser
 * *and* middleware/server components can read the mock session. This is a
 * demo-only convenience — a real backend would use an httpOnly session token.
 */
export const MOCK_SESSION_COOKIE = "orion_mock_session";
const MAX_AGE = 60 * 60 * 24 * 7; // 7 days

/** Pure parse, safe to call from the edge runtime, server components or the browser. */
export function parseMockSession(raw: string | undefined | null): MockSession | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && parsed.user) {
      return parsed as MockSession;
    }
    return null;
  } catch {
    return null;
  }
}

// Cached by raw cookie string so repeated calls return a stable reference
// when nothing changed — required for safe use with useSyncExternalStore.
let cache: { raw: string | null; parsed: MockSession | null } = { raw: null, parsed: null };

export function getClientMockSession(): MockSession | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(
    new RegExp(`(?:^|; )${MOCK_SESSION_COOKIE}=([^;]*)`),
  );
  const raw = match ? match[1] : null;
  if (raw !== cache.raw) {
    cache = { raw, parsed: raw ? parseMockSession(decodeURIComponent(raw)) : null };
  }
  return cache.parsed;
}

export function setClientMockSession(session: MockSession) {
  if (typeof document === "undefined") return;
  document.cookie = `${MOCK_SESSION_COOKIE}=${encodeURIComponent(
    JSON.stringify(session),
  )}; path=/; max-age=${MAX_AGE}; samesite=lax`;
}

export function clearClientMockSession() {
  if (typeof document === "undefined") return;
  document.cookie = `${MOCK_SESSION_COOKIE}=; path=/; max-age=0; samesite=lax`;
}
