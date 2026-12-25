import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/supabase/database.types';

export type AcademicClass = {
  id: string;
  name: string;
  stream: string | null;
  grade_level: string | null;
  academic_year_id: string;
  is_active: boolean;
};

const activeClassColumns = 'id,name,stream,grade_level,academic_year_id,is_active';
const legacyClassColumns = 'id,name,stream,grade_level,academic_year_id';

export async function loadActiveAcademicClasses(
  supabase: SupabaseClient<Database>,
  gradeLevel?: string,
): Promise<{ classes: AcademicClass[]; schemaPending: boolean }> {
  const activeQuery = supabase.from('classes').select(activeClassColumns);
  const activeResult = gradeLevel
    ? await activeQuery.eq('grade_level', gradeLevel).eq('is_active', true).order('name')
    : await activeQuery.eq('is_active', true).order('name');

  if (!activeResult.error) {
    return { classes: activeResult.data ?? [], schemaPending: false };
  }
  if (activeResult.error.code !== '42703' || !activeResult.error.message.includes('is_active')) {
    throw new Error(`Could not load academic classes: ${activeResult.error.message}`);
  }

  const legacyQuery = supabase.from('classes').select(legacyClassColumns);
  const legacyResult = gradeLevel
    ? await legacyQuery.eq('grade_level', gradeLevel).order('name')
    : await legacyQuery.order('name');
  if (legacyResult.error) {
    throw new Error(`Could not load classes using the pre-migration schema: ${legacyResult.error.message}`);
  }

  return {
    classes: (legacyResult.data ?? []).map((classRow) => ({ ...classRow, is_active: true })),
    schemaPending: true,
  };
}
