'use server';

import { revalidatePath } from 'next/cache';
import { requireSchoolRole } from '@/lib/supabase/auth';

const gradeLevels = new Set(['Grade 10', 'Grade 11', 'Grade 12']);
const learningResourceCategories = new Map([
  ['class_notes', 'Class Notes'],
  ['topic_notes', 'Topic Notes'],
  ['holiday_assignment', 'Holiday Assignments'],
  ['revision_questions', 'Revision Questions'],
  ['revision_materials', 'Revision Materials'],
  ['past_paper', 'Past Papers'],
  ['study_guide', 'Study Guides'],
  ['practical_exercise', 'Practical Exercises'],
  ['presentation', 'Presentation'],
  ['other', 'Other Learning Materials'],
]);
const legacyLearningResourceCategories = new Set([
  'note', 'learning_guide', 'worksheet', 'assignment', 'practical_guide', 'presentation', 'other',
]);

function learningMaterialTitle(topic: string, resourceType: string, fileName?: string) {
  const category = learningResourceCategories.get(resourceType)
    ?? resourceType.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  const safeTopic = topic.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  const safeFileName = fileName
    ?.replace(/\.[^.]+$/, '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return [safeTopic, category, safeFileName].filter(Boolean).join(' - ').slice(0, 150);
}

function requiredText(formData: FormData, key: string, label: string) {
  const value = String(formData.get(key) ?? '').trim();
  if (!value) throw new Error(`${label} is required.`);
  return value;
}

function selectedUuidList(formData: FormData, key: string, legacyKey: string, label: string) {
  const submitted = formData.getAll(key).map((value) => String(value).trim()).filter(Boolean);
  if (!submitted.length) {
    const legacyValue = String(formData.get(legacyKey) ?? '').trim();
    if (legacyValue) submitted.push(legacyValue);
  }
  const uniqueIds = [...new Set(submitted)];
  if (!uniqueIds.length) throw new Error(`Select at least one ${label}.`);
  if (uniqueIds.length > 200 || uniqueIds.some((id) => !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))) {
    throw new Error(`Choose no more than 200 valid ${label} IDs.`);
  }
  return uniqueIds;
}

export type CreateGradeAcademicExamState = { error?: string; success?: string; destination?: string };

export async function createGradeAcademicExam(
  _previousState: CreateGradeAcademicExamState,
  formData: FormData,
): Promise<CreateGradeAcademicExamState> {
  const { profile, supabase } = await requireSchoolRole(['academics_admin', 'system_super_admin']);
  const academicYearId = String(formData.get('academic_year_id') ?? '').trim();
  const termId = String(formData.get('term_id') ?? '').trim();
  const gradeLevel = String(formData.get('grade_level') ?? '').trim();
  const examinationKind = String(formData.get('examination_kind') ?? '').trim();
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!uuid.test(academicYearId) || !uuid.test(termId) || !gradeLevels.has(gradeLevel)) {
    return { error: 'Select a configured academic year, term and Grade 10, Grade 11 or Grade 12.' };
  }
  if (!['opener', 'mid_term', 'end_term', 'continuous', 'mock', 'other'].includes(examinationKind)) {
    return { error: 'Choose a supported examination type.' };
  }
  const { data: examId, error } = await supabase.rpc('create_grade_academic_exam', {
    target_academic_year_id: academicYearId,
    target_grade_level: gradeLevel,
    target_term_id: termId,
    target_examination_kind: examinationKind,
  });
  if (error) {
    const knownMessages: Record<string, string> = {
      'No active classes are configured for this grade and academic year.': 'No active streams/classes are configured for this grade and academic year. Create at least one stream first.',
      'No active subjects are available for this grade and academic year.': 'No active subjects are configured for this grade and academic year. Configure subjects before creating the examination.',
      'An examination of this type already exists for the selected grade, academic year and term.': 'An examination of this type already exists for this grade, academic year and term.',
    };
    const safeMessage = knownMessages[error.message];
    if (safeMessage) return { error: safeMessage };
    console.error('createGradeAcademicExam RPC failed', { code: error.code, details: error.details, hint: error.hint });
    return { error: 'Could not create the grade examination. Check the selected academic year and term, then try again.' };
  }
  const { data: firstMarksheet, error: marksheetError } = await supabase.from('assessments')
    .select('id').eq('exam_id', examId).order('id').limit(1).maybeSingle();
  if (marksheetError) {
    console.error('Could not load a created grade exam marksheet', { code: marksheetError.code, details: marksheetError.details });
    return { error: 'The examination was created, but the marksheets could not be opened. Refresh the page or contact an administrator.' };
  }
  if (!firstMarksheet) return { error: 'The examination was created without any subject marksheets. Contact an administrator before retrying.' };
  revalidatePath('/academics-admin/assessments');
  revalidatePath('/system-admin/assessments');
  const portalBase = profile.role === 'system_super_admin' ? '/system-admin' : '/academics-admin';
  return {
    success: `The ${gradeLevel} examination and its class/subject marksheets were created.`,
    destination: `${portalBase}/marks?grade=${encodeURIComponent(gradeLevel)}&assessment_id=${firstMarksheet.id}`,
  };
}

export type AcademicExamTransitionState = { error?: string; success?: string };

export async function transitionAcademicExam(
  _previousState: AcademicExamTransitionState,
  formData: FormData,
): Promise<AcademicExamTransitionState> {
  const { supabase } = await requireSchoolRole(['academics_admin', 'system_super_admin']);
  const examId = String(formData.get('exam_id') ?? '').trim();
  const targetStatus = String(formData.get('target_status') ?? '').trim();
  if (!/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(examId)) {
    return { error: 'Select a valid examination.' };
  }
  if (targetStatus !== 'published' && targetStatus !== 'unpublished') {
    return { error: 'Choose whether to publish or unpublish this exam.' };
  }
  const allowIncomplete = formData.get('allow_incomplete') === 'on';
  if (allowIncomplete && targetStatus !== 'published') {
    return { error: 'Incomplete-results override is only available when publishing.' };
  }
  const reason = String(formData.get('transition_reason') ?? '').trim();
  if ((targetStatus === 'unpublished' || (targetStatus === 'published' && allowIncomplete)) && reason.length < 10) {
    return { error: 'Provide a reason of at least 10 characters for this exam result transition.' };
  }
  const { error } = await supabase.rpc('transition_academic_exam', {
    target_exam_id: examId,
    target_status: targetStatus,
    allow_incomplete: allowIncomplete,
    transition_reason: reason || null,
  });
  if (error) {
    console.error('[academic-exam-transition] Database operation failed', { code: error.code, message: error.message });
    return { error: `Could not ${targetStatus === 'published' ? 'publish' : 'unpublish'} the exam: ${error.message}` };
  }
  revalidatePath('/academics-admin/assessments');
  revalidatePath('/academics-admin/marks');
  revalidatePath('/academics-admin/results');
  revalidatePath('/system-admin/assessments');
  revalidatePath('/system-admin/marks');
  revalidatePath('/system-admin/results');
  revalidatePath('/student/results');
  revalidatePath('/parent/results');
  return { success: `Exam results ${targetStatus === 'published' ? 'published' : 'unpublished'} successfully.` };
}

export type DeleteAcademicExamState = { error?: string; success?: string };

export async function deleteUnusedAcademicExam(
  _previousState: DeleteAcademicExamState,
  formData: FormData,
): Promise<DeleteAcademicExamState> {
  try {
    const { supabase } = await requireSchoolRole(['academics_admin', 'system_super_admin']);
    const examId = requiredText(formData, 'exam_id', 'Exam');
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(examId)) {
      return { error: 'Select a valid exam to delete.' };
    }
    const { error } = await supabase.rpc('delete_unused_academic_exam', {
      target_exam_id: examId,
    });
    if (error) {
      console.error('[academic-exam-delete] Database operation failed', { code: error.code, message: error.message });
      return { error: `Could not delete this exam: ${error.message}` };
    }
    revalidatePath('/academics-admin/assessments');
    revalidatePath('/system-admin/assessments');
    revalidatePath('/academics-admin/marks');
    revalidatePath('/system-admin/marks');
    return { success: 'Unused exam and its empty subject marksheets were deleted.' };
  } catch (error) {
    return { error: error instanceof Error ? error.message : 'Could not delete this exam.' };
  }
}

export async function setAssessmentMaximumScore(formData: FormData) {
  const { profile, supabase } = await requireSchoolRole(['academics_admin', 'system_super_admin', 'teacher']);
  const assessmentId = requiredText(formData, 'assessment_id', 'Subject marksheet');
  const maximum = Number(formData.get('max_score'));
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(assessmentId)) {
    throw new Error('Select a valid subject marksheet.');
  }
  if (!Number.isFinite(maximum) || maximum <= 0 || maximum > 10000) {
    throw new Error('Subject maximum must be greater than zero and at most 10,000.');
  }
  const { error } = await supabase.rpc('set_academic_assessment_maximum', {
    target_assessment_id: assessmentId,
    target_max_score: maximum,
  });
  if (error) {
    console.error('[academic-assessment-maximum] Database operation failed', {
      code: error.code,
      message: error.message,
    });
    throw new Error(`Could not save this subject maximum: ${error.message}`);
  }
  revalidatePath('/academics-admin/marks');
  revalidatePath('/system-admin/marks');
  revalidatePath('/academics-admin/assessments');
  revalidatePath('/system-admin/assessments');
  if (profile.role === 'teacher') {
    revalidatePath('/teacher/marks');
    revalidatePath('/teacher/assessments');
  }
}

export async function createAssessmentGradingScale(formData: FormData) {
  const { user, supabase } = await requireSchoolRole(['system_super_admin']);
  const academicYearId = requiredText(formData, 'academic_year_id', 'Academic year');
  const gradeLevel = requiredText(formData, 'grade_level', 'Grade');
  const name = requiredText(formData, 'name', 'Grading scale name');
  if (!['Grade 10', 'Grade 11', 'Grade 12'].includes(gradeLevel)) {
    throw new Error('Choose Grade 10, Grade 11 or Grade 12.');
  }
  if (name.length > 100) throw new Error('Use a grading scale name of at most 100 characters.');
  const { data: latest, error: latestError } = await supabase.from('assessment_grading_scales')
    .select('version').eq('academic_year_id', academicYearId).eq('grade_level', gradeLevel)
    .order('version', { ascending: false }).limit(1).maybeSingle();
  if (latestError) throw new Error(`Could not determine the next grading-scale version: ${latestError.message}`);
  const { error } = await supabase.from('assessment_grading_scales').insert({
    academic_year_id: academicYearId,
    grade_level: gradeLevel,
    name,
    version: (latest?.version ?? 0) + 1,
    status: 'draft',
    created_by: user.id,
  });
  if (error) throw new Error(`Could not create grading-scale version: ${error.message}`);
  revalidatePath('/academics-admin/grading');
  revalidatePath('/system-admin/grading');
  revalidatePath('/academics-admin/assessments');
}

export async function assignAssessmentGradingScale(formData: FormData) {
  const { supabase } = await requireSchoolRole(['academics_admin', 'system_super_admin']);
  const assessmentId = requiredText(formData, 'assessment_id', 'Assessment');
  const gradingScaleId = requiredText(formData, 'grading_scale_id', 'Grading scale');
  const { data: assessment, error: assessmentError } = await supabase.from('assessments')
    .select('id,class_id,term_id,workflow_status').eq('id', assessmentId).single();
  if (assessmentError) throw new Error(`Could not load assessment: ${assessmentError.message}`);
  if (assessment.workflow_status === 'published') {
    throw new Error('Unpublish this assessment before assigning a grading scale to its historical marks.');
  }
  const [classResult, termResult, scaleResult, publishedMarksResult] = await Promise.all([
    supabase.from('classes').select('academic_year_id,grade_level').eq('id', assessment.class_id).single(),
    supabase.from('terms').select('academic_year_id').eq('id', assessment.term_id).single(),
    supabase.from('assessment_grading_scales').select('academic_year_id,grade_level,status').eq('id', gradingScaleId).single(),
    supabase.from('examination_marks').select('id', { count: 'exact', head: true }).eq('assessment_id', assessmentId).eq('workflow_status', 'published'),
  ]);
  if (classResult.error) throw new Error(`Could not verify assessment class: ${classResult.error.message}`);
  if (termResult.error) throw new Error(`Could not verify assessment term: ${termResult.error.message}`);
  if (scaleResult.error) throw new Error(`Could not verify grading scale: ${scaleResult.error.message}`);
  if (publishedMarksResult.error) throw new Error(`Could not verify publication state: ${publishedMarksResult.error.message}`);
  if (publishedMarksResult.count) throw new Error('Unpublish this assessment before assigning a grading scale to its historical marks.');
  if (classResult.data.academic_year_id !== termResult.data.academic_year_id) {
    throw new Error('The assessment class and term must belong to the same academic year.');
  }
  if (scaleResult.data.status !== 'active'
    || scaleResult.data.grade_level !== classResult.data.grade_level
    || scaleResult.data.academic_year_id !== termResult.data.academic_year_id) {
    throw new Error('Choose the active grading scale for the assessment grade and academic year.');
  }
  const { error } = await supabase.from('assessments')
    .update({ grading_scale_id: gradingScaleId }).eq('id', assessmentId);
  if (error) throw new Error(`Could not assign grading scale: ${error.message}`);
  revalidatePath('/academics-admin/marks');
  revalidatePath('/academics-admin/assessments');
}

