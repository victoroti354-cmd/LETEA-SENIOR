import { NextResponse } from 'next/server';
import { supabaseConfigured } from '@/lib/supabase/config';
import { createSupabaseRouteClient } from '@/lib/supabase/server';

function getRequestOrigin(request: Request): string | null {
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  if (!host) return null;
  const protocol = request.headers.get('x-forwarded-proto')?.split(',')[0].trim()
    ?? new URL(request.url).protocol.slice(0, -1);
  try {
    return new URL(`${protocol}://${host}`).origin;
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  const origin = getRequestOrigin(request) ?? new URL(request.url).origin;
  return NextResponse.redirect(new URL(supabaseConfigured ? '/login' : '/', origin));
}

export async function POST(request: Request) {
  const origin = request.headers.get('origin');
  if (!origin) return new NextResponse('Invalid request origin.', { status: 403 });
  let originUrl: URL;
  try {
    originUrl = new URL(origin);
  } catch {
    return new NextResponse('Invalid request origin.', { status: 403 });
  }
  if (originUrl.origin !== getRequestOrigin(request)) {
    return new NextResponse('Invalid request origin.', { status: 403 });
  }
  if (!supabaseConfigured) return NextResponse.redirect(new URL('/login', originUrl.origin), 303);
  const supabase = await createSupabaseRouteClient();
  const { error } = await supabase.auth.signOut();
  if (error) {
    console.error('School portal sign-out failed.', error.message);
    return NextResponse.redirect(new URL('/login?error=signout', originUrl.origin), 303);
  }
  return NextResponse.redirect(new URL('/login', originUrl.origin), 303);
}
