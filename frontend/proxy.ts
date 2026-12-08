import createMiddleware from 'next-intl/middleware';
import { NextResponse, type NextRequest } from 'next/server';
import { routing } from './navigation';

const intlMiddleware = createMiddleware(routing);

function extractLocale(pathname: string): string {
  const segments = pathname.split('/').filter(Boolean);
  if (segments.length > 0 && routing.locales.includes(segments[0] as any)) {
    return segments[0];
  }
  return routing.defaultLocale;
}

function stripLocale(pathname: string): string {
  const segments = pathname.split('/').filter(Boolean);
  if (segments.length > 0 && routing.locales.includes(segments[0] as any)) {
    return '/' + segments.slice(1).join('/');
  }
  return pathname;
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const cleanPath = stripLocale(pathname);

  // Server-side guard for admin routes (blocks unauthenticated rendering before client JS loads)
  const isAdminRoute = cleanPath === '/admin' || cleanPath.startsWith('/admin/');
  const isAdminLogin = cleanPath === '/admin/login' || cleanPath === '/admin/login/';

  if (isAdminRoute && !isAdminLogin) {
    const adminToken = request.cookies.get('admin_token')?.value;
    if (!adminToken) {
      const locale = extractLocale(pathname);
      const loginUrl = new URL(`/${locale}/admin/login`, request.url);
      return NextResponse.redirect(loginUrl);
    }
  }

  return intlMiddleware(request);
}

export default proxy;

export const config = {
  // Match all pathnames except for
  // - … if they contain a dot, e.g. `favicon.ico`
  // - api routes
  // - _next (internal paths)
  // - static files (e.g. `public` folder)
  matcher: ['/((?!api|_next|_vercel|.*\\..*).*)']
};
