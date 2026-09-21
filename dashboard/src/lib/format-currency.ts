// Orion only serves the Bangladesh market today (see MARKET_CURRENCY in
// lib/onboarding-data/data.ts), so the currency symbol is hardcoded here the
// same way — not a generic multi-currency formatter.
export function formatBDT(amount: string): string {
  return `৳${Number(amount).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
}
