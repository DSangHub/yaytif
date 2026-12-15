import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { Sora } from 'next/font/google';
import type { ReactNode } from 'react';
import { LOCALE_COOKIE } from '@/lib/i18n/constants';
import { getDictionary, getLocaleDir, resolveLocale } from '@/lib/i18n';
import './globals.css';

const sora = Sora({
  subsets: ['latin'],
  variable: '--font-yaytif',
  display: 'swap',
  weight: ['400', '600', '700'],
});

export async function generateMetadata(): Promise<Metadata> {
  const jar = await cookies();
  const locale = resolveLocale(jar.get(LOCALE_COOKIE)?.value);
  const dict = getDictionary(locale);

  return {
    title: dict.meta.title,
    description: dict.meta.description,
  };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const jar = await cookies();
  const locale = resolveLocale(jar.get(LOCALE_COOKIE)?.value);
  const dir = getLocaleDir(locale);

  return (
    <html lang={locale} dir={dir} className={sora.variable}>
      <body className="min-h-screen font-sans antialiased">{children}</body>
    </html>
  );
}
