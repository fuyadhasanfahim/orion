import { cache } from "react";
import { serverApiUrl } from "@orion/shared/api/server-url";

export interface PublicConfig {
  allowSelfSignup: boolean;
  trialDays: number;
  supportPhone: string | null;
  supportEmail: string | null;
}

const FALLBACK: PublicConfig = { allowSelfSignup: false, trialDays: 14, supportPhone: null, supportEmail: null };

/** Platform switches the signed-out pages need (Super Admin → Settings). */
export const getPublicConfig = cache(async (): Promise<PublicConfig> => {
  const apiUrl = serverApiUrl();
  if (!apiUrl) return FALLBACK;
  try {
    const res = await fetch(`${apiUrl}/api/public/config`, { next: { revalidate: 60 } });
    return res.ok ? ((await res.json()) as PublicConfig) : FALLBACK;
  } catch {
    return FALLBACK;
  }
});
