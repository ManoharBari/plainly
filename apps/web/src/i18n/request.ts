import { cookies } from "next/headers";
import type { AbstractIntlMessages } from "next-intl";
import { getRequestConfig } from "next-intl/server";
import { LanguageSchema, type Language } from "@plainly/shared";

export const SUPPORTED_LOCALES: readonly Language[] = ["en", "hi", "mr"] as const;

export default getRequestConfig(async () => {
  const cookieStore = await cookies();
  const rawLocale = cookieStore.get("NEXT_LOCALE")?.value;
  const parsed = LanguageSchema.safeParse(rawLocale);
  const locale: Language = parsed.success ? parsed.data : "en";

  const messages = (await import(`../messages/${locale}.json`)).default as AbstractIntlMessages;

  return {
    locale,
    messages,
  };
});
