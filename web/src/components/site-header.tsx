import { LOCALES, withLang, type Dictionary, type LocaleCode } from '@/lib/i18n';

interface SiteHeaderProps {
  dict: Dictionary;
  locale: LocaleCode;
  pathname?: string;
}

const NAV_ITEMS = [
  { href: '/alerts', key: 'alerts' as const },
  { href: '/wallet', key: 'wallet' as const },
  { href: '/payouts', key: 'payouts' as const },
  { href: '/advertisers', key: 'advertisers' as const },
  { href: '/privacy', key: 'privacy' as const },
];

export function SiteHeader({ dict, locale, pathname = '/' }: SiteHeaderProps) {
  return (
    <header className="border-b border-white/10 bg-slate-950/70 backdrop-blur-md">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
        <a
          href={withLang('/', locale)}
          className="font-display text-xl font-semibold tracking-tight text-emerald-300"
        >
          {dict.brand.name}
        </a>

        <nav className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-slate-300">
          {NAV_ITEMS.map((item) => (
            <a
              key={item.href}
              href={withLang(item.href, locale)}
              className={
                pathname === item.href
                  ? 'text-white'
                  : 'transition-colors hover:text-white'
              }
            >
              {dict.nav[item.key]}
            </a>
          ))}
        </nav>

        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
          <span className="sr-only">{dict.common.language}</span>
          {LOCALES.map((item) => (
            <a
              key={item.code}
              href={withLang(pathname, item.code)}
              hrefLang={item.code}
              className={
                item.code === locale
                  ? 'rounded-sm bg-emerald-500/20 px-2 py-1 text-emerald-200'
                  : 'rounded-sm px-2 py-1 transition-colors hover:bg-white/5 hover:text-slate-200'
              }
            >
              {item.label}
            </a>
          ))}
        </div>
      </div>
    </header>
  );
}
