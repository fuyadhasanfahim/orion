/**
 * Base URL for calls the Next.js server makes to the API. Inside Docker the
 * browser-facing NEXT_PUBLIC_API_URL (e.g. http://localhost:5050) points at
 * the dashboard container itself, so the server uses INTERNAL_API_URL
 * (e.g. http://server:5050) when it's set.
 */
export function serverApiUrl(): string | undefined {
  return process.env.INTERNAL_API_URL || process.env.NEXT_PUBLIC_API_URL;
}
