import { bn } from "./bn.ts";

// UI translation. The English text is the key: t("Reservations") looks it up
// in the Bangla dictionary and falls back to the English when a string isn't
// translated yet, so screens can be translated one at a time. Placeholders
// are {name}: t('{count} rooms', { count: 3 }).
// Kept free of React and path aliases so it runs under node:test.

export type Locale = "en" | "bn";
export const LOCALES: { value: Locale; label: string }[] = [
  { value: "en", label: "English" },
  { value: "bn", label: "বাংলা" },
];
export const LOCALE_COOKIE = "orion_locale";

export type Vars = Record<string, string | number>;

export function isLocale(value: unknown): value is Locale {
  return value === "en" || value === "bn";
}

export function translate(locale: Locale, text: string, vars?: Vars): string {
  const template = locale === "bn" ? (bn[text] ?? text) : text;
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) => (name in vars ? String(vars[name]) : match));
}

/**
 * Marks a string kept in data (a nav label, a status name) as translatable;
 * it's translated where it's shown, with t(). Returns it unchanged — it only
 * exists so the dictionary test can find every string that needs Bangla.
 */
export const msg = (text: string): string => text;
