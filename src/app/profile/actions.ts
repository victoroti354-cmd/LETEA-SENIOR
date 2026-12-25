'use server';

import { revalidatePath } from 'next/cache';
import type { SchoolRole } from '@/lib/school-domain';
import { requireSchoolRole } from '@/lib/supabase/auth';

const profileRoles: SchoolRole[] = [
  'admin',
  'system_super_admin',
  'principal_admin',
  'academics_admin',
  'hod',
  'finance_admin',
  'admissions_admin',
  'deputy_principal',
  'ict_admin',
  'teacher',
  'student',
  'parent',
];

export type ProfileUpdateState = { error?: string; success?: string };

export async function updateOwnProfile(
  _previousState: ProfileUpdateState,
  formData: FormData,
): Promise<ProfileUpdateState> {
  const { user, profile, supabase } = await requireSchoolRole(profileRoles);
  const fullName = String(formData.get('full_name') ?? '').replace(/\s+/g, ' ').trim();
  const phone = String(formData.get('phone') ?? '').trim();

  if (fullName.length < 2 || fullName.length > 120 || /[\u0000-\u001f\u007f]/.test(fullName)) {
    return { error: 'Enter a name between 2 and 120 characters.' };
  }
  if (phone.length > 32 || (phone && (!/^[+()\d\s.-]+$/.test(phone) || phone.replace(/\D/g, '').length < 7 || phone.replace(/\D/g, '').length > 15))) {
    return { error: 'Enter a valid phone number with 7 to 15 digits, or leave it blank.' };
  }

  const { data, error } = await supabase.from('profiles')
    .update({ full_name: fullName, phone: phone || null })
    .eq('id', user.id)
    .select('id')
    .maybeSingle();
  if (error) {
    console.error('[profile-update] Could not update own profile', { code: error.code, message: error.message });
    return { error: `Could not save your profile: ${error.message}` };
  }
  if (!data) return { error: 'Your profile was not updated. Reload and try again.' };

  revalidatePath('/profile');
  revalidatePath(profile.role === 'parent' ? '/parent' : profile.role === 'student' ? '/student' : profile.role === 'teacher' ? '/teacher' : '/system-admin');
  return { success: 'Your account profile has been updated.' };
}
