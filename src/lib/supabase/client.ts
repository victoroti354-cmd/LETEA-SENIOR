'use client';

import { createBrowserClient } from '@supabase/ssr';
import { getPublicSupabaseConfig } from '@/lib/supabase/config';
import type { Database } from '@/lib/supabase/database.types';

export function createSupabaseBrowserClient() {
  const { url, key } = getPublicSupabaseConfig();
  return createBrowserClient<Database>(url, key);
}
