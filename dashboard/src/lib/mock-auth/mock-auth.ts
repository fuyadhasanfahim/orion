import { MARKET_COUNTRY, MARKET_CURRENCY, MARKET_TIMEZONE, MOCK_INVITATION } from "./mock-data";
import {
  clearClientMockSession,
  getClientMockSession,
  setClientMockSession,
} from "./mock-session";
import type { MockInvitation, MockOrganization, MockSession, MockUser } from "./types";

/**
 * A frontend-only stand-in for the real auth API. Every function returns a
 * Promise and simulates latency, so callers (forms) already have the right
 * shape for when Better Auth replaces this module — no page should import
 * from mock-session.ts directly, only from here.
 */

const LATENCY_MS = 650;

function delay<T>(value: T, ms = LATENCY_MS): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), ms));
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- kept to mirror the future real signature
export async function mockFetchInvitation(_token: string): Promise<MockInvitation> {
  return delay({ ...MOCK_INVITATION });
}

export async function mockAcceptInvitation(): Promise<MockInvitation> {
  return delay({ ...MOCK_INVITATION, status: "accepted" as const });
}

export async function mockCreateAccount(input: {
  name: string;
  email: string;
}): Promise<MockSession> {
  const user: MockUser = {
    id: "user-" + Math.random().toString(36).slice(2, 10),
    name: input.name,
    email: input.email,
    role: MOCK_INVITATION.role,
  };
  const session: MockSession = { user, organization: null, onboardingComplete: false };
  return delay(session);
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- kept to mirror the future real signature
export async function mockSendOtp(_email: string): Promise<{ expiresInSeconds: number }> {
  return delay({ expiresInSeconds: 60 }, 400);
}

/** Mock rule: any well-formed 6-digit code is accepted. */
export async function mockVerifyOtp(code: string): Promise<boolean> {
  return delay(/^\d{6}$/.test(code));
}

export async function mockCompleteOnboarding(
  organization: MockOrganization,
): Promise<MockSession> {
  const current = getClientMockSession();
  if (!current) throw new Error("No session to complete onboarding for.");
  const session: MockSession = { ...current, organization, onboardingComplete: true };
  setClientMockSession(session);
  return delay(session);
}

/** Mock rule: any non-empty, valid-looking email/password signs in — an existing account. */
export async function mockSignIn(input: {
  email: string;
  password: string;
}): Promise<MockSession> {
  const user: MockUser = {
    id: "user-" + Math.random().toString(36).slice(2, 10),
    name: input.email.split("@")[0].replace(/[._-]/g, " "),
    email: input.email,
    role: "OWNER",
  };
  const session: MockSession = {
    user,
    organization: {
      id: "org-aurelia",
      name: "The Aurelia Hotel",
      country: MARKET_COUNTRY,
      city: "Dhaka",
      address: "1 Aurelia Plaza",
      currency: MARKET_CURRENCY,
      timezone: MARKET_TIMEZONE,
      teamSize: "11–50",
    },
    onboardingComplete: true,
  };
  setClientMockSession(session);
  return delay(session);
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- kept to mirror the future real signature
export async function mockRequestPasswordReset(_email: string): Promise<void> {
  await delay(undefined, 500);
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- kept to mirror the future real signature
export async function mockResetPassword(_newPassword: string): Promise<void> {
  await delay(undefined, 500);
}

export function mockPersistAccountSession(session: MockSession) {
  setClientMockSession(session);
}

export function mockSignOut() {
  clearClientMockSession();
}

/** Wipes the mock session entirely — the "reset the mock state for testing" escape hatch. */
export function resetMockAuth() {
  clearClientMockSession();
}

export { getClientMockSession } from "./mock-session";
