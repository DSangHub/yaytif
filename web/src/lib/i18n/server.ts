import { cookies } from 'next/headers';
import {
  DEFAULT_LOCALE,
  getDictionary,
  getLocaleDir,
  resolveLocale,
  type Dictionary,
  type LocaleCode,
} from '@/lib/i18n';
import { LOCALE_COOKIE } from '@/lib/i18n/constants';

export async function resolveRequestLocale(
  searchParams?: { lang?: string | string[] },
): Promise<LocaleCode> {
  const fromQuery = Array.isArray(searchParams?.lang)
    ? searchParams?.lang[0]
    : searchParams?.lang;

  if (fromQuery) {
    return resolveLocale(fromQuery);
  }

  const jar = await cookies();
  return resolveLocale(jar.get(LOCALE_COOKIE)?.value);
}

export async function loadMessages(
  searchParams?: { lang?: string | string[] },
): Promise<{ locale: LocaleCode; dict: Dictionary; dir: 'ltr' | 'rtl' }> {
  const locale = await resolveRequestLocale(searchParams);
  return {
    locale,
    dict: getDictionary(locale),
    dir: getLocaleDir(locale),
  };
}