export async function addAssessmentGradingScaleLevel(formData: FormData) {
  const { supabase } = await requireSchoolRole(['system_super_admin']);
  const gradingScaleId = requiredText(formData, 'grading_scale_id', 'Grading scale');
  const label = requiredText(formData, 'label', 'Achievement level');
  const minPercent = Number(formData.get('min_percent'));
  const maxPercent = Number(formData.get('max_percent'));
  const pointsRaw = String(formData.get('points') ?? '').trim();
  const points = pointsRaw ? Number(pointsRaw) : null;
  const sortOrder = Number(formData.get('sort_order'));
  const description = String(formData.get('description') ?? '').trim();
  const remark = String(formData.get('remark') ?? '').trim();
  if (label.length > 100
    || description.length > 250
    || remark.length > 250
    || !Number.isFinite(minPercent) || minPercent < 0 || minPercent > 100
    || !Number.isFinite(maxPercent) || maxPercent < minPercent || maxPercent > 100
    || (points !== null && (!Number.isFinite(points) || points < 0))
    || !Number.isInteger(sortOrder) || sortOrder < 1) {
    throw new Error('Enter a valid achievement label, score range (0–100), optional non-negative points and order.');
  }
  const { error: scaleError } = await supabase.from('assessment_grading_scales')
    .select('id').eq('id', gradingScaleId).single();
  if (scaleError) throw new Error(`Could not load grading scale: ${scaleError.message}`);
  const { error } = await supabase.from('assessment_grading_scale_levels').insert({
    grading_scale_id: gradingScaleId,
    label,
    description: description || null,
    min_percent: minPercent,
    max_percent: maxPercent,
    points,
    remark: remark || null,
    sort_order: sortOrder,
  });
  if (error) throw new Error(`Could not add grading level: ${error.message}`);
  revalidatePath('/academics-admin/grading');
  revalidatePath('/system-admin/grading');
}

export async function updateAssessmentGradingScaleLevel(formData: FormData) {
  const { supabase } = await requireSchoolRole(['system_super_admin']);
  const gradingScaleId = requiredText(formData, 'grading_scale_id', 'Grading scale');
  const levelId = requiredText(formData, 'level_id', 'Achievement level');
  const label = requiredText(formData, 'label', 'Achievement level');
  const minPercent = Number(formData.get('min_percent'));
  const maxPercent = Number(formData.get('max_percent'));
  const pointsRaw = String(formData.get('points') ?? '').trim();
  const points = pointsRaw ? Number(pointsRaw) : null;
  const sortOrder = Number(formData.get('sort_order'));
  const description = String(formData.get('description') ?? '').trim();
  const remark = String(formData.get('remark') ?? '').trim();
  if (label.length > 100
    || description.length > 250
    || remark.length > 250
    || !Number.isFinite(minPercent) || minPercent < 0 || minPercent > 100
    || !Number.isFinite(maxPercent) || maxPercent < minPercent || maxPercent > 100
    || (points !== null && (!Number.isFinite(points) || points < 0))
    || !Number.isInteger(sortOrder) || sortOrder < 1) {
    throw new Error('Enter a valid achievement label, score range (0–100), optional non-negative points and order.');
  }
  const { data: updatedLevel, error } = await supabase.from('assessment_grading_scale_levels')
    .update({
      label,
      description: description || null,
      min_percent: minPercent,
      max_percent: maxPercent,
      points,
      remark: remark || null,
      sort_order: sortOrder,
    })
    .eq('id', levelId)
    .eq('grading_scale_id', gradingScaleId)
    .select('id')
    .maybeSingle();
  if (error) throw new Error(`Could not update grading level: ${error.message}`);
  if (!updatedLevel) throw new Error('The grading band was not found on this scale.');
  revalidatePath('/academics-admin/grading');
  revalidatePath('/system-admin/grading');
  revalidatePath('/academics-admin/assessments');
  revalidatePath('/system-admin/assessments');
  revalidatePath('/academics-admin/reports');
  revalidatePath('/system-admin/reports');
}

export async function deleteDraftAssessmentGradingScale(formData: FormData) {
  const { supabase } = await requireSchoolRole(['system_super_admin']);
  const gradingScaleId = requiredText(formData, 'grading_scale_id', 'Grading scale');
  const { error } = await supabase.rpc('delete_draft_assessment_grading_scale', {
    target_scale_id: gradingScaleId,
  });
  if (error) throw new Error(`Could not delete draft grading scale: ${error.message}`);
  revalidatePath('/academics-admin/grading');
  revalidatePath('/system-admin/grading');
  revalidatePath('/academics-admin/assessments');
  revalidatePath('/system-admin/assessments');
}

export async function activateAssessmentGradingScale(formData: FormData) {
  const { supabase } = await requireSchoolRole(['system_super_admin']);
  const gradingScaleId = requiredText(formData, 'grading_scale_id', 'Grading scale');
  const { error } = await supabase.rpc('activate_assessment_grading_scale', { target_scale_id: gradingScaleId });
  if (error) throw new Error(`Could not activate grading scale: ${error.message}`);
  revalidatePath('/academics-admin/grading');
  revalidatePath('/system-admin/grading');
  revalidatePath('/academics-admin/assessments');
  revalidatePath('/system-admin/assessments');
  revalidatePath('/academics-admin/reports');
  revalidatePath('/system-admin/reports');
}

export async function setClassGradeLevel(formData: FormData) {
  const { supabase } = await requireSchoolRole(['academics_admin']);
  const classId = requiredText(formData, 'class_id', 'Class');
  const gradeLevel = requiredText(formData, 'grade_level', 'Grade');
  if (!gradeLevels.has(gradeLevel)) throw new Error('Choose Grade 10, Grade 11 or Grade 12.');
  const { error } = await supabase.from('classes').update({ grade_level: gradeLevel }).eq('id', classId);
  if (error) throw new Error(error.message);
  revalidatePath('/academics-admin');
  revalidatePath('/academics-admin/classes');
  revalidatePath('/academics-admin/grades');
}

export type CreateAcademicClassState = { error?: string; success?: string };

export async function createAcademicClass(
  _previousState: CreateAcademicClassState,
  formData: FormData,
): Promise<CreateAcademicClassState> {
  const { supabase } = await requireSchoolRole(['academics_admin', 'system_super_admin']);
  const name = String(formData.get('name') ?? '').trim();
  const academicYearId = String(formData.get('academic_year_id') ?? '').trim();
  const gradeLevel = String(formData.get('grade_level') ?? '').trim();
  if (name.length < 2 || name.length > 100 || !academicYearId || !gradeLevels.has(gradeLevel)) {
    return { error: 'Enter a class name of 2 to 100 characters and select a configured academic year and grade.' };
  }
  const stream = String(formData.get('stream') ?? '').trim() || null;
  if (stream && stream.length > 100) return { error: 'Class or stream name cannot exceed 100 characters.' };
  const { error } = await supabase.rpc('create_academic_class', {
    target_name: name,
    target_stream: stream,
    target_academic_year_id: academicYearId,
    target_grade_level: gradeLevel,
  });
  if (error?.code === '23505' && error.message.includes('classes_name_stream_academic_year_id_key')) {
    return { error: 'A class with this name and stream already exists for the selected academic year. Use the existing class in the list or choose different details.' };
  }
  if (error) {
    console.error('createAcademicClass RPC failed', { code: error.code, details: error.details, hint: error.hint });
    return { error: 'Could not create the class. Check the details and try again.' };
  }
  revalidatePath('/academics-admin/classes');
  revalidatePath('/academics-admin/grades');
  revalidatePath('/academics-admin/assessments');
  revalidatePath('/admissions-admin/placement');
  return { success: `Class "${name}" created successfully.` };
}

export async function updateAcademicClass(formData: FormData) {
  const { supabase } = await requireSchoolRole(['academics_admin', 'system_super_admin']);
  const classId = requiredText(formData, 'class_id', 'Class');
  const name = requiredText(formData, 'name', 'Class name');
  const academicYearId = requiredText(formData, 'academic_year_id', 'Academic year');
  const gradeLevel = requiredText(formData, 'grade_level', 'Grade');
  if (name.length > 100 || !gradeLevels.has(gradeLevel)) {
    throw new Error('Enter a valid class name and choose Grade 10, Grade 11 or Grade 12.');
  }
  const stream = String(formData.get('stream') ?? '').trim() || null;
  if (stream && stream.length > 100) throw new Error('Class or stream name cannot exceed 100 characters.');
  const isActive = formData.get('is_active') === 'true';
  const { error } = await supabase.rpc('update_academic_class', {
    target_class_id: classId,
    target_name: name,
    target_stream: stream,
    target_academic_year_id: academicYearId,
    target_grade_level: gradeLevel,
    target_is_active: isActive,
  });
  if (error) throw new Error(`Could not update class: ${error.message}`);
  revalidatePath('/academics-admin/classes');
  revalidatePath('/academics-admin/grades');
  revalidatePath('/academics-admin/assessments');
  revalidatePath('/admissions-admin/placement');
}

export type AcademicClassActionState = { error?: string; success?: string };

export async function setAcademicClassSupervisor(
  _previousState: AcademicClassActionState,
  formData: FormData,
): Promise<AcademicClassActionState> {
  const { supabase } = await requireSchoolRole(['academics_admin', 'system_super_admin']);
  const classId = String(formData.get('class_id') ?? '').trim();
  const supervisorProfileId = String(formData.get('supervisor_profile_id') ?? '').trim();
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!uuid.test(classId)) return { error: 'Select a valid class.' };
  if (supervisorProfileId && !uuid.test(supervisorProfileId)) return { error: 'Select a valid class supervisor.' };

  if (supervisorProfileId) {
    const supervisorsResult = await supabase.rpc('list_teacher_allocation_staff');
    if (supervisorsResult.error) {
      console.error('[academic-class-supervisor] Could not verify staff account', {
        code: supervisorsResult.error.code,
        message: supervisorsResult.error.message,
      });
      return { error: 'Could not verify the selected staff account. Please try again.' };
    }
    const supervisor = (supervisorsResult.data ?? []).find((candidate) =>
      candidate.id === supervisorProfileId
      && ['teacher', 'principal_admin', 'deputy_principal'].includes(candidate.role)
      && candidate.is_active
      && candidate.account_status === 'active'
      && (!('employment_status' in candidate) || candidate.employment_status === 'active'),
    );
    if (!supervisor) {
      return { error: 'Choose an active teacher, Principal or Deputy Principal.' };
    }
  }

  const { data: updatedClass, error } = await supabase.from('classes')
    .update({ class_teacher_profile_id: supervisorProfileId || null })
    .eq('id', classId)
    .select('id')
    .maybeSingle();
  if (error) {
    console.error('[academic-class-supervisor] Database operation failed', { code: error.code, message: error.message });
    return { error: 'Could not save the class supervisor. Confirm your academic permissions and try again.' };
  }
  if (!updatedClass) return { error: 'Class not found or you do not have permission to manage it.' };

  revalidatePath('/academics-admin/grades');
  revalidatePath('/academics-admin/classes');
  revalidatePath('/system-admin/grades');
  revalidatePath('/system-admin/classes');
  return { success: 'Class supervisor saved.' };
}

export async function setAcademicClassActive(
  _previousState: AcademicClassActionState,
  formData: FormData,
): Promise<AcademicClassActionState> {
  const { supabase } = await requireSchoolRole(['academics_admin', 'system_super_admin']);
  const classId = String(formData.get('class_id') ?? '').trim();
  const shouldBeActive = formData.get('is_active') === 'true';
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!uuid.test(classId)) return { error: 'Select a valid class.' };

  const { data: classRow, error: classError } = await supabase.from('classes')
    .select('id,name,stream,academic_year_id,grade_level,is_active')
    .eq('id', classId)
    .maybeSingle();
  if (classError) {
    console.error('[academic-class-status] Could not load class', { code: classError.code, message: classError.message });
    return { error: 'Could not load the class record. Please try again.' };
  }
  if (!classRow) return { error: 'Class not found or you do not have permission to manage it.' };
  if (!classRow.grade_level || !gradeLevels.has(classRow.grade_level)) {
    return { error: 'Set a supported grade on this class before changing its active status.' };
  }
  if (classRow.is_active === shouldBeActive) return { success: shouldBeActive ? 'Class is already active.' : 'Class is already archived.' };

  if (!shouldBeActive) {
    const [activeStudents, currentEnrollments] = await Promise.all([
      supabase.from('students').select('id', { count: 'exact', head: true })
        .eq('class_id', classId).eq('status', 'active'),
      supabase.from('student_enrollment_history').select('id', { count: 'exact', head: true })
        .eq('class_id', classId).eq('status', 'current'),
    ]);
    const enrollmentError = activeStudents.error ?? currentEnrollments.error;
    if (enrollmentError) {
      const error = enrollmentError;
      console.error('[academic-class-status] Could not verify active enrolments', { code: error.code, message: error.message });
      return { error: 'Could not verify the class enrolments. No changes were made.' };
    }
    const activeCount = activeStudents.count ?? 0;
    const currentCount = currentEnrollments.count ?? 0;
    if (activeCount || currentCount) {
      return {
        error: `Move or deactivate the ${Math.max(activeCount, currentCount)} current learner(s) before archiving this class. Student records and history are never deleted here.`,
      };
    }
  }

  const { error } = await supabase.rpc('update_academic_class', {
    target_class_id: classId,
    target_name: classRow.name,
    target_stream: classRow.stream,
    target_academic_year_id: classRow.academic_year_id,
    target_grade_level: classRow.grade_level,
    target_is_active: shouldBeActive,
  });
  if (error) {
    console.error('[academic-class-status] Database operation failed', { code: error.code, message: error.message });
    return { error: `Could not ${shouldBeActive ? 'restore' : 'archive'} this class: ${error.message}` };
  }

  revalidatePath('/academics-admin/grades');
  revalidatePath('/academics-admin/classes');
  revalidatePath('/academics-admin/assessments');
  revalidatePath('/system-admin/grades');
  revalidatePath('/system-admin/classes');
  revalidatePath('/admissions-admin/placement');
  return { success: shouldBeActive ? 'Class restored to active use.' : 'Class archived; student records and academic history were preserved.' };
}

export async function createAcademicPathway(formData: FormData) {
  const { user, supabase } = await requireSchoolRole(['academics_admin', 'system_super_admin']);
  const name = requiredText(formData, 'name', 'Pathway name');
  const code = requiredText(formData, 'code', 'Pathway code').toUpperCase();
  if (!/^[A-Z0-9_-]{2,20}$/.test(code)) throw new Error('Use 2–20 letters, numbers, underscores or hyphens for the pathway code.');
  const { error } = await supabase.from('academic_pathways').insert({ name, code, created_by: user.id, is_active: true });
  if (error) throw new Error(error.message);
  revalidatePath('/academics-admin/pathways');
  revalidatePath('/system-admin/pathways');
}

