import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { LOCALE_COOKIE } from '@/lib/i18n/constants';

const LOCALE_CODES = new Set(['en', 'pt-BR', 'es', 'fr', 'sw', 'ar']);

export function middleware(request: NextRequest) {
  const response = NextResponse.next();
  const lang = request.nextUrl.searchParams.get('lang');

  if (lang && LOCALE_CODES.has(lang)) {
    response.cookies.set(LOCALE_COOKIE, lang, {
      path: '/',
      maxAge: 60 * 60 * 24 * 365,
      sameSite: 'lax',
    });
  }

  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
