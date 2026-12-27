import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { getPublicSupabaseConfig, supabaseConfigIncomplete, supabaseConfigured } from '@/lib/supabase/config';
import type { Database } from '@/lib/supabase/database.types';
import { isSchoolRole, portalForRole } from '@/lib/school-domain';

export async function middleware(request: NextRequest) {
  if (/^\/system-admin\/login\/?$/.test(request.nextUrl.pathname)) {
    return NextResponse.redirect(new URL('/access/super-admin/login', request.url));
  }
  const isPrivateAdminLogin = /^\/access\/super-admin\/login\/?$/.test(request.nextUrl.pathname);
  if (isPrivateAdminLogin) return NextResponse.next();
  const loginPath = request.nextUrl.pathname.startsWith('/system-admin') ? '/access/super-admin/login' : '/login';

  if (!supabaseConfigured) {
    const response = NextResponse.next();
    return supabaseConfigIncomplete
      ? redirectWithCookies(request, response, `${loginPath}?error=config`)
      : response;
  }

  const { url, key } = getPublicSupabaseConfig();
  let response = NextResponse.next({ request });
  const supabase = createServerClient<Database>(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) {
    return redirectWithCookies(request, response, loginPath);
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('role, is_active')
    .eq('id', userData.user.id)
    .maybeSingle();

  if (profileError) {
    console.error('School portal role lookup failed.', profileError.message);
    return redirectWithCookies(request, response, '/login?error=profile');
  }
  if (!profile || !isSchoolRole(profile.role)) {
    return redirectWithCookies(request, response, '/login?error=profile');
  }
  if (!profile.is_active) {
    return redirectWithCookies(request, response, '/login?error=inactive');
  }

  const portalPath = portalForRole[profile.role];
  if (!request.nextUrl.pathname.startsWith(portalPath)) {
    return redirectWithCookies(request, response, portalPath);
  }
  return response;
}

function redirectWithCookies(request: NextRequest, response: NextResponse, path: string) {
  const redirectResponse = NextResponse.redirect(new URL(path, request.url));
  response.cookies.getAll().forEach((cookie) => redirectResponse.cookies.set(cookie));
  return redirectResponse;
}

export const config = {
  matcher: [
    '/system-admin/:path*',
    '/admin/:path*',
    '/academics-admin/:path*',
    '/hod/:path*',
    '/finance-admin/:path*',
    '/admissions-admin/:path*',
    '/deputy-principal/:path*',
    '/ict-admin/:path*',
    '/teacher/:path*',
    '/student/:path*',
    '/parent/:path*',
  ],
};
