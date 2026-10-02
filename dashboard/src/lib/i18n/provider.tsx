"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { LOCALE_COOKIE, translate, type Locale, type Vars } from "./translate";

const LocaleContext = React.createContext<Locale>("en");

/** The locale comes from the cookie on the server, so both renders agree. */
export function I18nProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>;
}

export function useLocale(): Locale {
  return React.useContext(LocaleContext);
}

/** t(englishText, vars) in the viewer's language. */
export function useT() {
  const locale = useLocale();
  return React.useCallback((text: string, vars?: Vars) => translate(locale, text, vars), [locale]);
}

/** Switch language: remember it for a year and re-render server components. */
export function useSetLocale() {
  const router = useRouter();
  return (locale: Locale) => {
    document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=31536000; samesite=lax`;
    router.refresh();
  };
}