export async function createAcademicTrack(formData: FormData) {
  const { user, supabase } = await requireSchoolRole(['academics_admin', 'system_super_admin']);
  const pathwayId = requiredText(formData, 'pathway_id', 'Pathway');
  const gradeLevel = requiredText(formData, 'grade_level', 'Grade');
  const name = requiredText(formData, 'name', 'Track name');
  const code = requiredText(formData, 'code', 'Track code').toUpperCase();
  if (!gradeLevels.has(gradeLevel)) throw new Error('Choose Grade 10, Grade 11 or Grade 12.');
  if (!/^[A-Z0-9_-]{2,20}$/.test(code)) throw new Error('Use 2–20 letters, numbers, underscores or hyphens for the track code.');
  const { error } = await supabase.from('academic_tracks').insert({
    pathway_id: pathwayId,
    grade_level: gradeLevel,
    name,
    code,
    created_by: user.id,
    is_active: true,
  });
  if (error) throw new Error(error.message);
  revalidatePath('/academics-admin/pathways');
  revalidatePath('/system-admin/pathways');
}

export async function assignCurriculumSubject(formData: FormData) {
  const { user, supabase } = await requireSchoolRole(['academics_admin', 'system_super_admin']);
  const subjectIds = selectedUuidList(formData, 'subject_ids', 'subject_id', 'subject');
  const gradeLevel = requiredText(formData, 'grade_level', 'Grade');
  if (!gradeLevels.has(gradeLevel)) throw new Error('Choose Grade 10, Grade 11 or Grade 12.');
  const pathwayId = String(formData.get('pathway_id') ?? '').trim() || null;
  const trackId = String(formData.get('track_id') ?? '').trim() || null;
  const learningAreaId = String(formData.get('learning_area_id') ?? '').trim() || null;
  if (pathwayId) {
    const { data: pathway, error: pathwayError } = await supabase.from('academic_pathways')
      .select('id').eq('id', pathwayId).eq('is_active', true).maybeSingle();
    if (pathwayError) throw new Error(`Could not validate the selected pathway: ${pathwayError.message}`);
    if (!pathway) throw new Error('Select an active pathway.');
  }
  if (trackId) {
    if (!pathwayId) throw new Error('Choose a pathway before selecting a track.');
    const { data: track, error: trackError } = await supabase.from('academic_tracks')
      .select('id,pathway_id,grade_level,is_active')
      .eq('id', trackId)
      .eq('grade_level', gradeLevel)
      .eq('is_active', true)
      .maybeSingle();
    if (trackError) throw new Error(`Could not validate the selected track: ${trackError.message}`);
    if (!track || track.pathway_id !== pathwayId) {
      throw new Error('Select a track that belongs to the chosen pathway and grade.');
    }
  }
  if (learningAreaId) {
    const { data: area, error: areaError } = await supabase.from('curriculum_learning_areas')
      .select('id').eq('id', learningAreaId).eq('grade_level', gradeLevel).maybeSingle();
    if (areaError) throw new Error(`Could not validate the learning area: ${areaError.message}`);
    if (!area) throw new Error('Select a learning area for the chosen grade, or leave it blank.');
  }
  const { data: existing, error: existingError } = await supabase.from('curriculum_subject_assignments')
    .select('id,subject_id,pathway_id,track_id')
    .eq('grade_level', gradeLevel)
    .in('subject_id', subjectIds);
  if (existingError) throw new Error(`Could not check existing curriculum allocations: ${existingError.message}`);
  const assignmentsBySubject = new Map<string, NonNullable<typeof existing>>();
  for (const assignment of existing ?? []) {
    const subjectAssignments = assignmentsBySubject.get(assignment.subject_id) ?? [];
    subjectAssignments.push(assignment);
    assignmentsBySubject.set(assignment.subject_id, subjectAssignments);
  }
  const assignmentUpdates: Array<{ id: string; subjectId: string }> = [];
  const subjectIdsToAdd: string[] = [];
  for (const subjectId of subjectIds) {
    const currentAssignments = assignmentsBySubject.get(subjectId) ?? [];
    const exactAssignment = currentAssignments.find((assignment) =>
      assignment.pathway_id === pathwayId && assignment.track_id === trackId);
    if (exactAssignment) {
      assignmentUpdates.push({ id: exactAssignment.id, subjectId });
    } else if (currentAssignments.length === 1) {
      assignmentUpdates.push({ id: currentAssignments[0].id, subjectId });
    } else if (currentAssignments.length > 1) {
      throw new Error('At least one selected subject already has multiple mappings for this grade. Edit or remove its configured rows below before mapping it again.');
    } else {
      subjectIdsToAdd.push(subjectId);
    }
  }
  for (const assignment of assignmentUpdates) {
    const existingAssignment = assignmentsBySubject.get(assignment.subjectId)?.find((row) => row.id === assignment.id);
    const sameScope = existingAssignment?.pathway_id === pathwayId && existingAssignment.track_id === trackId;
    const { error } = await supabase.from('curriculum_subject_assignments')
      .update({
        pathway_id: pathwayId,
        track_id: trackId,
        learning_area_id: learningAreaId,
      })
      .eq('id', assignment.id);
    if (error) {
      if (error.code === '23505') throw new Error('That subject is already mapped to the selected pathway and track.');
      throw new Error(`Could not update the existing subject mapping: ${error.message}`);
    }
    if (!sameScope) revalidatePath('/academics-admin/pathways');
  }
  if (subjectIdsToAdd.length) {
    const { error } = await supabase.from('curriculum_subject_assignments').insert(subjectIdsToAdd.map((subjectId) => ({
      grade_level: gradeLevel,
      subject_id: subjectId,
      pathway_id: pathwayId,
      track_id: trackId,
      learning_area_id: learningAreaId,
      created_by: user.id,
    })));
    if (error) throw new Error(error.message);
  }
  revalidatePath('/academics-admin/pathways');
  revalidatePath('/academics-admin/subject-allocations');
  revalidatePath('/system-admin/pathways');
}

export async function updateCurriculumSubjectAssignment(formData: FormData) {
  const { supabase } = await requireSchoolRole(['academics_admin', 'system_super_admin']);
  const assignmentId = requiredText(formData, 'assignment_id', 'Subject mapping');
  const { data: assignment, error: assignmentError } = await supabase.from('curriculum_subject_assignments')
    .select('id,grade_level,subject_id')
    .eq('id', assignmentId)
    .maybeSingle();
  if (assignmentError) throw new Error(`Could not load the configured subject: ${assignmentError.message}`);
  if (!assignment) throw new Error('This configured subject no longer exists. Refresh the page and try again.');
  const pathwayId = String(formData.get('pathway_id') ?? '').trim() || null;
  const trackId = String(formData.get('track_id') ?? '').trim() || null;
  const learningAreaId = String(formData.get('learning_area_id') ?? '').trim() || null;

  if (pathwayId) {
    const { data: pathway, error: pathwayError } = await supabase.from('academic_pathways')
      .select('id').eq('id', pathwayId).eq('is_active', true).maybeSingle();
    if (pathwayError) throw new Error(`Could not validate the selected pathway: ${pathwayError.message}`);
    if (!pathway) throw new Error('Select an active pathway.');
  }
  if (trackId) {
    if (!pathwayId) throw new Error('Choose a pathway before selecting a track.');
    const { data: track, error: trackError } = await supabase.from('academic_tracks')
      .select('id,pathway_id,grade_level,is_active')
      .eq('id', trackId)
      .eq('grade_level', assignment.grade_level)
      .eq('is_active', true)
      .maybeSingle();
    if (trackError) throw new Error(`Could not validate the selected track: ${trackError.message}`);
    if (!track || track.pathway_id !== pathwayId) throw new Error('Select a track that belongs to the chosen pathway and grade.');
  }
  if (learningAreaId) {
    const { data: area, error: areaError } = await supabase.from('curriculum_learning_areas')
      .select('id').eq('id', learningAreaId).eq('grade_level', assignment.grade_level).maybeSingle();
    if (areaError) throw new Error(`Could not validate the learning area: ${areaError.message}`);
    if (!area) throw new Error('Select a learning area for the chosen grade, or leave it blank.');
  }
  const { data: otherMappings, error: mappingsError } = await supabase.from('curriculum_subject_assignments')
    .select('id,pathway_id,track_id')
    .eq('grade_level', assignment.grade_level)
    .eq('subject_id', assignment.subject_id)
    .neq('id', assignment.id);
  if (mappingsError) throw new Error(`Could not check for duplicate subject mappings: ${mappingsError.message}`);
  if ((otherMappings ?? []).some((mapping) => mapping.pathway_id === pathwayId && mapping.track_id === trackId)) {
    throw new Error('This subject already has the selected pathway and track. Remove the duplicate row or edit the existing mapping instead.');
  }
  const { error } = await supabase.from('curriculum_subject_assignments')
    .update({ pathway_id: pathwayId, track_id: trackId, learning_area_id: learningAreaId })
    .eq('id', assignment.id);
  if (error) {
    if (error.code === '23505') throw new Error('That subject is already mapped to the selected pathway and track.');
    throw new Error(`Could not save the configured subject: ${error.message}`);
  }
  revalidatePath('/academics-admin/pathways');
  revalidatePath('/system-admin/pathways');
}

export async function deleteCurriculumSubjectAssignment(formData: FormData) {
  const { supabase } = await requireSchoolRole(['academics_admin', 'system_super_admin']);
  const assignmentId = requiredText(formData, 'assignment_id', 'Subject mapping');
  const { error } = await supabase.from('curriculum_subject_assignments')
    .delete().eq('id', assignmentId);
  if (error) throw new Error(`Could not remove the configured subject: ${error.message}`);
  revalidatePath('/academics-admin/pathways');
  revalidatePath('/system-admin/pathways');
}

export async function assignClassSubject(formData: FormData) {
  const { supabase } = await requireSchoolRole(['academics_admin']);
  const classId = requiredText(formData, 'class_id', 'Class');
  const subjectId = requiredText(formData, 'subject_id', 'Subject');
  const teacherProfileId = String(formData.get('teacher_profile_id') ?? '').trim() || null;
  const { data: classRecord, error: classError } = await supabase.from('classes').select('id,grade_level').eq('id', classId).single();
  if (classError) throw new Error(classError.message);
  if (classRecord.grade_level && !gradeLevels.has(classRecord.grade_level)) throw new Error('Subjects can only be allocated to Grade 10, Grade 11 or Grade 12 classes.');
  if (teacherProfileId) {
    const { data: teacher, error: teacherError } = await supabase.from('profiles')
      .select('id').eq('id', teacherProfileId).eq('role', 'teacher').eq('is_active', true).maybeSingle();
    if (teacherError) throw new Error(teacherError.message);
    if (!teacher) throw new Error('Select an active teacher account.');
  }
  const { error: classSubjectError } = await supabase.from('class_subjects')
    .upsert({ class_id: classId, subject_id: subjectId, teacher_profile_id: teacherProfileId }, { onConflict: 'class_id,subject_id' });
  if (classSubjectError) throw new Error(classSubjectError.message);
  if (teacherProfileId) {
    const { error } = await supabase.from('teaching_assignments').upsert({
      staff_profile_id: teacherProfileId,
      class_id: classId,
      subject_id: subjectId,
    }, { onConflict: 'staff_profile_id,class_id,subject_id' });
    if (error) throw new Error(error.message);
  }
  revalidatePath('/academics-admin/subject-allocations');
  revalidatePath('/academics-admin/teacher-allocations');
  revalidatePath('/teacher/marks');
  revalidatePath('/teacher/materials');
  revalidatePath('/teacher/assignments');
}

