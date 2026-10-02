import { cookies } from "next/headers";
import { LOCALE_COOKIE, isLocale, translate, type Locale, type Vars } from "./translate";

export async function getLocale(): Promise<Locale> {
  const value = (await cookies()).get(LOCALE_COOKIE)?.value;
  return isLocale(value) ? value : "en";
}

/** For server components and metadata. */
export async function getT() {
  const locale = await getLocale();
  return (text: string, vars?: Vars) => translate(locale, text, vars);
}
