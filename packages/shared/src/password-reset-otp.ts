import { api } from "./api/client";

// Mirrors server/src/modules/password-reset-otp/password-reset-otp.rate-limiter.ts
// — the server is the sole source of truth for these numbers.
export interface PasswordResetOtpStatus {
  limit: number;
  used: number;
  remaining: number;
  retryAt: string;
  timezone: string;
}

export function isPasswordResetOtpRateLimitError(
  error: unknown,
): error is Partial<PasswordResetOtpStatus> & { code: string; message?: string } {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "PASSWORD_RESET_OTP_RATE_LIMITED"
  );
}

export function fetchPasswordResetOtpStatus(email: string): Promise<PasswordResetOtpStatus> {
  return api.get<PasswordResetOtpStatus>(
    `/api/password-reset-otp/status?email=${encodeURIComponent(email)}`,
  );
}

/** e.g. "21 September 2026, 12:00 AM" — always rendered in Asia/Dhaka, never the browser's local zone. */
export function formatRetryAt(retryAt: string, timezone: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(retryAt));
}