function optionalDate(formData: FormData, key: string, label: string) {
  const value = String(formData.get(key) ?? '').trim();
  if (!value) return null;
  const parsedDate = new Date(`${value}T00:00:00.000Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)
    || Number.isNaN(parsedDate.getTime())
    || parsedDate.toISOString().slice(0, 10) !== value) {
    throw new Error(`${label} must be a valid date.`);
  }
  return value;
}

function assertDateRange(startsOn: string | null, endsOn: string | null, label: string) {
  if ((startsOn === null) !== (endsOn === null) || (startsOn && endsOn && endsOn < startsOn)) {
    throw new Error(`${label} requires both dates, with the end date on or after the start date.`);
  }
}

export type CreateAcademicYearState = { error?: string; success?: string };

export async function createAcademicYear(
  _previousState: CreateAcademicYearState,
  formData: FormData,
): Promise<CreateAcademicYearState> {
  const { supabase } = await requireSchoolRole(['academics_admin', 'system_super_admin']);
  const name = String(formData.get('name') ?? '').trim();
  if (name.length < 4 || name.length > 30) {
    return { error: 'Academic year name must be between 4 and 30 characters.' };
  }
  let startsOn: string | null;
  let endsOn: string | null;
  try {
    startsOn = optionalDate(formData, 'starts_on', 'Start date');
    endsOn = optionalDate(formData, 'ends_on', 'End date');
    assertDateRange(startsOn, endsOn, 'Academic year');
  } catch (error) {
    return { error: error instanceof Error ? error.message : 'Enter a valid academic year date range.' };
  }
  const { data: existingYear, error: lookupError } = await supabase.from('academic_years')
    .select('id').eq('name', name).maybeSingle();
  if (lookupError) return { error: `Could not check existing academic years: ${lookupError.message}` };
  if (existingYear) {
    return { error: `Academic year "${name}" already exists. Update its dates in the list below instead.` };
  }
  const { error } = await supabase.rpc('create_academic_year', {
    target_name: name,
    target_starts_on: startsOn,
    target_ends_on: endsOn,
  });
  if (error?.code === '23505' && error.message.includes('academic_years_name_key')) {
    return { error: `Academic year "${name}" already exists. Update its dates in the list below instead.` };
  }
  if (error) return { error: `Could not create academic year: ${error.message}` };
  revalidatePath('/academics-admin/academic-years');
  revalidatePath('/academics-admin/subject-allocations');
  revalidatePath('/academics-admin/teacher-allocations');
  return { success: `Academic year "${name}" and its terms were created.` };
}

export async function saveAcademicYearDates(formData: FormData) {
  const { supabase } = await requireSchoolRole(['academics_admin', 'system_super_admin']);
  const id = requiredText(formData, 'academic_year_id', 'Academic year');
  const startsOn = optionalDate(formData, 'starts_on', 'Start date');
  const endsOn = optionalDate(formData, 'ends_on', 'End date');
  assertDateRange(startsOn, endsOn, 'Academic year');
  const { error } = await supabase.from('academic_years')
    .update({ starts_on: startsOn, ends_on: endsOn }).eq('id', id);
  if (error) throw new Error(`Could not save academic year dates: ${error.message}`);
  revalidatePath('/academics-admin/academic-years');
}

export async function activateAcademicYear(formData: FormData) {
  const { supabase } = await requireSchoolRole(['academics_admin', 'system_super_admin']);
  const id = requiredText(formData, 'academic_year_id', 'Academic year');
  const { error } = await supabase.rpc('set_active_academic_year', { target_academic_year_id: id });
  if (error) throw new Error(`Could not activate academic year: ${error.message}`);
  revalidatePath('/academics-admin/academic-years');
  revalidatePath('/academics-admin/subject-allocations');
  revalidatePath('/academics-admin/teacher-allocations');
}

export async function closeAcademicYear(formData: FormData) {
  const { supabase } = await requireSchoolRole(['academics_admin', 'system_super_admin']);
  const id = requiredText(formData, 'academic_year_id', 'Academic year');
  const { error } = await supabase.from('academic_years').update({ is_current: false }).eq('id', id);
  if (error) throw new Error(`Could not close academic year: ${error.message}`);
  revalidatePath('/academics-admin/academic-years');
}

export async function saveAcademicTermDates(formData: FormData) {
  const { supabase } = await requireSchoolRole(['academics_admin', 'system_super_admin']);
  const id = requiredText(formData, 'term_id', 'Term');
  const startsOn = optionalDate(formData, 'starts_on', 'Term start date');
  const endsOn = optionalDate(formData, 'ends_on', 'Term end date');
  assertDateRange(startsOn, endsOn, 'Academic term');
  const { error } = await supabase.from('terms')
    .update({ starts_on: startsOn, ends_on: endsOn }).eq('id', id);
  if (error) throw new Error(`Could not save term dates: ${error.message}`);
  revalidatePath('/academics-admin/academic-years');
  revalidatePath('/academics-admin/assessments');
  revalidatePath('/teacher/assessments');
}

export async function saveAcademicSubject(formData: FormData) {
  const { supabase } = await requireSchoolRole(['academics_admin', 'system_super_admin']);
  const id = String(formData.get('subject_id') ?? '').trim();
  const name = requiredText(formData, 'name', 'Subject name');
  const code = requiredText(formData, 'code', 'Subject code').toUpperCase();
  const category = requiredText(formData, 'category', 'Subject category');
  const pathwayGroup = requiredText(formData, 'pathway_group', 'Pathway or subject group');
  const description = String(formData.get('description') ?? '').trim() || null;
  if (!/^[A-Z0-9_-]{2,20}$/.test(code)) throw new Error('Use 2–20 letters, numbers, underscores or hyphens for the subject code.');
  if (name.length > 100 || pathwayGroup.length > 100 || (description?.length ?? 0) > 1000) {
    throw new Error('Subject details exceed the allowed length.');
  }
  const { error } = id
    ? await supabase.from('subjects').update({ name, code, category, pathway_group: pathwayGroup, description }).eq('id', id)
    : await supabase.from('subjects').insert({ name, code, category, pathway_group: pathwayGroup, description, is_active: true });
  if (error) throw new Error(`Could not save subject: ${error.message}`);
  revalidatePath('/academics-admin/subjects');
  revalidatePath('/system-admin/subjects');
  revalidatePath('/academics-admin/subject-allocations');
  revalidatePath('/academics-admin/assessments');
  revalidatePath('/academics-admin/students');
  revalidatePath('/academics-admin/pathways');
  revalidatePath('/teacher/materials');
  revalidatePath('/student/materials');
}

export async function setAcademicSubjectStatus(formData: FormData) {
  const { supabase } = await requireSchoolRole(['academics_admin', 'system_super_admin']);
  const id = requiredText(formData, 'subject_id', 'Subject');
  const rawStatus = requiredText(formData, 'is_active', 'Subject status');
  if (!['true', 'false'].includes(rawStatus)) throw new Error('Choose a valid subject status.');
  const { error } = await supabase.from('subjects').update({ is_active: rawStatus === 'true' }).eq('id', id);
  if (error) throw new Error(`Could not update subject status: ${error.message}`);
  revalidatePath('/academics-admin/subjects');
  revalidatePath('/system-admin/subjects');
  revalidatePath('/academics-admin/subject-allocations');
  revalidatePath('/academics-admin/assessments');
  revalidatePath('/academics-admin/students');
  revalidatePath('/academics-admin/pathways');
  revalidatePath('/teacher/materials');
  revalidatePath('/student/materials');
}

export async function configureGradeSubjectOffering(formData: FormData) {
  const { user, supabase } = await requireSchoolRole(['academics_admin', 'system_super_admin']);
  const academicYearId = requiredText(formData, 'academic_year_id', 'Academic year');
  const gradeLevel = requiredText(formData, 'grade_level', 'Grade');
  const subjectId = requiredText(formData, 'subject_id', 'Subject');
  if (!gradeLevels.has(gradeLevel)) throw new Error('Choose Grade 10, Grade 11 or Grade 12.');
  const isActive = formData.get('is_active') === 'on';
  const { error } = await supabase.from('grade_subject_offerings').upsert({
    academic_year_id: academicYearId,
    grade_level: gradeLevel,
    subject_id: subjectId,
    is_active: isActive,
    configured_by: user.id,
    approval_status: isActive ? 'approved' : 'inactive',
    approved_by: isActive ? user.id : null,
    approved_at: isActive ? new Date().toISOString() : null,
    rejection_reason: null,
  }, { onConflict: 'academic_year_id,grade_level,subject_id' });
  if (error) throw new Error(`Could not save grade subject offering: ${error.message}`);
  revalidatePath('/academics-admin/subject-allocations');
  revalidatePath('/system-admin/offerings');
  revalidatePath('/academics-admin/teacher-allocations');
  revalidatePath('/academics-admin/assessments');
  revalidatePath('/academics-admin/students');
  revalidatePath('/academics-admin/pathways');
  revalidatePath('/teacher/materials');
  revalidatePath('/student/materials');
  revalidatePath('/admissions-admin/placement');
}

export async function saveGradeTeacherAllocation(formData: FormData) {
  const { supabase } = await requireSchoolRole(['academics_admin', 'system_super_admin']);
  const academicYearId = requiredText(formData, 'academic_year_id', 'Academic year');
  const gradeLevel = requiredText(formData, 'grade_level', 'Grade');
  const classId = requiredText(formData, 'class_id', 'Stream / class');
  const subjectId = requiredText(formData, 'subject_id', 'Subject');
  const teacherProfileId = requiredText(formData, 'teacher_profile_id', 'Teacher');
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!gradeLevels.has(gradeLevel) || !uuid.test(academicYearId) || !uuid.test(classId)
    || !uuid.test(subjectId) || !uuid.test(teacherProfileId)) {
    throw new Error('Select a configured academic year, grade stream, active subject and eligible staff member.');
  }
  const { error } = await supabase.rpc('replace_class_teacher_allocation', {
    target_academic_year_id: academicYearId,
    target_grade_level: gradeLevel,
    target_class_id: classId,
    target_subject_id: subjectId,
    target_teacher_profile_id: teacherProfileId,
  });
  if (error?.code === '23514') throw new Error(error.message);
  if (error) {
    console.error('replace_class_teacher_allocation RPC failed', { code: error.code, details: error.details, hint: error.hint });
    throw new Error('Could not save this teacher allocation. Verify the stream, subject offering and staff account.');
  }
  revalidatePath('/academics-admin/teacher-allocations');
  revalidatePath('/system-admin/teacher-allocations');
  revalidatePath('/teacher');
  revalidatePath('/teacher/materials');
  revalidatePath('/teacher/assignments');
  revalidatePath('/teacher/marks');
  revalidatePath('/admin/teaching');
  revalidatePath('/deputy-principal/teaching');
}

export async function endGradeTeacherAllocation(formData: FormData) {
  const { supabase } = await requireSchoolRole(['academics_admin', 'system_super_admin']);
  const allocationId = requiredText(formData, 'allocation_id', 'Teacher allocation');
  const { error } = await supabase.rpc('end_grade_teacher_allocation', { target_allocation_id: allocationId });
  if (error) throw new Error(`Could not end teacher allocation: ${error.message}`);
  revalidatePath('/academics-admin/teacher-allocations');
  revalidatePath('/system-admin/teacher-allocations');
  revalidatePath('/teacher');
  revalidatePath('/teacher/materials');
  revalidatePath('/teacher/assignments');
  revalidatePath('/teacher/marks');
  revalidatePath('/admin/teaching');
  revalidatePath('/deputy-principal/teaching');
}

export type RestoreGradeTeacherAllocationState = { error?: string; success?: string };

export async function restoreGradeTeacherAllocation(
  _previousState: RestoreGradeTeacherAllocationState,
  formData: FormData,
): Promise<RestoreGradeTeacherAllocationState> {
  const { supabase } = await requireSchoolRole(['academics_admin', 'system_super_admin']);
  const allocationId = String(formData.get('allocation_id') ?? '').trim();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(allocationId)) {
    return { error: 'Select a valid teacher allocation to restore.' };
  }

  const { data: allocation, error: allocationError } = await supabase.from('grade_teacher_allocations')
    .select('id,academic_year_id,grade_level,class_id,subject_id,teacher_profile_id,status')
    .eq('id', allocationId).maybeSingle();
  if (allocationError) return { error: `Could not load the previous allocation: ${allocationError.message}` };
  if (!allocation || allocation.status !== 'ended') {
    return { error: 'This allocation is no longer ended. Refresh the page to see its current status.' };
  }

  const { data: currentAllocations, error: currentAllocationsError } = await supabase.from('grade_teacher_allocations')
    .select('class_id,teacher_profile_id')
    .eq('academic_year_id', allocation.academic_year_id)
    .eq('grade_level', allocation.grade_level)
    .eq('subject_id', allocation.subject_id)
    .eq('status', 'active');
  if (currentAllocationsError) return { error: `Could not check current allocations: ${currentAllocationsError.message}` };
  const scopedAllocations = (currentAllocations ?? []).filter((current) =>
    allocation.class_id === null || current.class_id === null || current.class_id === allocation.class_id);
  const alreadyActiveForTeacher = scopedAllocations.some((current) =>
    current.class_id === allocation.class_id && current.teacher_profile_id === allocation.teacher_profile_id);
  if (alreadyActiveForTeacher) {
    revalidatePath('/academics-admin/teacher-allocations');
    revalidatePath('/system-admin/teacher-allocations');
    revalidatePath('/teacher');
    revalidatePath('/teacher/materials');
    revalidatePath('/teacher/assignments');
    revalidatePath('/teacher/marks');
    return { success: 'This teacher already has this active subject allocation. Refresh the teacher portal to see it.' };
  }
  const conflictingAllocation = scopedAllocations.length > 0;
  if (conflictingAllocation) {
    return { error: 'This subject is currently assigned to another teacher for this stream. Review the active allocation before restoring this one.' };
  }

  if (allocation.class_id) {
    const { data: classSubject, error: classSubjectError } = await supabase.from('class_subjects')
      .select('teacher_profile_id')
      .eq('class_id', allocation.class_id)
      .eq('subject_id', allocation.subject_id)
      .maybeSingle();
    if (classSubjectError) return { error: `Could not check the existing class subject: ${classSubjectError.message}` };
    if (classSubject?.teacher_profile_id && classSubject.teacher_profile_id !== allocation.teacher_profile_id) {
      return { error: 'This class subject is linked to another teacher. Review that assignment before restoring this one.' };
    }

    const { data: legacyAssignments, error: legacyAssignmentsError } = await supabase.from('teaching_assignments')
      .select('staff_profile_id')
      .eq('class_id', allocation.class_id)
      .eq('subject_id', allocation.subject_id);
    if (legacyAssignmentsError) return { error: `Could not check existing teaching assignments: ${legacyAssignmentsError.message}` };
    if ((legacyAssignments ?? []).some((assignment) => assignment.staff_profile_id !== allocation.teacher_profile_id)) {
      return { error: 'This class subject already has another teacher assignment. Review that assignment before restoring this one.' };
    }
  }

  const { error: restoreError } = allocation.class_id
    ? await supabase.rpc('replace_class_teacher_allocation', {
      target_academic_year_id: allocation.academic_year_id,
      target_grade_level: allocation.grade_level,
      target_class_id: allocation.class_id,
      target_subject_id: allocation.subject_id,
      target_teacher_profile_id: allocation.teacher_profile_id,
    })
    : await supabase.rpc('replace_grade_teacher_allocation', {
      target_academic_year_id: allocation.academic_year_id,
      target_grade_level: allocation.grade_level,
      target_subject_id: allocation.subject_id,
      target_teacher_profile_id: allocation.teacher_profile_id,
    });
  if (restoreError?.code === '23514') return { error: restoreError.message };
  if (restoreError) {
    console.error('Restoring teacher allocation failed', { code: restoreError.code, details: restoreError.details, hint: restoreError.hint });
    return { error: 'Could not restore this allocation. Verify the stream, subject offering and teacher account.' };
  }

  revalidatePath('/academics-admin/teacher-allocations');
  revalidatePath('/system-admin/teacher-allocations');
  revalidatePath('/teacher');
  revalidatePath('/teacher/materials');
  revalidatePath('/teacher/assignments');
  revalidatePath('/teacher/marks');
  revalidatePath('/admin/teaching');
  revalidatePath('/deputy-principal/teaching');
  return { success: 'Teacher allocation restored and made active.' };
}

export async function uploadGradeLearningMaterial(formData: FormData) {
  const { user, profile, supabase } = await requireSchoolRole(['teacher', 'academics_admin', 'system_super_admin']);
  const academicYearId = requiredText(formData, 'academic_year_id', 'Academic year');
  const gradeLevel = requiredText(formData, 'grade_level', 'Grade');
  const subjectId = requiredText(formData, 'subject_id', 'Subject');
  const resourceType = requiredText(formData, 'resource_type', 'Resource category');
  if (!gradeLevels.has(gradeLevel)) throw new Error('Choose Grade 10, Grade 11 or Grade 12.');
  if (!learningResourceCategories.has(resourceType) && !legacyLearningResourceCategories.has(resourceType)) {
    throw new Error('Choose a supported resource category.');
  }
  const { data: offering, error: offeringError } = await supabase.from('grade_subject_offerings')
    .select('id').eq('academic_year_id', academicYearId).eq('grade_level', gradeLevel)
    .eq('subject_id', subjectId).eq('is_active', true).maybeSingle();
  if (offeringError) throw new Error(`Could not verify the subject offering: ${offeringError.message}`);
  if (!offering) throw new Error('The selected subject is not offered in this grade and academic year.');
  if (profile.role === 'teacher') {
    const { data: allocation, error } = await supabase.from('grade_teacher_allocations')
      .select('id').eq('academic_year_id', academicYearId).eq('grade_level', gradeLevel)
      .eq('subject_id', subjectId).eq('teacher_profile_id', user.id).eq('status', 'active').maybeSingle();
    if (error) throw new Error(`Could not verify your teaching allocation: ${error.message}`);
    if (!allocation) throw new Error('You are not allocated to teach this grade and subject.');
  }
  const file = formData.get('file');
  const allowedTypes = new Set([
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'image/jpeg',
    'image/png',
  ]);
  if (!(file instanceof File) || file.size === 0) throw new Error('Choose a learning resource file.');
  if (!allowedTypes.has(file.type)) throw new Error('Upload a PDF, Word, PowerPoint, JPEG or PNG file.');
  if (file.size > 25 * 1024 * 1024) throw new Error('Learning resource files must be 25 MB or smaller.');
  const fileName = file.name.replace(/[^A-Za-z0-9._-]/g, '_').slice(-120) || 'resource';
  const storagePath = `${user.id}/${crypto.randomUUID()}-${fileName}`;
  const { error: uploadError } = await supabase.storage.from('academic-learning-centre')
    .upload(storagePath, file, { contentType: file.type, cacheControl: '60', upsert: false });
  if (uploadError) throw new Error(`Could not upload the learning resource: ${uploadError.message}`);
  const publishNow = (profile.role === 'academics_admin' || profile.role === 'system_super_admin') && formData.get('publish_now') === 'on';
  const publicationDate = optionalDate(formData, 'publication_date', 'Publication date');
  const { error: insertError } = await supabase.from('learning_materials').insert({
    class_id: null,
    academic_year_id: academicYearId,
    grade_level: gradeLevel,
    subject_id: subjectId,
    title: learningMaterialTitle('', resourceType, file.name),
    description: null,
    topic: null,
    resource_type: resourceType,
    visibility_scope: 'grade',
    selected_student_ids: [],
    target_grade_level: gradeLevel,
    target_stream: null,
    storage_path: storagePath,
    mime_type: file.type,
    file_size_bytes: file.size,
    created_by: user.id,
    published_at: publishNow ? (publicationDate ? new Date(`${publicationDate}T12:00:00`).toISOString() : new Date().toISOString()) : null,
    available_at: null,
    expires_at: null,
  });
  if (insertError) {
    const { error: cleanupError } = await supabase.storage.from('academic-learning-centre').remove([storagePath]);
    if (cleanupError) throw new Error(`Could not save resource metadata (${insertError.message}) or remove its uploaded file (${cleanupError.message}).`);
    throw new Error(`Could not save resource metadata: ${insertError.message}`);
  }
  revalidatePath('/teacher/materials');
  revalidatePath('/student/materials');
  revalidatePath('/student/notes');
  revalidatePath('/academics-admin/resources');
  revalidatePath('/system-admin/resources');
}

export async function setLearningMaterialPublication(formData: FormData) {
  const { supabase } = await requireSchoolRole(['academics_admin', 'system_super_admin']);
  const id = requiredText(formData, 'resource_id', 'Learning resource');
  const rawStatus = requiredText(formData, 'is_published', 'Publication status');
  if (!['true', 'false'].includes(rawStatus)) throw new Error('Choose a valid publication status.');
  const { error } = await supabase.from('learning_materials')
    .update({ published_at: rawStatus === 'true' ? new Date().toISOString() : null }).eq('id', id);
  if (error) throw new Error(`Could not update publication status: ${error.message}`);
  revalidatePath('/teacher/materials');
  revalidatePath('/student/materials');
  revalidatePath('/academics-admin/resources');
  revalidatePath('/system-admin/resources');
}

export async function updateGradeLearningMaterial(formData: FormData) {
  const { user, profile, supabase } = await requireSchoolRole(['teacher', 'academics_admin', 'system_super_admin']);
  const id = requiredText(formData, 'resource_id', 'Learning resource');
  const subjectId = requiredText(formData, 'subject_id', 'Subject');
  const resourceType = requiredText(formData, 'resource_type', 'Resource category');
  if (!learningResourceCategories.has(resourceType) && !legacyLearningResourceCategories.has(resourceType)) {
    throw new Error('Choose a supported resource category.');
  }
  const { data: material, error: materialError } = await supabase.from('learning_materials')
    .select('id,title,created_by,academic_year_id,grade_level,subject_id,storage_path').eq('id', id).single();
  if (materialError) throw new Error(`Could not load learning resource: ${materialError.message}`);
  if (profile.role === 'teacher' && material.created_by !== user.id) {
    throw new Error('You can edit only resources you uploaded.');
  }
  const { data: subject, error: subjectError } = await supabase.from('subjects')
    .select('id').eq('id', subjectId).eq('is_active', true).maybeSingle();
  if (subjectError) throw new Error(`Could not verify the selected subject: ${subjectError.message}`);
  if (!subject) throw new Error('Choose an active subject.');
  if (material.academic_year_id && material.grade_level) {
    const { data: offering, error: offeringError } = await supabase.from('grade_subject_offerings')
      .select('id').eq('academic_year_id', material.academic_year_id)
      .eq('grade_level', material.grade_level).eq('subject_id', subjectId).eq('is_active', true).maybeSingle();
    if (offeringError) throw new Error(`Could not verify the subject offering: ${offeringError.message}`);
    if (!offering) throw new Error('Choose a subject offered for this resource’s academic year and grade.');
  }
  if (profile.role === 'teacher') {
    const { data: allocation, error } = await supabase.from('grade_teacher_allocations')
      .select('id').eq('teacher_profile_id', user.id).eq('academic_year_id', material.academic_year_id ?? '')
      .eq('grade_level', material.grade_level ?? '').eq('subject_id', subjectId).eq('status', 'active').maybeSingle();
    if (error) throw new Error(`Could not verify your active teaching allocation: ${error.message}`);
    if (!allocation) throw new Error('You can assign this resource only to a subject currently allocated to you for this grade.');
  }
  const replacement = formData.get('file');
  const newFile = replacement instanceof File && replacement.size > 0 ? replacement : null;
  let newPath: string | null = null;
  if (newFile) {
    const allowed = new Set([
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'image/jpeg',
      'image/png',
    ]);
    if (!allowed.has(newFile.type)) throw new Error('Upload a PDF, Word, PowerPoint, JPEG or PNG file.');
    if (newFile.size > 25 * 1024 * 1024) throw new Error('Learning resource files must be 25 MB or smaller.');
    const fileName = newFile.name.replace(/[^A-Za-z0-9._-]/g, '_').slice(-120) || 'resource';
    newPath = `${user.id}/${crypto.randomUUID()}-${fileName}`;
    const { error } = await supabase.storage.from('academic-learning-centre')
      .upload(newPath, newFile, { contentType: newFile.type, cacheControl: '60', upsert: false });
    if (error) throw new Error(`Could not upload the replacement file: ${error.message}`);
  }
  const { error } = await supabase.from('learning_materials').update({
    title: learningMaterialTitle('', resourceType, newFile?.name),
    description: null,
    topic: null,
    subject_id: subjectId,
    resource_type: resourceType,
    ...(newFile && newPath ? { storage_path: newPath, mime_type: newFile.type, file_size_bytes: newFile.size } : {}),
  }).eq('id', id);
  if (error) {
    if (newPath) await supabase.storage.from('academic-learning-centre').remove([newPath]);
    throw new Error(`Could not update resource details: ${error.message}`);
  }
  if (newFile) {
    const { error: cleanupError } = await supabase.storage.from('academic-learning-centre').remove([material.storage_path]);
    if (cleanupError) throw new Error(`Resource details were updated, but the previous file could not be removed: ${cleanupError.message}`);
  }
  revalidatePath('/teacher/materials');
  revalidatePath('/student/materials');
  revalidatePath('/academics-admin/resources');
  revalidatePath('/system-admin/resources');
}

export async function deleteGradeLearningMaterial(formData: FormData) {
  const { user, profile, supabase } = await requireSchoolRole(['teacher', 'academics_admin', 'system_super_admin']);
  const id = requiredText(formData, 'resource_id', 'Learning resource');
  const { data: material, error } = await supabase.from('learning_materials')
    .select('id,created_by,academic_year_id,grade_level,subject_id,storage_path').eq('id', id).single();
  if (error) throw new Error(`Could not load learning resource: ${error.message}`);
  if (profile.role === 'teacher') {
    if (material.created_by !== user.id) throw new Error('You can delete only resources you uploaded.');
    const { data: allocation, error: allocationError } = await supabase.from('grade_teacher_allocations')
      .select('id').eq('teacher_profile_id', user.id).eq('academic_year_id', material.academic_year_id ?? '')
      .eq('grade_level', material.grade_level ?? '').eq('subject_id', material.subject_id).eq('status', 'active').maybeSingle();
    if (allocationError) throw new Error(`Could not verify your active teaching allocation: ${allocationError.message}`);
    if (!allocation) throw new Error('You are no longer allocated to this grade and subject.');
  }
  const { error: storageError } = await supabase.storage.from('academic-learning-centre').remove([material.storage_path]);
  if (storageError) throw new Error(`Could not remove the private resource file: ${storageError.message}`);
  const { error: deleteError } = await supabase.from('learning_materials').delete().eq('id', id);
  if (deleteError) throw new Error(`The resource file was removed, but its record could not be deleted: ${deleteError.message}`);
  revalidatePath('/teacher/materials');
  revalidatePath('/student/materials');
  revalidatePath('/academics-admin/resources');
  revalidatePath('/system-admin/resources');
}

export async function createGradeAssignment(formData: FormData) {
  const { user, supabase } = await requireSchoolRole(['teacher']);
  const title = requiredText(formData, 'title', 'Assignment title');
  const academicYearId = requiredText(formData, 'academic_year_id', 'Academic year');
  const gradeLevel = requiredText(formData, 'grade_level', 'Grade');
  const subjectId = requiredText(formData, 'subject_id', 'Subject');
  const instructions = requiredText(formData, 'instructions', 'Instructions');
  const termId = requiredText(formData, 'term_id', 'Term');
  const assignmentType = requiredText(formData, 'assignment_type', 'Assignment type');
  const submissionType = requiredText(formData, 'submission_type', 'Submission type');
  if (!gradeLevels.has(gradeLevel)) throw new Error('Choose Grade 10, Grade 11 or Grade 12.');
  if (!['written','homework','research_project','practical','revision','worksheet','group_project','other'].includes(assignmentType)) {
    throw new Error('Choose a supported assignment type.');
  }
  if (!['file','text','file_or_text'].includes(submissionType)) throw new Error('Choose a valid submission type.');
  if (title.length > 150 || instructions.length > 10000) throw new Error('Assignment title or instructions exceed the allowed length.');
  const maxScoreRaw = String(formData.get('max_score') ?? '').trim();
  const maxScore = maxScoreRaw ? Number(maxScoreRaw) : null;
  if (maxScore !== null && (!Number.isFinite(maxScore) || maxScore <= 0 || maxScore > 10000)) {
    throw new Error('Maximum score must be greater than zero and at most 10,000.');
  }
  const { data: teacherAllocation, error: teacherAllocationError } = await supabase.from('grade_teacher_allocations')
    .select('id').eq('teacher_profile_id', user.id).eq('academic_year_id', academicYearId)
    .eq('grade_level', gradeLevel).eq('subject_id', subjectId).eq('status', 'active').maybeSingle();
  if (teacherAllocationError) throw new Error(`Could not verify your teaching allocation: ${teacherAllocationError.message}`);
  if (!teacherAllocation) throw new Error('You are not allocated to teach this grade and subject.');
  const [offeringResult, termResult] = await Promise.all([
    supabase.from('grade_subject_offerings').select('id').eq('academic_year_id', academicYearId)
      .eq('grade_level', gradeLevel).eq('subject_id', subjectId).eq('is_active', true).maybeSingle(),
    supabase.from('terms').select('id,academic_year_id').eq('id', termId).eq('academic_year_id', academicYearId).maybeSingle(),
  ]);
  if (offeringResult.error) throw new Error(`Could not verify the subject offering: ${offeringResult.error.message}`);
  if (!offeringResult.data) throw new Error('This subject is not offered in the selected grade and academic year.');
  if (termResult.error) throw new Error(`Could not verify the academic term: ${termResult.error.message}`);
  if (!termResult.data) throw new Error('Choose a term belonging to the selected academic year.');

  const dueAt = String(formData.get('due_at') ?? '').trim() || null;
  const issueAt = String(formData.get('issued_at') ?? '').trim() || new Date().toISOString();
  const file = formData.get('attachment');
  let attachmentPath: string | null = null;
  if (file instanceof File && file.size > 0) {
    validateAssignmentFile(file);
    const fileName = file.name.replace(/[^A-Za-z0-9._-]/g, '_').slice(-120) || 'assignment';
    attachmentPath = `${user.id}/assignments/${crypto.randomUUID()}-${fileName}`;
    const { error: uploadError } = await supabase.storage.from('academic-assignment-files')
      .upload(attachmentPath, file, { contentType: file.type, cacheControl: '60', upsert: false });
    if (uploadError) throw new Error(`Could not upload the assignment attachment: ${uploadError.message}`);
  }
  const { error } = await supabase.from('assignment_records').insert({
    class_id: null,
    academic_year_id: academicYearId,
    grade_level: gradeLevel,
    term_id: termId,
    subject_id: subjectId,
    created_by: user.id,
    title,
    topic: String(formData.get('topic') ?? '').trim() || null,
    assignment_type: assignmentType,
    submission_type: submissionType,
    instructions,
    due_at: dueAt,
    issued_at: issueAt,
    max_score: maxScore,
    attachment_path: attachmentPath,
    published_at: formData.get('publish_now') === 'on' ? new Date().toISOString() : null,
  });
  if (error) {
    if (attachmentPath) {
      const { error: cleanupError } = await supabase.storage.from('academic-assignment-files').remove([attachmentPath]);
      if (cleanupError) throw new Error(`Could not save the assignment (${error.message}) or remove its attachment (${cleanupError.message}).`);
    }
    throw new Error(`Could not save assignment: ${error.message}`);
  }
  revalidatePath('/teacher/assignments');
  revalidatePath('/student/assignments');
  revalidatePath('/parent/assignments');
  revalidatePath('/academics-admin/assignments');
}

export async function editGradeAssignment(formData: FormData) {
  const { user, supabase } = await requireSchoolRole(['teacher']);
  const id = requiredText(formData, 'assignment_id', 'Assignment');
  const { data: assignment, error: assignmentError } = await supabase.from('assignment_records')
    .select('id,created_by,published_at,academic_year_id,grade_level,subject_id').eq('id', id).single();
  if (assignmentError) throw new Error(`Could not load assignment: ${assignmentError.message}`);
  if (assignment.created_by !== user.id || assignment.published_at) {
    throw new Error('Only your unpublished assignments can be edited.');
  }
  if (!assignment.academic_year_id || !assignment.grade_level) throw new Error('Only grade-based assignments can be edited here.');
  const title = requiredText(formData, 'title', 'Assignment title');
  const instructions = requiredText(formData, 'instructions', 'Instructions');
  const termId = requiredText(formData, 'term_id', 'Term');
  if (title.length > 150 || instructions.length > 10000) throw new Error('Assignment title or instructions exceed the allowed length.');
  const [allocationResult, termResult] = await Promise.all([
    supabase.from('grade_teacher_allocations').select('id').eq('teacher_profile_id', user.id)
      .eq('academic_year_id', assignment.academic_year_id).eq('grade_level', assignment.grade_level)
      .eq('subject_id', assignment.subject_id).eq('status', 'active').maybeSingle(),
    supabase.from('terms').select('id').eq('id', termId).eq('academic_year_id', assignment.academic_year_id).maybeSingle(),
  ]);
  if (allocationResult.error) throw new Error(`Could not verify your teaching allocation: ${allocationResult.error.message}`);
  if (!allocationResult.data) throw new Error('You are no longer allocated to this grade and subject.');
  if (termResult.error) throw new Error(`Could not verify the term: ${termResult.error.message}`);
  if (!termResult.data) throw new Error('Choose a term belonging to the assignment academic year.');
  const maxScoreRaw = String(formData.get('max_score') ?? '').trim();
  const maxScore = maxScoreRaw ? Number(maxScoreRaw) : null;
  if (maxScore !== null && (!Number.isFinite(maxScore) || maxScore <= 0 || maxScore > 10000)) {
    throw new Error('Maximum score must be greater than zero and at most 10,000.');
  }
  const dueAt = String(formData.get('due_at') ?? '').trim() || null;
  const assignmentType = requiredText(formData, 'assignment_type', 'Assignment type');
  const submissionType = requiredText(formData, 'submission_type', 'Submission type');
  if (!['written','homework','research_project','practical','revision','worksheet','group_project','other'].includes(assignmentType)) {
    throw new Error('Choose a supported assignment type.');
  }
  if (!['file','text','file_or_text'].includes(submissionType)) throw new Error('Choose a valid submission type.');
  const { error } = await supabase.from('assignment_records').update({
    title,
    topic: String(formData.get('topic') ?? '').trim() || null,
    instructions,
    term_id: termId,
    due_at: dueAt,
    max_score: maxScore,
    assignment_type: assignmentType,
    submission_type: submissionType,
  }).eq('id', id).eq('created_by', user.id).is('published_at', null);
  if (error) throw new Error(`Could not update assignment: ${error.message}`);
  revalidatePath('/teacher/assignments');
  revalidatePath('/student/assignments');
  revalidatePath('/academics-admin/assignments');
}

export async function submitGradeAssignment(formData: FormData) {
  const { user, supabase } = await requireSchoolRole(['student']);
  const assignmentId = requiredText(formData, 'assignment_id', 'Assignment');
  const submissionText = String(formData.get('submission_text') ?? '').trim();
  if (submissionText.length > 10000) throw new Error('Assignment response cannot exceed 10,000 characters.');
  const rawFile = formData.get('submission_file');
  const submissionFile = rawFile instanceof File && rawFile.size > 0 ? rawFile : null;
  if (!submissionText && !submissionFile) throw new Error('Enter a response or attach your completed work.');
  if (submissionFile) validateAssignmentFile(submissionFile);
  const [assignmentResult, studentResult] = await Promise.all([
    supabase.from('assignment_records')
      .select('id,academic_year_id,grade_level,subject_id,published_at,due_at,submission_type')
      .eq('id', assignmentId).single(),
    supabase.from('students').select('id,class_id').eq('profile_id', user.id).maybeSingle(),
  ]);
  if (assignmentResult.error) throw new Error(`Could not load assignment: ${assignmentResult.error.message}`);
  if (studentResult.error) throw new Error(`Could not load student enrollment: ${studentResult.error.message}`);
  const assignment = assignmentResult.data;
  const student = studentResult.data;
  if (!assignment.published_at) throw new Error('This assignment is not published.');
  if (!student) throw new Error('No student record is linked to this account.');
  if (assignment.submission_type === 'file' && !submissionFile) throw new Error('This assignment requires a file upload.');
  if (assignment.submission_type === 'text' && !submissionText) throw new Error('This assignment requires a written response.');
  if (assignment.academic_year_id && assignment.grade_level) {
    if (!student.class_id) throw new Error('No grade enrollment is linked to this student account.');
    const [classResult, selectionResult] = await Promise.all([
      supabase.from('classes').select('grade_level,academic_year_id').eq('id', student.class_id).single(),
      supabase.from('student_subject_selections').select('id').eq('student_id', student.id)
        .eq('subject_id', assignment.subject_id).eq('academic_year_id', assignment.academic_year_id).eq('status', 'current').maybeSingle(),
    ]);
    if (classResult.error) throw new Error(`Could not verify student grade: ${classResult.error.message}`);
    if (selectionResult.error) throw new Error(`Could not verify student subject enrollment: ${selectionResult.error.message}`);
    if (classResult.data.grade_level !== assignment.grade_level || classResult.data.academic_year_id !== assignment.academic_year_id || !selectionResult.data) {
      throw new Error('This assignment is not available to the student’s enrolled grade and subjects.');
    }
  }
  const { data: existing, error: existingError } = await supabase.from('assignment_submissions')
    .select('id,status,storage_path').eq('assignment_id', assignmentId).eq('student_profile_id', user.id).maybeSingle();
  if (existingError) throw new Error(`Could not check previous submission: ${existingError.message}`);
  if (existing && existing.status !== 'returned') throw new Error('This assignment has already been submitted and is not open for resubmission.');

  let storagePath: string | null = null;
  if (submissionFile) {
    const fileName = submissionFile.name.replace(/[^A-Za-z0-9._-]/g, '_').slice(-120) || 'submission';
    storagePath = `${user.id}/submissions/${crypto.randomUUID()}-${fileName}`;
    const { error: uploadError } = await supabase.storage.from('academic-assignment-files')
      .upload(storagePath, submissionFile, { contentType: submissionFile.type, cacheControl: '60', upsert: false });
    if (uploadError) throw new Error(`Could not upload your assignment: ${uploadError.message}`);
  }
  if (existing?.status === 'returned') {
    const { error } = await supabase.rpc('resubmit_assignment_submission', {
      target_submission_id: existing.id,
      new_submission_text: submissionText,
      new_submission_storage_path: storagePath,
    });
    if (error) {
      if (storagePath) await supabase.storage.from('academic-assignment-files').remove([storagePath]);
      throw new Error(`Could not resubmit work: ${error.message}`);
    }
    if (existing.storage_path) {
      const { error: cleanupError } = await supabase.storage.from('academic-assignment-files').remove([existing.storage_path]);
      if (cleanupError) throw new Error(`Your resubmission was saved, but its previous attachment could not be removed: ${cleanupError.message}`);
    }
  } else {
    const { error } = await supabase.from('assignment_submissions').insert({
      assignment_id: assignmentId,
      student_id: student.id,
      student_profile_id: user.id,
      submission_text: submissionText || null,
      storage_path: storagePath,
      status: 'submitted',
      is_late: Boolean(assignment.due_at && new Date(assignment.due_at).getTime() < Date.now()),
    });
    if (error) {
      if (storagePath) {
        const { error: cleanupError } = await supabase.storage.from('academic-assignment-files').remove([storagePath]);
        if (cleanupError) throw new Error(`Could not save submission (${error.message}) or remove its uploaded file (${cleanupError.message}).`);
      }
      throw new Error(`Could not save your submission: ${error.message}`);
    }
  }
  revalidatePath('/student/assignments');
  revalidatePath('/student/submissions');
  revalidatePath('/teacher/submissions');
  revalidatePath('/teacher/assignments');
  revalidatePath('/parent/assignments');
}

export async function uploadLearningMaterial(formData: FormData) {
  const { user, supabase } = await requireSchoolRole(['teacher']);
  const title = requiredText(formData, 'title', 'Resource title');
  const classId = requiredText(formData, 'class_id', 'Class');
  const subjectId = requiredText(formData, 'subject_id', 'Subject');
  const resourceType = requiredText(formData, 'resource_type', 'Resource type');
  const visibility = requiredText(formData, 'visibility_scope', 'Visibility');
  const file = formData.get('file');
  const allowedTypes = new Set([
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'image/jpeg',
    'image/png',
  ]);
  if (!(file instanceof File) || file.size === 0) throw new Error('Choose a learning resource file.');
  if (!allowedTypes.has(file.type)) throw new Error('Upload a PDF, Word, PowerPoint, JPEG or PNG file.');
  if (file.size > 25 * 1024 * 1024) throw new Error('Learning resource files must be 25 MB or smaller.');
  if (!['class', 'grade', 'stream', 'selected'].includes(visibility)) throw new Error('Choose a valid visibility scope.');
  if (title.length > 150) throw new Error('Resource title cannot exceed 150 characters.');
  if (!['note', 'learning_guide', 'worksheet', 'assignment', 'practical_guide', 'presentation', 'other'].includes(resourceType)) {
    throw new Error('Choose a supported resource type.');
  }

  const { data: assignment, error: assignmentError } = await supabase.from('teaching_assignments')
    .select('class_id,subject_id').eq('staff_profile_id', user.id).eq('class_id', classId).eq('subject_id', subjectId).maybeSingle();
  if (assignmentError) throw new Error(assignmentError.message);
  const { data: classSubject, error: classSubjectError } = assignment
    ? { data: null, error: null }
    : await supabase.from('class_subjects').select('id').eq('class_id', classId).eq('subject_id', subjectId).eq('teacher_profile_id', user.id).maybeSingle();
  if (classSubjectError) throw new Error(classSubjectError.message);
  if (!assignment && !classSubject) throw new Error('You are not assigned to teach this class and subject.');

  const { data: classRecord, error: classError } = await supabase.from('classes')
    .select('id,grade_level,stream').eq('id', classId).single();
  if (classError) throw new Error(classError.message);
  if (classRecord.grade_level && !gradeLevels.has(classRecord.grade_level)) throw new Error('Learning resources can only target Grade 10, Grade 11 or Grade 12.');
  if (['grade', 'stream'].includes(visibility) && !classRecord.grade_level) throw new Error('Set the class grade before publishing grade- or stream-wide resources.');
  if (visibility === 'stream' && !classRecord.stream) throw new Error('Choose a class with a configured stream for stream visibility.');

  const selectedIds = formData.getAll('selected_student_ids').map(String).filter(Boolean);
  if (visibility === 'selected') {
    if (!selectedIds.length) throw new Error('Choose at least one learner for selected visibility.');
    const { data: selectedStudents, error: selectedError } = await supabase.from('students').select('id')
      .eq('class_id', classId).in('id', selectedIds);
    if (selectedError) throw new Error(selectedError.message);
    if ((selectedStudents ?? []).length !== new Set(selectedIds).size) throw new Error('Selected learners must belong to this class.');
  }
  if (visibility !== 'selected' && selectedIds.length) throw new Error('Selected learners are only allowed with selected visibility.');

  const fileName = file.name.replace(/[^A-Za-z0-9._-]/g, '_').slice(-120) || 'resource';
  const storagePath = `${user.id}/${crypto.randomUUID()}-${fileName}`;
  const { error: uploadError } = await supabase.storage.from('academic-learning-centre')
    .upload(storagePath, file, { contentType: file.type, cacheControl: '60', upsert: false });
  if (uploadError) throw new Error(`Could not upload the learning resource: ${uploadError.message}`);

  const publishNow = formData.get('publish_now') === 'on';
  const data = {
    class_id: classId,
    subject_id: subjectId,
    title,
    description: String(formData.get('description') ?? '').trim() || null,
    topic: String(formData.get('topic') ?? '').trim() || null,
    resource_type: resourceType,
    visibility_scope: visibility,
    selected_student_ids: visibility === 'selected' ? [...new Set(selectedIds)] : [],
    target_grade_level: ['grade', 'stream'].includes(visibility) ? classRecord.grade_level : null,
    target_stream: visibility === 'stream' ? classRecord.stream : null,
    storage_path: storagePath,
    mime_type: file.type,
    created_by: user.id,
    published_at: publishNow ? new Date().toISOString() : null,
    available_at: String(formData.get('available_at') ?? '').trim() || null,
    expires_at: String(formData.get('expires_at') ?? '').trim() || null,
  };
  const { error: insertError } = await supabase.from('learning_materials').insert(data);
  if (insertError) {
    const { error: cleanupError } = await supabase.storage.from('academic-learning-centre').remove([storagePath]);
    if (cleanupError) throw new Error(`Could not save resource metadata (${insertError.message}) or remove its uploaded file (${cleanupError.message}).`);
    throw new Error(`Could not save resource metadata: ${insertError.message}`);
  }
  revalidatePath('/teacher/materials');
  revalidatePath('/student/materials');
  revalidatePath('/academics-admin/resources');
}

function validateAssignmentFile(file: File) {
  const allowedTypes = new Set([
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'image/jpeg',
    'image/png',
  ]);
  if (!allowedTypes.has(file.type)) throw new Error('Attach a PDF, Word, PowerPoint, JPEG or PNG file.');
  if (file.size > 25 * 1024 * 1024) throw new Error('Assignment files must be 25 MB or smaller.');
}

export async function createAssignment(formData: FormData) {
  const { user, supabase } = await requireSchoolRole(['teacher']);
  const title = requiredText(formData, 'title', 'Assignment title');
  const classId = requiredText(formData, 'class_id', 'Class');
  const subjectId = requiredText(formData, 'subject_id', 'Subject');
  const instructions = requiredText(formData, 'instructions', 'Instructions');
  const maxScoreRaw = String(formData.get('max_score') ?? '').trim();
  const maxScore = maxScoreRaw ? Number(maxScoreRaw) : null;
  if (title.length > 150 || instructions.length > 10000) throw new Error('Assignment title or instructions exceed the allowed length.');
  if (maxScore !== null && (!Number.isFinite(maxScore) || maxScore <= 0 || maxScore > 10000)) {
    throw new Error('Maximum score must be greater than zero and at most 10,000.');
  }
  const { data: assignment, error: assignmentError } = await supabase.from('teaching_assignments')
    .select('id').eq('staff_profile_id', user.id).eq('class_id', classId).eq('subject_id', subjectId).maybeSingle();
  if (assignmentError) throw new Error(assignmentError.message);
  const { data: classSubject, error: classSubjectError } = assignment
    ? { data: null, error: null }
    : await supabase.from('class_subjects').select('id').eq('class_id', classId).eq('subject_id', subjectId).eq('teacher_profile_id', user.id).maybeSingle();
  if (classSubjectError) throw new Error(classSubjectError.message);
  if (!assignment && !classSubject) throw new Error('You are not assigned to teach this class and subject.');
  const dueAt = String(formData.get('due_at') ?? '').trim() || null;
  const issueAt = String(formData.get('issued_at') ?? '').trim() || new Date().toISOString();
  const publishNow = formData.get('publish_now') === 'on';
  const file = formData.get('attachment');
  let attachmentPath: string | null = null;
  if (file instanceof File && file.size > 0) {
    validateAssignmentFile(file);
    const fileName = file.name.replace(/[^A-Za-z0-9._-]/g, '_').slice(-120) || 'assignment';
    attachmentPath = `${user.id}/assignments/${crypto.randomUUID()}-${fileName}`;
    const { error: uploadError } = await supabase.storage.from('academic-assignment-files')
      .upload(attachmentPath, file, { contentType: file.type, cacheControl: '60', upsert: false });
    if (uploadError) throw new Error(`Could not upload the assignment attachment: ${uploadError.message}`);
  }
  const { error } = await supabase.from('assignment_records').insert({
    class_id: classId,
    subject_id: subjectId,
    created_by: user.id,
    title,
    instructions,
    due_at: dueAt,
    issued_at: issueAt,
    max_score: maxScore,
    attachment_path: attachmentPath,
    published_at: publishNow ? new Date().toISOString() : null,
  });
  if (error) {
    if (attachmentPath) {
      const { error: cleanupError } = await supabase.storage.from('academic-assignment-files').remove([attachmentPath]);
      if (cleanupError) throw new Error(`Could not save the assignment (${error.message}) or remove its attachment (${cleanupError.message}).`);
    }
    throw new Error(error.message);
  }
  revalidatePath('/teacher/assignments');
  revalidatePath('/student/assignments');
  revalidatePath('/parent/assignments');
}

export async function publishAssignment(formData: FormData) {
  const { user, supabase } = await requireSchoolRole(['teacher']);
  const assignmentId = requiredText(formData, 'assignment_id', 'Assignment');
  const { data: assignment, error: assignmentError } = await supabase.from('assignment_records')
    .select('id,created_by,published_at').eq('id', assignmentId).single();
  if (assignmentError) throw new Error(assignmentError.message);
  if (assignment.created_by !== user.id) throw new Error('You can publish only assignments you created.');
  if (assignment.published_at) throw new Error('This assignment has already been published.');
  const { data: updatedAssignment, error } = await supabase.from('assignment_records')
    .update({ published_at: new Date().toISOString() })
    .eq('id', assignment.id)
    .eq('created_by', user.id)
    .is('published_at', null)
    .select('id')
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!updatedAssignment) throw new Error('The assignment could not be published because it has already changed.');
  revalidatePath('/teacher/assignments');
  revalidatePath('/student/assignments');
  revalidatePath('/parent/assignments');
}

export async function submitAssignment(formData: FormData) {
  const { user, supabase } = await requireSchoolRole(['student']);
  const assignmentId = requiredText(formData, 'assignment_id', 'Assignment');
  const submissionText = String(formData.get('submission_text') ?? '').trim();
  if (submissionText.length > 10000) throw new Error('Assignment response cannot exceed 10,000 characters.');
  const file = formData.get('submission_file');
  const submissionFile = file instanceof File && file.size > 0 ? file : null;
  if (!submissionText && !submissionFile) throw new Error('Enter a response or attach your completed work.');
  if (submissionFile) validateAssignmentFile(submissionFile);
  const { data: assignment, error: assignmentError } = await supabase.from('assignment_records')
    .select('id,class_id,published_at,due_at').eq('id', assignmentId).single();
  if (assignmentError) throw new Error(assignmentError.message);
  if (!assignment.published_at) throw new Error('This assignment is not published.');
  const { data: student, error: studentError } = await supabase.from('students')
    .select('id,class_id').eq('profile_id', user.id).maybeSingle();
  if (studentError) throw new Error(`Could not load student enrollment: ${studentError.message}`);
  if (!student || !assignment.class_id || student.class_id !== assignment.class_id) {
    throw new Error('This assignment is not linked to the student’s class enrollment.');
  }
  const { data: existing, error: existingError } = await supabase.from('assignment_submissions')
    .select('id,status,storage_path').eq('assignment_id', assignmentId).eq('student_profile_id', user.id).maybeSingle();
  if (existingError) throw new Error(existingError.message);
  if (existing && existing.status !== 'returned') {
    throw new Error('This assignment has already been submitted and is not open for resubmission.');
  }

  let storagePath: string | null = null;
  if (submissionFile) {
    const fileName = submissionFile.name.replace(/[^A-Za-z0-9._-]/g, '_').slice(-120) || 'submission';
    storagePath = `${user.id}/submissions/${crypto.randomUUID()}-${fileName}`;
    const { error: uploadError } = await supabase.storage.from('academic-assignment-files')
      .upload(storagePath, submissionFile, { contentType: submissionFile.type, cacheControl: '60', upsert: false });
    if (uploadError) throw new Error(`Could not upload your assignment: ${uploadError.message}`);
  }
  if (existing?.status === 'returned') {
    const { error } = await supabase.rpc('resubmit_assignment_submission', {
      target_submission_id: existing.id,
      new_submission_text: submissionText,
      new_submission_storage_path: storagePath,
    });
    if (error) {
      if (storagePath) {
        const { error: cleanupError } = await supabase.storage.from('academic-assignment-files').remove([storagePath]);
        if (cleanupError) throw new Error(`Could not resubmit work (${error.message}) or remove the uploaded file (${cleanupError.message}).`);
      }
      throw new Error(error.message);
    }
    if (existing.storage_path) {
      const { error: cleanupError } = await supabase.storage.from('academic-assignment-files').remove([existing.storage_path]);
      if (cleanupError) throw new Error(`Your resubmission was saved, but its previous attachment could not be removed: ${cleanupError.message}`);
    }
  } else {
    const { error } = await supabase.from('assignment_submissions').insert({
      assignment_id: assignmentId,
      student_id: student.id,
      student_profile_id: user.id,
      submission_text: submissionText || null,
      storage_path: storagePath,
      status: 'submitted',
      is_late: Boolean(assignment.due_at && new Date(assignment.due_at).getTime() < Date.now()),
    });
    if (error) {
      if (storagePath) {
        const { error: cleanupError } = await supabase.storage.from('academic-assignment-files').remove([storagePath]);
        if (cleanupError) throw new Error(`Could not save submission (${error.message}) or remove its uploaded file (${cleanupError.message}).`);
      }
      throw new Error(error.message);
    }
  }

  revalidatePath('/student/assignments');
  revalidatePath('/student/submissions');
  revalidatePath('/teacher/submissions');
  revalidatePath('/parent/assignments');
}

export async function gradeAssignmentSubmission(formData: FormData) {
  const { supabase } = await requireSchoolRole(['teacher']);
  const submissionId = requiredText(formData, 'submission_id', 'Submission');
  const status = requiredText(formData, 'status', 'Grading decision');
  const feedback = String(formData.get('feedback') ?? '').trim();
  if (!['returned', 'accepted'].includes(status)) throw new Error('Choose return or accept for the grading decision.');
  if (feedback.length > 2000) throw new Error('Teacher feedback cannot exceed 2,000 characters.');
  const scoreRaw = String(formData.get('score') ?? '').trim();
  const score = scoreRaw ? Number(scoreRaw) : null;
  if (score !== null && (!Number.isFinite(score) || score < 0)) throw new Error('Enter a non-negative score.');
  const { error } = await supabase.rpc('grade_assignment_submission', {
    target_submission_id: submissionId,
    review_status: status,
    teacher_feedback: feedback || null,
    awarded_score: score,
  });
  if (error) throw new Error(error.message);
  revalidatePath('/teacher/submissions');
  revalidatePath('/student/submissions');
  revalidatePath('/student/assignments');
}

async function saveAssessmentMarksCore(formData: FormData) {
  const { user, profile, supabase } = await requireSchoolRole([
    'teacher', 'principal_admin', 'deputy_principal', 'academics_admin', 'system_super_admin',
  ]);
  const assessmentId = requiredText(formData, 'assessment_id', 'Assessment');
  const assessmentResult = await supabase.from('assessments')
    .select('id,class_id,subject_id,max_score,max_score_configured,assigned_teacher_profile_id,workflow_status')
    .eq('id', assessmentId)
    .single();
  if (assessmentResult.error) throw new Error(assessmentResult.error.message);
  const assessment = assessmentResult.data;
  if (assessment.workflow_status !== 'open') throw new Error('This assessment is not open for marks entry.');
  if (!assessment.max_score_configured) throw new Error('An academic administrator must set this subject maximum before marks can be saved.');

  if (['teacher', 'principal_admin', 'deputy_principal'].includes(profile.role)) {
    if (assessment.assigned_teacher_profile_id && assessment.assigned_teacher_profile_id !== user.id) {
      throw new Error('This assessment is assigned to another teacher.');
    }
    const assignment = await supabase.from('teaching_assignments').select('id')
      .eq('staff_profile_id', user.id).eq('class_id', assessment.class_id).eq('subject_id', assessment.subject_id).maybeSingle();
    if (assignment.error) throw new Error(assignment.error.message);
    const classSubject = await supabase.from('class_subjects').select('id')
      .eq('teacher_profile_id', user.id).eq('class_id', assessment.class_id).eq('subject_id', assessment.subject_id).maybeSingle();
    if (classSubject.error) throw new Error(classSubject.error.message);
    if (!assignment.data && !classSubject.data) throw new Error('You are not assigned to this class and subject.');
  }

  const submittedScores = new Map<string, { score: number; remarks: string | null; competency: string | null }>();
  for (const [key, rawValue] of formData.entries()) {
    const match = /^score_([0-9a-f-]{36})$/i.exec(key);
    if (!match) continue;
    const rawScore = String(rawValue).trim();
    if (!rawScore) continue;
    const score = Number(rawScore);
    if (!Number.isFinite(score) || score < 0 || score > assessment.max_score) {
      throw new Error(`Score for learner ${match[1]} must be between 0 and ${assessment.max_score}.`);
    }
    if (submittedScores.size >= 500) throw new Error('Save at most 500 learners at a time.');
    submittedScores.set(match[1], {
      score,
      remarks: String(formData.get(`remarks_${match[1]}`) ?? '').trim() || null,
      competency: String(formData.get(`competency_${match[1]}`) ?? '').trim() || null,
    });
  }
  if (submittedScores.size === 0) throw new Error('Enter at least one score before saving.');

  const studentIds = [...submittedScores.keys()];
  const studentResult = await supabase.from('assessment_student_roster').select('student_id')
    .eq('assessment_id', assessment.id).in('student_id', studentIds);
  if (studentResult.error) throw new Error(studentResult.error.message);
  const eligibleStudents = new Set((studentResult.data ?? []).map((student) => student.student_id));
  if (eligibleStudents.size !== studentIds.length) throw new Error('One or more learners are not enrolled in this subject marksheet.');

  const rows = [...submittedScores.entries()].map(([studentId, mark]) => ({
    assessment_id: assessment.id,
    student_id: studentId,
    score: mark.score,
    teacher_remarks: mark.remarks,
    competency_level: mark.competency,
    recorded_by: user.id,
    workflow_status: 'draft',
  }));
  const { error } = await supabase.from('examination_marks').upsert(rows, { onConflict: 'assessment_id,student_id' });
  if (error) throw new Error(error.message);
  revalidatePath('/academics-admin/marks');
  revalidatePath('/system-admin/marks');
  revalidatePath('/system-admin/results');
  revalidatePath('/system-admin/reports');
  revalidatePath('/teacher/marks');
  revalidatePath('/student/results');
  revalidatePath('/parent/results');
}

export async function saveAssessmentMarksWithFeedback(
  _previousState: { error?: string; success?: string },
  formData: FormData,
): Promise<{ error?: string; success?: string }> {
  try {
    await saveAssessmentMarksCore(formData);
    return { success: 'Draft marks saved successfully.' };
  } catch (error) {
    return { error: error instanceof Error ? error.message : 'Could not save draft marks.' };
  }
}

export async function transitionAssessmentMarks(formData: FormData) {
  const { profile, supabase } = await requireSchoolRole([
    'teacher', 'principal_admin', 'deputy_principal', 'academics_admin', 'system_super_admin',
  ]);
  const assessmentId = requiredText(formData, 'assessment_id', 'Assessment');
  const targetStatus = requiredText(formData, 'target_status', 'Workflow action');
  const { data: assessment, error: assessmentError } = await supabase.from('assessments')
    .select('exam_id').eq('id', assessmentId).single();
  if (assessmentError) throw new Error(`Could not verify the assessment workflow: ${assessmentError.message}`);
  if (assessment.exam_id && (targetStatus === 'published' || targetStatus === 'unpublished')) {
    throw new Error('Publish or unpublish this exam from its exam-level controls so all selected subjects transition together.');
  }
  const allowIncomplete = formData.get('allow_incomplete') === 'on';
  const reason = String(formData.get('transition_reason') ?? '').trim();
  if (allowIncomplete && targetStatus !== 'published') {
    throw new Error('Incomplete-publication override is only valid when publishing results.');
  }
  if ((targetStatus === 'unpublished' || allowIncomplete) && reason.length < 10) {
    throw new Error('Provide a reason of at least 10 characters for this publication action.');
  }
  const teachingRole = ['teacher', 'principal_admin', 'deputy_principal'].includes(profile.role);
  if (teachingRole && targetStatus !== 'submitted') {
    throw new Error('Teaching accounts may submit assigned marks for review but cannot review or publish results.');
  }

  const { error } = teachingRole
    ? await supabase.rpc('submit_assigned_assessment_marks', { target_assessment_id: assessmentId })
    : await supabase.rpc('transition_academic_assessment_marks', {
      target_assessment_id: assessmentId,
      target_status: targetStatus,
      allow_incomplete: allowIncomplete,
      transition_reason: reason || null,
    });
  if (error) throw new Error(error.message);
  revalidatePath('/academics-admin/marks');
  revalidatePath('/teacher/marks');
  revalidatePath('/student/results');
  revalidatePath('/parent/results');
  revalidatePath('/academics-admin/results');
  revalidatePath('/academics-admin/reports');
}

export async function requestMarkAmendment(formData: FormData) {
  const { user, supabase } = await requireSchoolRole(['teacher', 'academics_admin', 'system_super_admin']);
  const markId = requiredText(formData, 'mark_id', 'Result');
  const reason = requiredText(formData, 'reason', 'Correction reason');
  const proposedScore = Number(formData.get('proposed_score'));
  if (!Number.isFinite(proposedScore) || proposedScore < 0 || reason.length < 5 || reason.length > 2000) {
    throw new Error('Enter a non-negative corrected score and a reason of 5–2,000 characters.');
  }
  const { data: mark, error: markError } = await supabase.from('examination_marks')
    .select('id,score,workflow_status').eq('id', markId).single();
  if (markError) throw new Error(markError.message);
  if (mark.workflow_status !== 'published') throw new Error('Amendment requests are only for published results.');
  const { error } = await supabase.from('assessment_mark_amendments').insert({
    examination_mark_id: mark.id,
    original_score: mark.score,
    proposed_score: proposedScore,
    reason,
    requested_by: user.id,
    status: 'pending',
  });
  if (error) throw new Error(error.message);
  revalidatePath('/academics-admin/results');
  revalidatePath('/teacher/marks');
}

export async function requestMarkVoid(formData: FormData) {
  const { user, supabase } = await requireSchoolRole(['teacher', 'academics_admin', 'system_super_admin']);
  const markId = requiredText(formData, 'mark_id', 'Result');
  const reason = requiredText(formData, 'reason', 'Void reason');
  if (reason.length < 5 || reason.length > 2000) {
    throw new Error('Provide a void reason of 5 to 2,000 characters.');
  }
  const { data: mark, error: markError } = await supabase.from('examination_marks')
    .select('id,score,workflow_status').eq('id', markId).single();
  if (markError) throw new Error(markError.message);
  if (mark.workflow_status !== 'published') throw new Error('Only published results can be submitted for voiding.');
  const { error } = await supabase.from('assessment_mark_amendments').insert({
    examination_mark_id: mark.id,
    original_score: mark.score,
    proposed_score: mark.score,
    proposed_action: 'void',
    reason,
    requested_by: user.id,
    status: 'pending',
  });
  if (error) throw new Error(error.message);
  revalidatePath('/academics-admin/results');
  revalidatePath('/system-admin/results');
  revalidatePath('/teacher/marks');
}

export async function removeUnpublishedAssessmentMark(
  _previousState: { error?: string; success?: string },
  formData: FormData,
): Promise<{ error?: string; success?: string }> {
  try {
    const { supabase } = await requireSchoolRole(['academics_admin', 'system_super_admin']);
    const markId = requiredText(formData, 'mark_id', 'Mark');
    const reason = requiredText(formData, 'reason', 'Removal reason');
    if (reason.length < 5 || reason.length > 2000) {
      return { error: 'Provide a removal reason of 5 to 2,000 characters.' };
    }
    const { error } = await supabase.rpc('remove_unpublished_academic_mark', {
      target_mark_id: markId,
      removal_reason: reason,
    });
    if (error) return { error: error.message };
    revalidatePath('/academics-admin/marks');
    revalidatePath('/academics-admin/results');
    revalidatePath('/system-admin/marks');
    return { success: 'Unpublished mark removed and recorded in the audit history.' };
  } catch (error) {
    return { error: error instanceof Error ? error.message : 'Could not remove the unpublished mark.' };
  }
}

export async function reviewMarkAmendment(formData: FormData) {
  const { supabase } = await requireSchoolRole(['academics_admin', 'system_super_admin']);
  const amendmentId = requiredText(formData, 'amendment_id', 'Amendment');
  const decision = requiredText(formData, 'decision', 'Review decision');
  if (decision === 'approved') {
    const { data: amendment, error: amendmentError } = await supabase.from('assessment_mark_amendments')
      .select('proposed_action').eq('id', amendmentId).single();
    if (amendmentError) throw new Error(amendmentError.message);
    const { error } = amendment.proposed_action === 'void'
      ? await supabase.rpc('void_published_academic_mark', { target_amendment_id: amendmentId })
      : await supabase.rpc('apply_academic_mark_amendment', { target_amendment_id: amendmentId });
    if (error) throw new Error(error.message);
  } else if (decision === 'rejected') {
    const { error } = await supabase.rpc('reject_academic_mark_amendment', { target_amendment_id: amendmentId });
    if (error) throw new Error(error.message);
  } else {
    throw new Error('Choose an approved or rejected amendment decision.');
  }
  revalidatePath('/academics-admin/results');
  revalidatePath('/system-admin/results');
  revalidatePath('/academics-admin/marks');
  revalidatePath('/student/results');
  revalidatePath('/parent/results');
}

export type StudentAcademicPathwayState = { error?: string; success?: string };

export async function updateStudentAcademicPathway(
  _previousState: StudentAcademicPathwayState,
  formData: FormData,
): Promise<StudentAcademicPathwayState> {
  try {
    const { supabase } = await requireSchoolRole(['academics_admin', 'system_super_admin']);
    const studentId = requiredText(formData, 'student_id', 'Student');
    const pathwayId = requiredText(formData, 'pathway_id', 'Pathway');
    const trackId = String(formData.get('track_id') ?? '').trim() || null;
    const reason = requiredText(formData, 'change_reason', 'Change reason');
    const rawSubjects = requiredText(formData, 'subject_ids', 'Subject selections');
    const subjectIds: unknown = JSON.parse(rawSubjects);
    const validUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!validUuid.test(studentId) || !validUuid.test(pathwayId) || (trackId && !validUuid.test(trackId))
      || !Array.isArray(subjectIds) || subjectIds.length > 7
      || subjectIds.some((id) => typeof id !== 'string' || !validUuid.test(id))
      || new Set(subjectIds).size !== subjectIds.length
      || reason.length < 5 || reason.length > 2000) {
      return { error: 'The pathway change is invalid. Choose an active pathway, at most seven unique subjects, and a reason of 5–2,000 characters.' };
    }
    const { error } = await supabase.rpc('set_student_academic_pathway', {
      target_student_id: studentId,
      target_pathway_id: pathwayId,
      target_track_id: trackId,
      target_subject_ids: subjectIds,
      target_reason: reason,
    });
    if (error) return { error: `Could not save the student pathway change: ${error.message}` };
    revalidatePath('/academics-admin/students');
    revalidatePath('/system-admin/students');
    revalidatePath('/student');
    revalidatePath('/parent');
    return { success: 'Pathway, subject selections, and academic change history updated.' };
  } catch (error) {
    return { error: error instanceof Error ? error.message : 'Could not save the pathway change.' };
  }
}

export async function updateStudentAcademicStatus(
  _previousState: { error?: string; success?: string },
  formData: FormData,
): Promise<{ error?: string; success?: string }> {
  try {
    const { supabase } = await requireSchoolRole(['academics_admin', 'system_super_admin']);
    const studentId = requiredText(formData, 'student_id', 'Student');
    const status = requiredText(formData, 'status', 'Student status');
    const reason = requiredText(formData, 'reason', 'Reason');
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(studentId)
      || !['active', 'inactive', 'graduated', 'transferred'].includes(status)
      || reason.length < 5 || reason.length > 2000) {
      return { error: 'Choose a valid student status and provide a reason of 5 to 2,000 characters.' };
    }
    const { error } = await supabase.rpc('set_student_academic_status', {
      target_student_id: studentId,
      target_status: status,
      status_reason: reason,
    });
    if (error) return { error: `Could not update student status: ${error.message}` };
    revalidatePath('/academics-admin/students');
    revalidatePath('/system-admin/students');
    revalidatePath('/student');
    revalidatePath('/parent');
    return { success: 'Student status updated and recorded in the academic audit history.' };
  } catch (error) {
    return { error: error instanceof Error ? error.message : 'Could not update student status.' };
  }
}

export async function updateStudentAdmissionNumber(
  _previousState: { error?: string; success?: string },
  formData: FormData,
): Promise<{ error?: string; success?: string }> {
  try {
    const { supabase } = await requireSchoolRole(['academics_admin', 'system_super_admin']);
    const studentId = requiredText(formData, 'student_id', 'Student');
    const admissionNumber = requiredText(formData, 'admission_number', 'Admission number').toUpperCase();
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(studentId)
      || !/^[A-Z0-9][A-Z0-9/_-]{1,39}$/.test(admissionNumber)) {
      return { error: 'Use a 2 to 40 character admission number containing only letters, numbers, slashes, underscores or hyphens.' };
    }
    const { error } = await supabase.rpc('update_student_admission_number', {
      target_student_id: studentId,
      target_admission_number: admissionNumber,
    });
    if (error) {
      console.error('[student-admission-number-update] Database operation failed', { code: error.code, message: error.message });
      return { error: `Could not update the admission number: ${error.message}` };
    }
    revalidatePath('/academics-admin/students');
    revalidatePath('/system-admin/students');
    revalidatePath('/student');
    revalidatePath('/student/results');
    revalidatePath('/academics-admin/marks');
    revalidatePath('/system-admin/marks');
    return { success: 'Admission number and student login username updated.' };
  } catch (error) {
    return { error: error instanceof Error ? error.message : 'Could not update the admission number.' };
  }
}

export async function updateStudentAssessmentNumber(
  _previousState: { error?: string; success?: string },
  formData: FormData,
): Promise<{ error?: string; success?: string }> {
  try {
    const { supabase } = await requireSchoolRole(['academics_admin', 'system_super_admin']);
    const studentId = requiredText(formData, 'student_id', 'Student');
    const rawAssessmentNumber = String(formData.get('assessment_number') ?? '').trim().toUpperCase();
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(studentId)
      || (rawAssessmentNumber && !/^[A-Z0-9][A-Z0-9/_-]{1,39}$/.test(rawAssessmentNumber))) {
      return { error: 'Leave the assessment number blank if it has not been issued, or enter 2 to 40 letters, numbers, slashes, underscores or hyphens.' };
    }
    const { error } = await supabase.rpc('update_student_assessment_number', {
      target_student_id: studentId,
      target_assessment_number: rawAssessmentNumber || null,
    });
    if (error) {
      console.error('[student-assessment-number-update] Database operation failed', { code: error.code, message: error.message });
      if (error.code === 'PGRST202' || error.code === '42883') {
        return { error: 'Assessment-number saving is awaiting the reviewed database update. No student information was changed.' };
      }
      if (error.code === '23505') return { error: 'That assessment number is already assigned to another learner.' };
      if (error.code === '22023') return { error: 'Use 2 to 40 letters, numbers, slashes, underscores or hyphens for the assessment number.' };
      return { error: 'Could not save the assessment number. Check it and try again, or contact support if it continues.' };
    }
    revalidatePath('/academics-admin/students');
    revalidatePath('/system-admin/students');
    revalidatePath('/student/results');
    revalidatePath('/parent/results');
    revalidatePath('/academics-admin/reports');
    revalidatePath('/system-admin/reports');
    return { success: 'Assessment number saved. Result slips and reports will display the updated value.' };
  } catch (error) {
    return { error: error instanceof Error ? error.message : 'Could not update the assessment number.' };
  }
}
