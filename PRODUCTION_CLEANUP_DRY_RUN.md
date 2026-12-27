# LETTEA Senior School - Production Cleanup Dry Run

Status: **EXECUTED AND VERIFIED ON 2026-12-27**

## 0. Post-cleanup verification

- Students remaining: 0
- Student profile accounts remaining: 0
- Student authentication accounts remaining: 0
- Test teachers remaining: 0 (`Dolphine achieng`, `Doubting Thomas`, `Godfrey Agwagi`)
- Protected administrator profiles remaining: 2
- Exam marks remaining: 0
- Student rosters remaining: 0
- Subject count preserved: 15
- Class count preserved: 3
- Examination count preserved: 4
- Grading scale count preserved: 4
- Academic assessment type count preserved: 11
- Term count preserved: 3
- Academic year count preserved: 1
- Pathway count preserved: 3
- Track count preserved: 24

The cleanup removed the approved test registrations and their direct personal records. No migrations, RLS policies, application code, website pages, SEO, subjects, classes, exams, grading scales, pathways, tracks, fee structures, or timetable configurations were changed.


## 1. Production database inventory

- Linked project: `specgzzpnaruorxlatoq`
- Environment: production
- Public tables inspected: 80+
- Student records: 17
- Student profiles with auth accounts: 11
- Student records without profiles/auth: 6
- Teacher profiles: 5
- Protected principal/deputy/DOS/super-admin profiles: 2 in the explicitly protected roles queried

## 2. Protected accounts identified

- Principal: OKOBA RICHARD
- Super Admin: victor
- These accounts must not be deleted or modified.
- The following teacher-linked accounts must also remain protected because their ownership/role is ambiguous or they may be real staff: Mr Richard Okoba, Mr Victor Otieno.
- Administrative accounts in academics, admissions, finance, ICT and HOD roles must remain protected.

## 3. Candidate test records requiring explicit approval

No deletion is proposed because the live data contains test-like and plausible real registrations together. The following groups are ambiguous and must be selected by name or UUID in Stage 6 approval.

### Student records

- 11 student profiles with `@accounts.invalid` auth emails, including ATOMIC BOND, YEMEN OTIENO, NITROGEN FOUR OXIDE, HRYDROGEN BOND, HYDROCHLORIC ACID, HYDROGEN CHLORIDE, Calcium carbonate, POTASIUM OXIDE, sodium oxide, SAMSON MAYIENGA, and chlorine water.
- 6 student records have no profile and no auth account: LYN PENDO, SAMUEL MWANGU OTIENO, LOUREEN ATIENO, vincent omondi, victk thomas dan, and victor Dan victor.

### Student associations observed

- No candidate student has guardian records.
- No candidate student has a fee account or fee payment.
- No candidate student has attendance or assignment submissions.
- Mark and roster counts vary, including 0-14 marks and 0-15 rosters.
- Therefore marks and rosters for approved candidates would require targeted explicit deletion and must not use broad table deletion or exam/grade deletion.

### Teacher records

- Three records appear test-like: Dolphine achieng, Doubting Thomas, Godfrey Agwagi.
- They have teaching assignments and grade allocations, so deleting them is not safe until dependencies are explicitly reviewed and approved.
- Two teacher records are protected by administrative ownership: Mr Richard Okoba and Mr Victor Otieno.

## 4. Protected configurations identified and preserved

The following live counts were observed and remain untouched:

- Academic years: 1
- Terms: 3
- Subjects: 15
- Classes: 3
- Academic assessment types/examination types: 11
- Academic exams/examination structures: 4
- Grading scales: 4
- Grading scale levels: 24
- Academic pathways: 3
- Academic tracks: 24
- Fee structures: 0
- Timetable rows: 0

No rows in these categories were deleted or modified.

All assessment reports, merit lists, grades, streams, classes, subjects, examinations, grading scales, pathways, tracks, fee structures, timetables, website content, migrations, RLS policies and application code remain untouched.

## 5. Prohibited or unsafe operations

- No TRUNCATE.
- No broad deletion of `students`, `profiles`, `staff`, `assessments`, `examination_marks`, or auth tables.
- No cascade deletion relied upon.
- No deletion of financial records until specific ownership is established.
- No deletion of Principal, Deputy Principal, DOS or Super Admin accounts.
- No deletion of shared teacher allocations or shared assessment structures.

## 6. Approval required

The cleanup must not proceed until the exact approved student and teacher UUIDs are supplied and reviewed. Use the dry-run SQL template only after that approval.
