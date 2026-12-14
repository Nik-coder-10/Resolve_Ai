import { NextRequest, NextResponse } from 'next/server';
import { TOKEN_COOKIE, verifyToken } from '@/lib/auth/jwt';
import { updateSession } from '@/utils/supabase/middleware';

const PUBLIC_API = [
  /^\/api\/health$/,
  /^\/api\/auth\/(register|login)$/,
  /^\/api\/auth\/password\/(request|reset)$/,
  /^\/api\/products(\/|$)/,
  /^\/api\/categories(\/|$)/,
  /^\/api\/chatbot\/(message|intents)$/,
];

const STAFF_API = [/^\/api\/admin(\/|$)/, /^\/api\/team(\/|$)/];

function isPublicApi(path: string) {
  return PUBLIC_API.some((re) => re.test(path));
}
function isStaffApi(path: string) {
  return STAFF_API.some((re) => re.test(path));
}

async function handleShopverse(req: NextRequest): Promise<NextResponse> {
  const { pathname } = req.nextUrl;
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ||
    req.cookies.get(TOKEN_COOKIE)?.value;
  const payload = token ? await verifyToken(token) : null;

  // --- API routes ---------------------------------------------------------
  if (pathname.startsWith('/api/')) {
    if (isPublicApi(pathname)) return NextResponse.next();
    if (!payload) {
      return NextResponse.json(
        { success: false, message: 'Authentication required', error: { code: 'UNAUTHORIZED' } },
        { status: 401 },
      );
    }
    if (isStaffApi(pathname) && payload.role !== 'ADMIN' && payload.role !== 'SUPPORT_AGENT') {
      return NextResponse.json(
        { success: false, message: 'Insufficient permissions', error: { code: 'FORBIDDEN' } },
        { status: 403 },
      );
    }
    return NextResponse.next();
  }

  // --- Admin pages --------------------------------------------------------
  // /admin/login is the staff-only portal sign-in; it must be reachable
  // while logged out (the page itself enforces ADMIN/SUPPORT_AGENT roles).
  if (pathname === '/admin/login') {
    return NextResponse.next();
  }
  if (pathname.startsWith('/admin')) {
    if (!payload || (payload.role !== 'ADMIN' && payload.role !== 'SUPPORT_AGENT')) {
      const url = new URL('/admin/login', req.url);
      url.searchParams.set('next', pathname);
      return NextResponse.redirect(url);
    }
    return NextResponse.next();
  }

  // --- Account pages ------------------------------------------------------
  if (
    pathname.startsWith('/account') ||
    pathname.startsWith('/checkout') ||
    pathname.startsWith('/assistant')
  ) {
    if (!payload) {
      const url = new URL('/login', req.url);
      url.searchParams.set('next', pathname);
      return NextResponse.redirect(url);
    }
    return NextResponse.next();
  }

  return NextResponse.next();
}

/**
 * Runs Shopverse's own JWT/RBAC gating, then forwards any refreshed
 * Supabase session cookies onto the response. Supabase is additive here:
 * Shopverse auth (Prisma + JWT) remains the source of truth for the store,
 * and updateSession is a safe no-op when Supabase env vars are absent.
 */
export async function middleware(req: NextRequest) {
  const supabaseResponse = await updateSession(req);
  const response = await handleShopverse(req);
  for (const cookie of supabaseResponse.cookies.getAll()) {
    response.cookies.set(cookie.name, cookie.value, cookie);
  }
  return response;
}

export const config = {
  matcher: [
    '/api/:path*',
    '/admin/:path*',
    '/account/:path*',
    '/checkout/:path*',
    // Supabase session refresh also runs on public pages so server/client
    // helpers always see a fresh session when one exists.
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
