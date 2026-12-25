'use server';

import { revalidatePath } from 'next/cache';
import { requireSchoolRole } from '@/lib/supabase/auth';

export async function createStaff(formData: FormData) {
  const { supabase } = await requireSchoolRole(['principal_admin', 'admin']);
  const profileId = String(formData.get('profile_id') ?? '').trim();
  const staffNumber = String(formData.get('staff_number') ?? '').trim();
  const employmentType = String(formData.get('employment_type') ?? 'non-teaching');
  const department = String(formData.get('department') ?? '').trim() || null;
  const jobTitle = String(formData.get('job_title') ?? '').trim() || null;
  const employmentStatus = String(formData.get('employment_status') ?? 'active');
  const phone = String(formData.get('phone') ?? '').trim() || null;
  const email = String(formData.get('email') ?? '').trim() || null;
  const qualifications = String(formData.get('qualifications') ?? '').trim() || null;
  const employmentHistory = String(formData.get('employment_history') ?? '').trim() || null;

  if (!profileId || !staffNumber) throw new Error('Profile and staff number are required.');
  if (!['teaching', 'non-teaching'].includes(employmentType)) throw new Error('Invalid employment type.');

  const { error } = await supabase.from('staff').insert({
    profile_id: profileId,
    staff_number: staffNumber,
    employment_type: employmentType,
    department,
    job_title: jobTitle,
    employment_status: employmentStatus,
    phone,
    email,
    qualifications,
    employment_history: employmentHistory,
  });
  if (error) throw new Error(error.message);
  revalidatePath('/admin/staff');
}

export async function updateStaff(formData: FormData) {
  const { supabase } = await requireSchoolRole(['principal_admin', 'admin']);
  const id = String(formData.get('id') ?? '').trim();
  if (!id) throw new Error('Staff record is required.');

  const { error } = await supabase.from('staff').update({
    staff_number: String(formData.get('staff_number') ?? '').trim(),
    employment_type: String(formData.get('employment_type') ?? 'non-teaching'),
    department: String(formData.get('department') ?? '').trim() || null,
    job_title: String(formData.get('job_title') ?? '').trim() || null,
    employment_status: String(formData.get('employment_status') ?? 'active'),
    phone: String(formData.get('phone') ?? '').trim() || null,
    email: String(formData.get('email') ?? '').trim() || null,
    qualifications: String(formData.get('qualifications') ?? '').trim() || null,
    employment_history: String(formData.get('employment_history') ?? '').trim() || null,
  }).eq('id', id);
  if (error) throw new Error(error.message);
  revalidatePath('/admin/staff');
}

export async function updateLeaveStatus(formData: FormData) {
  const { profile, supabase } = await requireSchoolRole(['principal_admin', 'admin']);
  const id = String(formData.get('id') ?? '').trim();
  const status = String(formData.get('status') ?? '').trim();
  if (!id || !['approved', 'declined', 'cancelled'].includes(status)) throw new Error('Valid leave request and decision are required.');
  const { error } = await supabase.from('staff_leave_requests').update({
    status,
    reviewed_by: profile.id,
    reviewed_at: new Date().toISOString(),
  }).eq('id', id);
  if (error) throw new Error(error.message);
  revalidatePath('/admin/staff');
}

export async function recordStaffAttendance(formData: FormData) {
  const { profile, supabase } = await requireSchoolRole(['principal_admin', 'admin']);
  const staffProfileId = String(formData.get('staff_profile_id') ?? '').trim();
  const attendanceDate = String(formData.get('attendance_date') ?? '').trim();
  const status = String(formData.get('status') ?? '').trim();
  const note = String(formData.get('note') ?? '').trim() || null;
  if (!staffProfileId || !attendanceDate || !['present','absent','late','excused','leave'].includes(status)) {
    throw new Error('Staff, date and attendance status are required.');
  }
  const { error } = await supabase.from('staff_attendance').upsert({
    staff_profile_id: staffProfileId,
    attendance_date: attendanceDate,
    status,
    recorded_by: profile.id,
    note,
  }, { onConflict: 'staff_profile_id,attendance_date' });
  if (error) throw new Error(error.message);
  revalidatePath('/admin/staff');
}
