import type { ReactNode } from 'react';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import type { Dictionary, LocaleCode } from '@/lib/i18n';

interface PageShellProps {
  dict: Dictionary;
  locale: LocaleCode;
  dir: 'ltr' | 'rtl';
  pathname: string;
  children: ReactNode;
}

export function PageShell({
  dict,
  locale,
  dir,
  pathname,
  children,
}: PageShellProps) {
  return (
    <div dir={dir} className="flex min-h-screen flex-col">
      <SiteHeader dict={dict} locale={locale} pathname={pathname} />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 sm:px-6">
        {children}
      </main>
      <SiteFooter dict={dict} />
    </div>
  );
}
