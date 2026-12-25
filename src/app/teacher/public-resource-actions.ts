'use server';

import { randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireSchoolRole } from '@/lib/supabase/auth';

const resourceMimeTypes: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.ppt': 'application/vnd.ms-powerpoint',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.txt': 'text/plain',
};

function value(formData: FormData, key: string, maximum: number) {
  const result = String(formData.get(key) ?? '').trim();
  if (result.length > maximum) throw new Error(`${key.replaceAll('_', ' ')} is too long.`);
  return result;
}

async function teacherCanUpload(
  supabase: Awaited<ReturnType<typeof requireSchoolRole>>['supabase'],
  profileId: string,
  classId: string,
  subjectId: string,
) {
  const [teachingResult, classSubjectResult] = await Promise.all([
    supabase.from('teaching_assignments').select('class_id,subject_id')
      .eq('staff_profile_id', profileId).eq('class_id', classId).eq('subject_id', subjectId),
    supabase.from('class_subjects').select('class_id,subject_id')
      .eq('teacher_profile_id', profileId).eq('class_id', classId).eq('subject_id', subjectId),
  ]);
  if (teachingResult.error) throw new Error(`Could not verify teaching assignment: ${teachingResult.error.message}`);
  if (classSubjectResult.error) throw new Error(`Could not verify teacher subject allocation: ${classSubjectResult.error.message}`);
  return (teachingResult.data?.length ?? 0) > 0 || (classSubjectResult.data?.length ?? 0) > 0;
}

export async function saveTeacherPublicResource(formData: FormData) {
  const { profile, supabase } = await requireSchoolRole(['teacher']);
  const id = value(formData, 'resource_id', 36);
  const title = value(formData, 'title', 180);
  const description = value(formData, 'description', 2000);
  const classId = value(formData, 'class_id', 36);
  const subjectId = value(formData, 'subject_id', 36);
  const topic = value(formData, 'topic', 150);
  const resourceType = value(formData, 'resource_type', 30);
  const keywords = value(formData, 'keywords', 500).split(',').map((keyword) => keyword.trim()).filter(Boolean).slice(0, 20);
  const intent = value(formData, 'intent', 10);
  const file = formData.get('file');

  if (title.length < 3) throw new Error('Enter a resource title.');
  if (!['notes', 'revision', 'questions', 'exam_preparation', 'assignment', 'guide', 'other'].includes(resourceType)) {
    throw new Error('Choose a valid public resource type.');
  }
  if (intent !== 'draft' && intent !== 'submit') throw new Error('Choose whether to save a draft or submit for approval.');
  if (!await teacherCanUpload(supabase, profile.id, classId, subjectId)) {
    throw new Error('You can only submit a public resource for a class and subject assigned to you.');
  }
  const { data: classRow, error: classError } = await supabase.from('classes')
    .select('grade_level,academic_year_id').eq('id', classId).single();
  if (classError || !classRow?.grade_level) {
    throw new Error(`Could not verify the selected class: ${classError?.message ?? 'Grade level is missing.'}`);
  }
  const { data: subject, error: subjectError } = await supabase.from('subjects')
    .select('name').eq('id', subjectId).single();
  if (subjectError || !subject) {
    throw new Error(`Could not verify the selected subject: ${subjectError?.message ?? 'Subject is missing.'}`);
  }

  const currentResult = id
    ? await supabase.from('public_learning_resources')
        .select('id,status,storage_path')
        .eq('id', id).eq('submitted_by', profile.id).single()
    : { data: null, error: null };
  if (currentResult.error) throw new Error(`Could not load your resource submission: ${currentResult.error.message}`);
  if (currentResult.data && !['draft', 'rejected'].includes(currentResult.data.status)) {
    throw new Error('Only draft or rejected resources can be edited and resubmitted.');
  }

  let uploadedPath: string | null = null;
  let mimeType: string | undefined;
  let fileName: string | undefined;
  let fileSize: number | undefined;
  if (file instanceof File && file.size > 0) {
    if (file.size > 20 * 1024 * 1024) throw new Error('Learning resources must be 20 MB or smaller.');
    const extension = `.${file.name.split('.').pop()?.toLowerCase() ?? ''}`;
    mimeType = resourceMimeTypes[extension];
    if (!mimeType || file.type !== mimeType) throw new Error('Upload a PDF, DOC, DOCX, PPT, PPTX or TXT file.');
    fileName = file.name.replace(/[^\w.\-() ]/g, '_').slice(0, 180);
    fileSize = file.size;
    uploadedPath = `${profile.id}/${randomUUID()}/${fileName}`;
    const { error } = await supabase.storage.from('public-learning-resources').upload(uploadedPath, file, {
      cacheControl: '3600',
      contentType: mimeType,
      upsert: false,
    });
    if (error) throw new Error(`Could not upload the learning resource: ${error.message}`);
  } else if (!currentResult.data) {
    throw new Error('Choose a learning resource file to upload.');
  }

  const status = intent === 'submit' ? 'pending_approval' : 'draft';
  const row = {
    title,
    description,
    resource_type: resourceType,
    grade_level: classRow.grade_level,
    class_id: classId,
    subject_id: subjectId,
    subject_name: subject.name,
    academic_year_id: classRow.academic_year_id,
    topic: topic || null,
    keywords,
    status,
    submitted_at: status === 'pending_approval' ? new Date().toISOString() : null,
    ...(uploadedPath && mimeType && fileName && fileSize ? {
      storage_path: uploadedPath,
      mime_type: mimeType,
      file_name: fileName,
      file_size_bytes: fileSize,
    } : {}),
  };
  const saveResult = id
    ? await supabase.from('public_learning_resources').update(row).eq('id', id).eq('submitted_by', profile.id)
    : await supabase.from('public_learning_resources').insert({
      ...row,
      storage_path: uploadedPath!,
      mime_type: mimeType!,
      file_name: fileName!,
      file_size_bytes: fileSize!,
      submitted_by: profile.id,
    });
  if (saveResult.error) {
    if (uploadedPath) {
      const { error: cleanupError } = await supabase.storage.from('public-learning-resources').remove([uploadedPath]);
      if (cleanupError) console.error('Could not clean up an unused public resource upload.', cleanupError);
    }
    throw new Error(`Could not save your public resource submission: ${saveResult.error.message}`);
  }

  if (uploadedPath && currentResult.data?.storage_path) {
    const { error: cleanupError } = await supabase.storage.from('public-learning-resources').remove([currentResult.data.storage_path]);
    if (cleanupError) console.error('Could not remove the replaced public resource file.', cleanupError);
  }
  revalidatePath('/teacher/public-resources');
  revalidatePath('/system-admin/website-resources');
  revalidatePath('/learning-resources');
  redirect(`/teacher/public-resources?notice=${encodeURIComponent(status === 'draft' ? 'Draft saved.' : 'Submitted for Super Admin approval.')}`);
}
