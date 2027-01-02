type AssessmentDateSource = {
  exam_id: string | null;
  assessed_on: string;
};

type AssessmentGroup = {
  subjectAssessments: readonly AssessmentDateSource[];
};

type AssessmentTermGroup<TGroup extends AssessmentGroup> = readonly [
  termId: string,
  groups: readonly TGroup[],
];

export function sortAssessmentTermGroups<TGroup extends AssessmentGroup>(
  termGroups: readonly AssessmentTermGroup<TGroup>[],
  examCreatedAtById: ReadonlyMap<string, string>,
  termStartsOnById: ReadonlyMap<string, string>,
): AssessmentTermGroup<TGroup>[] {
  const newestExamDate = (groups: readonly TGroup[]) =>
    groups.reduce((latestDate, group) => {
      const assessment = group.subjectAssessments[0];
      if (!assessment) return latestDate;
      const examCreatedAt = assessment.exam_id
        ? examCreatedAtById.get(assessment.exam_id)
        : undefined;
      const date = examCreatedAt ?? assessment.assessed_on;
      return date.localeCompare(latestDate) > 0 ? date : latestDate;
    }, '');

  return [...termGroups].sort(([firstTermId, firstGroups], [secondTermId, secondGroups]) =>
    newestExamDate(secondGroups).localeCompare(newestExamDate(firstGroups))
      || (termStartsOnById.get(secondTermId) ?? '').localeCompare(termStartsOnById.get(firstTermId) ?? ''));
}
