import type { SchoolRole } from '@/lib/school-domain';

type Table<Row extends Record<string, unknown>> = {
  Row: Row;
  Insert: Partial<Row>;
  Update: Partial<Row>;
  Relationships: [];
};

type Timestamped = {
  id: string;
  created_at: string;
  updated_at: string;
};

export type Database = {
  public: {
    Tables: {
      profiles: Table<Timestamped & { full_name: string; phone: string | null; role: SchoolRole; username: string | null; is_active: boolean; account_status: 'active' | 'suspended' | 'disabled'; password_change_required: boolean; password_change_required_at: string | null; account_status_changed_at: string }>;
      profile_login_aliases: Table<{ id: string; profile_id: string; role: 'student' | 'parent'; username: string; created_at: string }>;
      academic_years: Table<Timestamped & { name: string; starts_on: string | null; ends_on: string | null; is_current: boolean }>;
      terms: Table<Timestamped & { academic_year_id: string; name: string; starts_on: string | null; ends_on: string | null }>;
      classes: Table<Timestamped & { name: string; stream: string | null; grade_level: string | null; academic_year_id: string; class_teacher_profile_id: string | null; is_active: boolean }>;
      students: Table<Timestamped & { profile_id: string | null; admission_number: string; knec_assessment_number: string | null; first_name: string; middle_name: string | null; last_name: string; class_id: string | null; status: string; admission_status: string; account_provisioning_status: string; date_of_birth: string | null; gender: string | null; nationality: string | null; birth_certificate_number: string | null; previous_school: string | null; boarding_status: string }>;
      guardians: Table<Timestamped & { profile_id: string; full_name: string | null; email: string | null; phone: string | null; alternate_phone: string | null; physical_address: string | null; national_id_number: string | null; account_provisioning_status: string }>;
      student_guardians: Table<Timestamped & { student_id: string; guardian_profile_id: string; relationship: string }>;
      staff: Table<Timestamped & {
        profile_id: string;
        staff_number: string;
        employment_type: string;
        department: string | null;
        job_title: string | null;
        employment_status: string;
        phone: string | null;
        email: string | null;
        qualifications: string | null;
        employment_history: string | null;
      }>;
      subjects: Table<Timestamped & { code: string; name: string; category: string | null; pathway_group: string | null; description: string | null; is_active: boolean }>;
      class_subjects: Table<Timestamped & { class_id: string; subject_id: string; teacher_profile_id: string | null }>;
      teaching_assignments: Table<Timestamped & { staff_profile_id: string; class_id: string; subject_id: string }>;
      grade_subject_offerings: Table<Timestamped & { academic_year_id: string; grade_level: string; subject_id: string; is_active: boolean; configured_by: string | null; approval_status: string; approved_by: string | null; approved_at: string | null; rejection_reason: string | null }>;
      grade_teacher_allocations: Table<Timestamped & { academic_year_id: string; grade_level: string; class_id: string | null; subject_id: string; teacher_profile_id: string; status: string; starts_on: string; ends_on: string | null; configured_by: string | null }>;
      academic_exams: Table<Timestamped & {
        name: string;
        academic_year_id: string;
        grade_level: string;
        class_id: string | null;
        term_id: string;
        assessment_type_id: string | null;
        examination_kind: string;
        grading_scale_id: string;
        max_score: number | null;
        workflow_status: string;
        created_by: string;
        published_at: string | null;
      }>;
      assessments: Table<Timestamped & {
        class_id: string;
        subject_id: string;
        term_id: string;
        exam_id: string | null;
        name: string;
        max_score: number;
        max_score_configured: boolean;
        assessed_on: string;
        assessment_type_id: string | null;
        deadline_at: string | null;
        instructions: string | null;
        assigned_teacher_profile_id: string | null;
        workflow_status: string;
        rubric_id: string | null;
        examination_kind: string;
        starts_on: string | null;
        ends_on: string | null;
        grading_scale_id: string | null;
      }>;
      examination_marks: Table<Timestamped & {
        assessment_id: string;
        student_id: string;
        score: number;
        recorded_by: string;
        workflow_status: string;
        teacher_remarks: string | null;
        competency_level: string | null;
        submitted_at: string | null;
        approved_by: string | null;
        approved_at: string | null;
        published_at: string | null;
        grade_label: string | null;
        grade_points: number | null;
        grade_remark: string | null;
      }>;
      assessment_student_roster: Table<{ id: string; assessment_id: string; student_id: string; created_at: string }>;
      attendance: Table<Timestamped & { student_id: string; attendance_date: string; status: string; recorded_by: string; note: string | null }>;
      timetable: Table<Timestamped & { class_id: string; subject_id: string; teacher_profile_id: string; weekday: number; starts_at: string; ends_at: string; room: string | null }>;
      fee_structures: Table<Timestamped & { academic_year_id: string; term_id: string; class_id: string; item: string; amount_kes: number }>;
      fee_accounts: Table<Timestamped & { student_id: string; fee_structure_id: string; amount_due_kes: number }>;
      fee_payments: Table<Timestamped & { fee_account_id: string; receipt_number: string; amount_kes: number; method: string; reference: string | null; received_at: string; recorded_by: string }>;
      admission_applications: Table<Timestamped & { application_number: string; applicant_name: string; guardian_name: string | null; guardian_relationship: string | null; requested_class: string; guardian_email: string | null; guardian_phone: string | null; current_school: string | null; status: string; review_note: string | null; applicant_profile_id: string | null; tracking_token_hash: string | null; consent_acknowledged_at: string | null; date_of_birth: string | null; gender: string | null; academic_year: string | null; admission_number: string | null; account_provisioning_status: string; application_details: Record<string, unknown>; student_id: string | null; assigned_class_id: string | null; reviewed_by: string | null; reviewed_at: string | null }>;
      admission_document_requirements: Table<Timestamped & { grade_level: string; document_type: string; label: string; is_required: boolean; is_active: boolean; created_by: string | null }>;
      admission_documents: Table<Timestamped & { application_id: string; document_type: string; storage_path: string; original_name: string; mime_type: string; size_bytes: number; status: string; review_note: string | null; reviewed_by: string | null; reviewed_at: string | null }>;
      admission_decisions: Table<{ id: string; application_id: string; decision: string; decision_note: string | null; decided_by: string | null; created_at: string }>;
      admission_status_history: Table<{ id: string; application_id: string; previous_status: string | null; new_status: string; actor_profile_id: string | null; note: string | null; created_at: string }>;
      student_enrollment_history: Table<Timestamped & { application_id: string; student_id: string; academic_year_id: string; class_id: string; pathway_id: string | null; track_id: string | null; enrolled_at: string | null; status: string; recorded_by: string | null; change_reason: string | null }>;
      student_subject_selections: Table<{ id: string; student_id: string; subject_id: string; academic_year_id: string; selected_by: string | null; created_at: string; pathway_id: string | null; status: string; effective_from: string; effective_to: string | null; change_reason: string | null }>;
      academic_configuration_requests: Table<Timestamped & { request_type: string; academic_year_id: string; grade_level: string; subject_id: string; pathway_id: string | null; requested_by: string; request_note: string; status: string; reviewed_by: string | null; reviewed_at: string | null; decision_note: string | null }>;
      admission_letter_records: Table<{ id: string; application_id: string; student_id: string; letter_reference: string; issued_by: string | null; issued_at: string; created_at: string }>;
      admission_settings: Table<{ id: number; admission_number_prefix: string; admission_number_padding: number; updated_by: string | null; created_at: string; updated_at: string }>;
      announcements: Table<Timestamped & { title: string; body: string; audience: string; published_at: string | null; created_by: string }>;
      events: Table<Timestamped & { title: string; body: string | null; location: string | null; starts_at: string; ends_at: string | null; published_at: string | null; created_by: string }>;
      website_content_entries: Table<Timestamped & {
        section: string;
        content_kind: string;
        title: string;
        slug: string;
        summary: string | null;
        body: string;
        category: string | null;
        media_path: string | null;
        media_alt: string | null;
        media_url: string | null;
        document_path: string | null;
        scheduled_at: string | null;
        published_at: string | null;
        sort_order: number;
        metadata: Record<string, unknown>;
        status: string;
        created_by: string;
        updated_by: string;
      }>;
      website_settings: Table<{
        id: number;
        school_name: string;
        website_title: string;
        website_description: string;
        physical_address: string;
        postal_address: string;
        telephone: string;
        alternate_telephone: string | null;
        email: string;
        alternate_email: string | null;
        office_hours: string;
        map_url: string | null;
        social_links: Record<string, string>;
        footer_text: string;
        logo_path: string | null;
        favicon_path: string | null;
        navigation_visibility: Record<string, boolean>;
        updated_by: string | null;
        updated_at: string;
      }>;
      public_learning_resources: Table<Timestamped & {
        title: string;
        description: string;
        resource_type: string;
        grade_level: string;
        class_id: string;
        subject_id: string;
        subject_name: string;
        academic_year_id: string | null;
        topic: string | null;
        keywords: string[];
        storage_path: string;
        file_name: string;
        mime_type: string;
        file_size_bytes: number;
        status: string;
        rejection_reason: string | null;
        submitted_by: string;
        submitted_at: string | null;
        reviewed_by: string | null;
        reviewed_at: string | null;
        published_by: string | null;
        published_at: string | null;
      }>;
      learning_materials: Table<Timestamped & {
        class_id: string | null;
        subject_id: string;
        title: string;
        storage_path: string;
        mime_type: string;
        created_by: string;
        published_at: string | null;
        description: string | null;
        topic: string | null;
        resource_type: string;
        visibility_scope: string;
        selected_student_ids: string[];
        target_grade_level: string | null;
        target_stream: string | null;
        available_at: string | null;
        expires_at: string | null;
        learning_area_id: string | null;
        academic_year_id: string | null;
        grade_level: string | null;
        file_size_bytes: number | null;
      }>;
      notifications: Table<Timestamped & { profile_id: string; title: string; body: string; read_at: string | null }>;
      audit_logs: Table<Timestamped & { actor_profile_id: string | null; action: string; entity: string; entity_id: string | null; details: Record<string, unknown> }>;
      public_enquiries: Table<Timestamped & { name: string; email: string; topic: string; message: string; status: string }>;
      departments: Table<Timestamped & { name: string; code: string; hod_profile_id: string | null }>;
      academic_pathways: Table<Timestamped & { code: string; name: string; is_active: boolean; created_by: string | null }>;
      academic_tracks: Table<Timestamped & { pathway_id: string; code: string; name: string; grade_level: string; is_active: boolean; created_by: string | null }>;
      curriculum_subject_assignments: Table<Timestamped & { grade_level: string; subject_id: string; pathway_id: string | null; track_id: string | null; learning_area_id: string | null; created_by: string }>;
      academic_assessment_types: Table<Timestamped & { code: string; name: string; is_active: boolean; created_by: string | null }>;
      assessment_mark_amendments: Table<Timestamped & { examination_mark_id: string; original_score: number; proposed_score: number; proposed_action: string; reason: string; status: string; requested_by: string; reviewed_by: string | null; reviewed_at: string | null }>;
      assessment_result_publication_history: Table<{ id: string; assessment_id: string; action: 'published' | 'unpublished'; actor_profile_id: string; reason: string | null; total_students: number; published_marks: number; incomplete_students: number; created_at: string }>;
      assessment_grading_scales: Table<{ id: string; academic_year_id: string; grade_level: string; name: string; version: number; status: string; created_by: string | null; created_at: string; updated_at: string }>;
      assessment_grading_scale_levels: Table<{ id: string; grading_scale_id: string; label: string; description: string | null; min_percent: number; max_percent: number; points: number | null; remark: string | null; sort_order: number; created_at: string; updated_at: string }>;
      national_assessment_frameworks: Table<Timestamped & { name: string; version: string; contributions: Record<string, unknown>; effective_from: string | null; effective_to: string | null; status: string; source_note: string | null; created_by: string | null }>;
      staff_employment_records: Table<Timestamped & { staff_profile_id: string; department_id: string | null; position_title: string; employment_type: string; contract_status: string; start_date: string | null; end_date: string | null }>;
      staff_leave_requests: Table<Timestamped & { staff_profile_id: string; leave_type: string; starts_on: string; ends_on: string; reason: string | null; status: string; reviewed_by: string | null; reviewed_at: string | null }>;
      staff_attendance: Table<Timestamped & { staff_profile_id: string; attendance_date: string; status: string; recorded_by: string; note: string | null }>;
      staff_appraisals: Table<Timestamped & { staff_profile_id: string; appraisal_period: string; appraiser_profile_id: string; overall_rating: string | null; summary: string | null; goals: string | null; status: string }>;
      curriculum_learning_areas: Table<Timestamped & { code: string; name: string; grade_level: string; department_id: string | null }>;
      curriculum_strands: Table<Timestamped & { learning_area_id: string; name: string; description: string | null; sort_order: number }>;
      curriculum_sub_strands: Table<Timestamped & { strand_id: string; name: string; description: string | null; sort_order: number }>;
      curriculum_learning_outcomes: Table<Timestamped & { sub_strand_id: string; code: string | null; description: string }>;
      assessment_evidence: Table<Timestamped & { assessment_id: string; student_id: string; evidence_type: string; title: string; description: string | null; storage_path: string | null; recorded_by: string; recorded_at: string }>;
      assessment_rubrics: Table<Timestamped & { name: string; description: string | null; subject_id: string | null; created_by: string; is_active: boolean }>;
      rubric_criteria: Table<Timestamped & { rubric_id: string; name: string; description: string | null; sort_order: number }>;
      learner_progress: Table<Timestamped & { student_id: string; learning_area_id: string | null; subject_id: string | null; competency_descriptor: string | null; progress_text: string | null; support_needed: string | null; recommendations: string | null; term_id: string | null; recorded_by: string }>;
      lesson_plans: Table<Timestamped & { teacher_profile_id: string; class_id: string; subject_id: string; term_id: string | null; title: string; objectives: string | null; activities: string | null; resources: string | null; status: string; reviewed_by: string | null; reviewed_at: string | null; lesson_date: string | null }>;
      curriculum_coverage: Table<Timestamped & { lesson_plan_id: string | null; teacher_profile_id: string; class_id: string; subject_id: string; sub_strand_id: string | null; learning_outcome_id: string | null; coverage_date: string; coverage_notes: string | null }>;
      assignment_records: Table<Timestamped & { class_id: string | null; subject_id: string; created_by: string; title: string; instructions: string | null; due_at: string | null; published_at: string | null; issued_at: string | null; max_score: number | null; attachment_path: string | null; academic_year_id: string | null; grade_level: string | null; term_id: string | null; topic: string | null; assignment_type: string; submission_type: string }>;
      assignment_submissions: Table<Timestamped & { assignment_id: string; student_id: string | null; student_profile_id: string; submission_text: string | null; storage_path: string | null; submitted_at: string | null; status: string; feedback: string | null; graded_by: string | null; score: number | null; teacher_remarks: string | null; returned_at: string | null; is_late: boolean }>;
      approval_requests: Table<Timestamped & { requested_by: string; assigned_role: string | null; entity: string; entity_id: string | null; status: string; request_note: string | null; decision_note: string | null; decided_by: string | null; decided_at: string | null }>;
      school_documents: Table<Timestamped & { title: string; category: string; storage_path: string; mime_type: string; published_at: string | null; uploaded_by: string }>;
      incident_reports: Table<Timestamped & { student_id: string | null; category: string; title: string; description: string; occurred_at: string | null; status: string; recorded_by: string; resolved_by: string | null; resolved_at: string | null }>;
      ict_assets: Table<Timestamped & { asset_tag: string; category: string; name: string; serial_number: string | null; location: string | null; assigned_to: string | null; status: string; purchase_date: string | null; warranty_end: string | null }>;
      ict_support_tickets: Table<Timestamped & { requested_by: string; asset_id: string | null; title: string; description: string; priority: string; status: string; assigned_to: string | null; resolved_at: string | null }>;
      ict_maintenance_records: Table<Timestamped & { asset_id: string; maintenance_type: string; description: string | null; performed_by: string | null; performed_at: string | null; next_due_at: string | null; cost_kes: number | null }>;
    };
    Views: { [_ in never]: never };
    Functions: {
      current_app_role: { Args: Record<string, never>; Returns: SchoolRole | null };
      set_principal_super_admin_role: { Args: { target_profile_id: string; make_super_admin: boolean }; Returns: undefined };
      consume_school_login_attempt: { Args: { attempt_bucket_key: string; attempt_limit?: number; window_seconds?: number }; Returns: boolean };
      set_admission_provisioning_status: { Args: { target_application_id: string; target_status: string }; Returns: undefined };
      reject_admission_application: { Args: { target_application_id: string; decision_note: string }; Returns: undefined };
      get_public_admission_options: { Args: Record<string, never>; Returns: Record<string, unknown> };
      submit_full_admission_application: { Args: { application_data: Record<string, unknown>; document_data: Array<Record<string, unknown>> }; Returns: { id: string; application_number: string; tracking_token: string } };
      transition_admission_application: { Args: { target_application_id: string; target_status: string; decision_note?: string | null }; Returns: undefined };
      review_admission_document: { Args: { target_document_id: string; review_status: string; review_note?: string | null }; Returns: undefined };
      prepare_admission_enrollment: { Args: { target_application_id: string; target_class_id: string }; Returns: Array<{ student_id: string; admission_number: string }> };
      prepare_manual_student_registration: { Args: { target_registration_id: string; target_class_id: string | null; target_first_name: string; target_middle_name: string | null; target_last_name: string; target_gender: string; target_date_of_birth: string; target_nationality: string | null; target_birth_certificate_number: string | null; target_previous_school: string | null; target_boarding_status: string; target_guardian_name: string; target_guardian_relationship: string; target_guardian_phone: string; target_guardian_email: string | null; target_guardian_alternate_phone: string | null; target_guardian_address: string | null; target_guardian_national_id: string | null }; Returns: Array<{ application_id: string; student_id: string; admission_number: string }> };
      prepare_manual_student_registration_without_guardian: {
        Args: {
          target_registration_id: string;
          target_class_id: string | null;
          target_academic_year_id: string | null;
          target_grade_level: string | null;
          target_first_name: string;
          target_middle_name: string | null;
          target_last_name: string;
          target_gender: string;
          target_date_of_birth: string;
          target_nationality: string | null;
          target_birth_certificate_number: string | null;
          target_previous_school: string | null;
          target_boarding_status: string;
          target_admission_number: string | null;
        };
        Returns: Array<{ application_id: string; student_id: string; admission_number: string }>;
      };
      complete_manual_student_registration_without_guardian: {
        Args: { target_application_id: string; target_student_profile_id: string; target_subject_ids: string[] };
        Returns: string;
      };
      prepare_manual_student_registration_with_number: { Args: { target_registration_id: string; target_class_id: string | null; target_first_name: string; target_middle_name: string | null; target_last_name: string; target_gender: string; target_date_of_birth: string; target_nationality: string | null; target_birth_certificate_number: string | null; target_previous_school: string | null; target_boarding_status: string; target_guardian_name: string; target_guardian_relationship: string; target_guardian_phone: string; target_guardian_email: string | null; target_guardian_alternate_phone: string | null; target_guardian_address: string | null; target_guardian_national_id: string | null; target_admission_number: string }; Returns: Array<{ application_id: string; student_id: string; admission_number: string }> };
      prepare_manual_student_registration_with_placement: { Args: { target_registration_id: string; target_class_id: string | null; target_academic_year_id: string | null; target_grade_level: string | null; target_first_name: string; target_middle_name: string | null; target_last_name: string; target_gender: string; target_date_of_birth: string; target_nationality: string | null; target_birth_certificate_number: string | null; target_previous_school: string | null; target_boarding_status: string; target_guardian_name: string; target_guardian_relationship: string; target_guardian_phone: string; target_guardian_email: string | null; target_guardian_alternate_phone: string | null; target_guardian_address: string | null; target_guardian_national_id: string | null; target_admission_number: string | null }; Returns: Array<{ application_id: string; student_id: string; admission_number: string }> };
      complete_manual_student_registration: { Args: { target_application_id: string; target_student_profile_id: string; target_guardian_profile_id: string }; Returns: string };
      update_manual_student_placement: { Args: { target_student_id: string; target_class_id: string; target_boarding_status: string }; Returns: undefined };
      set_student_academic_pathway: { Args: { target_student_id: string; target_pathway_id: string; target_track_id: string | null; target_subject_ids: string[]; target_reason: string }; Returns: undefined };
      change_student_subject_selection: { Args: { target_student_id: string; target_subject_id: string; selection_action: string; target_reason: string }; Returns: undefined };
      review_academic_configuration_request: { Args: { target_request_id: string; decision: string; decision_note: string }; Returns: undefined };
      remove_unpublished_academic_mark: { Args: { target_mark_id: string; removal_reason: string }; Returns: undefined };
      void_published_academic_mark: { Args: { target_amendment_id: string }; Returns: undefined };
      set_student_academic_status: { Args: { target_student_id: string; target_status: string; status_reason: string }; Returns: undefined };
      update_student_admission_number: { Args: { target_student_id: string; target_admission_number: string }; Returns: undefined };
      update_student_assessment_number: { Args: { target_student_id: string; target_assessment_number: string | null }; Returns: undefined };
      delete_unused_academic_exam: { Args: { target_exam_id: string }; Returns: undefined };
      complete_admission_enrollment: { Args: { target_application_id: string; target_student_profile_id: string; target_guardian_profile_id: string }; Returns: string };
      update_admission_settings: { Args: { target_prefix: string; target_padding: number }; Returns: undefined };
      configure_admission_document_requirement: { Args: { target_grade_level: string; target_document_type: string; target_label: string; target_is_required: boolean; target_is_active: boolean }; Returns: undefined };
      claim_first_system_super_admin: { Args: { target_profile_id: string; target_username: string }; Returns: undefined };
      generate_school_role_number: { Args: { target_role: string }; Returns: string };
      is_school_admin: { Args: Record<string, never>; Returns: boolean };
      can_teach_class: { Args: { target_class_id: string }; Returns: boolean };
      can_teach_subject: { Args: { target_class_id: string; target_subject_id: string }; Returns: boolean };
      can_teach_grade_subject: { Args: { target_academic_year_id: string; target_grade_level: string; target_subject_id: string }; Returns: boolean };
      can_access_student: { Args: { target_student_id: string }; Returns: boolean };
      student_has_grade_subject: { Args: { target_student_id: string; target_academic_year_id: string; target_grade_level: string; target_subject_id: string }; Returns: boolean };
      list_student_grade_teacher_allocations: { Args: { target_student_id: string; target_academic_year_id: string; target_grade_level: string }; Returns: Array<{ subject_id: string; teacher_name: string }> };
      list_assignment_submission_learners: { Args: { target_assignment_ids: string[] }; Returns: Array<{ assignment_id: string; student_profile_id: string; first_name: string; last_name: string; admission_number: string }> };
      can_view_student_finances: { Args: { target_student_id: string }; Returns: boolean };
      can_access_class: { Args: { target_class_id: string }; Returns: boolean };
      set_school_profile_active: {
        Args: { target_profile_id: string; target_is_active: boolean };
        Returns: undefined;
      };
      set_school_profile_status: {
        Args: { target_profile_id: string; target_status: string };
        Returns: undefined;
      };
      list_school_account_access: {
        Args: Record<string, never>;
        Returns: Array<{ id: string; full_name: string; role: string; username: string | null; is_active: boolean; account_status: string; password_change_required: boolean }>;
      };
      list_teacher_allocation_staff: {
        Args: Record<string, never>;
        Returns: Array<{ id: string; full_name: string; role: string; is_active: boolean; account_status: string; employment_status: string }>;
      };
      record_fee_payment: {
        Args: { target_fee_account_id: string; payment_amount: number; payment_method: string; payment_reference?: string | null };
        Returns: string;
      };
      submit_admission_application: {
        Args: { applicant_name: string; guardian_name: string; guardian_relationship: string; requested_class: string; guardian_email: string; guardian_phone: string; current_school: string | null; applicant_date_of_birth: string; applicant_gender: string; intended_academic_year: string; acknowledge_storage: boolean };
        Returns: { application_number: string; tracking_token: string };
      };
      lookup_admission_application: {
        Args: { tracking_token: string };
        Returns: Array<{ application_number: string; status: string; submitted_at: string }>;
      };
      submit_lesson_plan: {
        Args: { target_lesson_plan_id: string };
        Returns: undefined;
      };
      review_lesson_plan: {
        Args: { target_lesson_plan_id: string; review_status: string };
        Returns: undefined;
      };
      apply_academic_mark_amendment: {
        Args: { target_amendment_id: string };
        Returns: undefined;
      };
      reject_academic_mark_amendment: {
        Args: { target_amendment_id: string };
        Returns: undefined;
      };
      transition_academic_assessment_marks: {
        Args: { target_assessment_id: string; target_status: string; allow_incomplete?: boolean; transition_reason?: string | null };
        Returns: undefined;
      };
      create_academic_exam: {
        Args: {
          target_name: string;
          target_class_id: string;
          target_subject_ids: string[];
          target_term_id: string;
          target_assessment_type_id: string;
          target_examination_kind: string;
          target_grading_scale_id: string;
          target_max_score: number;
        };
        Returns: string;
      };
      create_class_academic_exam: {
        Args: { target_name: string; target_academic_year_id: string; target_grade_level: string; target_class_id: string; target_term_id: string; target_examination_kind: string };
        Returns: string;
      };
      set_academic_assessment_maximum: { Args: { target_assessment_id: string; target_max_score: number }; Returns: undefined };
      transition_academic_exam: {
        Args: { target_exam_id: string; target_status: string; allow_incomplete?: boolean; transition_reason?: string | null };
        Returns: undefined;
      };
      activate_assessment_grading_scale: { Args: { target_scale_id: string }; Returns: undefined };
      delete_draft_assessment_grading_scale: { Args: { target_scale_id: string }; Returns: undefined };
      grade_assignment_submission: {
        Args: { target_submission_id: string; review_status: string; teacher_feedback?: string | null; awarded_score?: number | null };
        Returns: undefined;
      };
      create_academic_year: { Args: { target_name: string; target_starts_on: string | null; target_ends_on: string | null }; Returns: string };
      create_academic_class: { Args: { target_name: string; target_stream: string | null; target_academic_year_id: string; target_grade_level: string }; Returns: string };
      update_academic_class: { Args: { target_class_id: string; target_name: string; target_stream: string | null; target_academic_year_id: string; target_grade_level: string; target_is_active: boolean }; Returns: undefined };
      set_active_academic_year: { Args: { target_academic_year_id: string }; Returns: undefined };
      replace_grade_teacher_allocation: { Args: { target_academic_year_id: string; target_grade_level: string; target_subject_id: string; target_teacher_profile_id: string }; Returns: string };
      replace_class_teacher_allocation: { Args: { target_academic_year_id: string; target_grade_level: string; target_class_id: string; target_subject_id: string; target_teacher_profile_id: string }; Returns: string };
      create_grade_academic_exam: { Args: { target_academic_year_id: string; target_grade_level: string; target_term_id: string; target_examination_kind: string }; Returns: string };
      submit_assigned_assessment_marks: { Args: { target_assessment_id: string }; Returns: undefined };
      end_grade_teacher_allocation: { Args: { target_allocation_id: string }; Returns: undefined };
      resubmit_assignment_submission: {
        Args: { target_submission_id: string; new_submission_text: string; new_submission_storage_path?: string | null };
        Returns: undefined;
      };
      submit_public_enquiry: {
        Args: { enquiry_name: string; enquiry_email: string; enquiry_topic: string; enquiry_message: string };
        Returns: string;
      };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};
