import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { getPublicSupabaseConfig } from '@/lib/supabase/config';
import type { Database } from '@/lib/supabase/database.types';

async function createSupabaseClient(persistCookies: boolean) {
  const { url, key } = getPublicSupabaseConfig();
  const cookieStore = await cookies();

  return createServerClient<Database>(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        // Server Components are read-only; middleware and route handlers persist refreshed tokens.
        if (!persistCookies) return;
        cookiesToSet.forEach(({ name, value, options }) => {
          cookieStore.set(name, value, options);
        });
      },
    },
  });
}

export function createSupabaseServerClient() {
  return createSupabaseClient(false);
}

export function createSupabaseRouteClient() {
  return createSupabaseClient(true);
}
