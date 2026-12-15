// API URL for server-side requests.
export function serverApiUrl(): string | undefined {
  return process.env.INTERNAL_API_URL || process.env.NEXT_PUBLIC_API_URL;
}
