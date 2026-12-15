import { ar } from './dictionaries/ar';
import { en } from './dictionaries/en';
import { es } from './dictionaries/es';
import { fr } from './dictionaries/fr';
import { ptBR } from './dictionaries/pt-BR';
import { sw } from './dictionaries/sw';
import type { Dictionary, LocaleCode } from './types';

export type { Dictionary, LocaleCode };

export interface LocaleOption {
  code: LocaleCode;
  label: string;
  dir: 'ltr' | 'rtl';
}

export const LOCALES: LocaleOption[] = [
  { code: 'en', label: 'English', dir: 'ltr' },
  { code: 'pt-BR', label: 'Português', dir: 'ltr' },
  { code: 'es', label: 'Español', dir: 'ltr' },
  { code: 'fr', label: 'Français', dir: 'ltr' },
  { code: 'sw', label: 'Kiswahili', dir: 'ltr' },
  { code: 'ar', label: 'العربية', dir: 'rtl' },
];

const dictionaries: Record<LocaleCode, Dictionary> = {
  en,
  'pt-BR': ptBR,
  es,
  fr,
  sw,
  ar,
};

export const DEFAULT_LOCALE: LocaleCode = 'en';

export function isLocaleCode(value: string | undefined | null): value is LocaleCode {
  return !!value && Object.prototype.hasOwnProperty.call(dictionaries, value);
}

export function resolveLocale(raw: string | undefined | null): LocaleCode {
  if (!raw) {
    return DEFAULT_LOCALE;
  }

  if (isLocaleCode(raw)) {
    return raw;
  }

  const normalized = raw.trim();
  if (isLocaleCode(normalized)) {
    return normalized;
  }

  const base = normalized.split(/[-_]/)[0]?.toLowerCase();
  if (base === 'pt') {
    return 'pt-BR';
  }
  if (base === 'es' || base === 'fr' || base === 'sw' || base === 'ar' || base === 'en') {
    return base;
  }

  return DEFAULT_LOCALE;
}

export function getDictionary(locale: LocaleCode): Dictionary {
  return dictionaries[locale] ?? dictionaries.en;
}

export function getLocaleDir(locale: LocaleCode): 'ltr' | 'rtl' {
  return LOCALES.find((item) => item.code === locale)?.dir ?? 'ltr';
}

export function withLang(path: string, locale: LocaleCode): string {
  const [pathname, existingQuery = ''] = path.split('?');
  const params = new URLSearchParams(existingQuery);
  if (locale === DEFAULT_LOCALE) {
    params.delete('lang');
  } else {
    params.set('lang', locale);
  }
  const query = params.toString();
  return query ? `${pathname}?${query}` : pathname;
}
