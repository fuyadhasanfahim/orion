// Orion only serves the Bangladesh market today (see MARKET_CURRENCY in
// lib/onboarding-data/data.ts), so the currency symbol is hardcoded here the
// same way — not a generic multi-currency formatter.
export function formatBDT(amount: string): string {
  return `৳${Number(amount).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
}

// Billing amounts always show paisa ("৳18,975.00") so columns line up and a
// printed invoice never looks rounded.
export function formatMoney(amount: string): string {
  return `৳${Number(amount).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** Like formatMoney, but negatives read "−৳500.00" (true minus, before the symbol). */
export function formatSignedMoney(amount: string): string {
  return amount.startsWith("-") ? `−${formatMoney(amount.slice(1))}` : formatMoney(amount);
}
