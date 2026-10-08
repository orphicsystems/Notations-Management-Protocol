import type { QualityStatus } from '../../schema/src/index';
export interface GradeInputs {
  metricId: string;
  metricVersion: number;
  statuses: QualityStatus[];
  n: number;
  minN: number;
  minCountFloor: number;
  value: number | null;
  valueMin: number;
  changeVsBaseline: number | null;
  changeThreshold: number;
  deadlineBusinessDays: number | null;
  sourceOfRecord: boolean;
  independentOrigins: number;
  personLevelContent: boolean;
  isBriefItem: boolean;
  onDashboard: boolean;
  hasOpenItem: boolean;
}
export function grade(i: GradeInputs) {
  const result = (
    admit: boolean,
    level: 1 | 2 | 3 | 4 | 5 | null,
    reason: string,
    needsSourceConfirmation = false,
  ) => ({
    admit,
    grade: level,
    needsSourceConfirmation,
    ruleVersion: 'grades@1' as const,
    reasons: [reason],
  });
  if (
    i.statuses.some((s) => s === 'SCHEMA_FAIL' || s === 'NO_DATA') ||
    i.personLevelContent ||
    i.n < i.minCountFloor
  )
    return result(i.onDashboard || i.hasOpenItem, 1, 'INSUFFICIENT_INPUT');
  if (i.statuses.some((s) => s !== 'OK'))
    return result(i.onDashboard || i.hasOpenItem, 2, 'FIX_DATA_FIRST');
  if (
    !i.statuses.length ||
    i.value === null ||
    i.changeVsBaseline === null ||
    Math.abs(i.value) < i.valueMin ||
    Math.abs(i.changeVsBaseline) < i.changeThreshold
  )
    return result(false, null, 'THRESHOLD_NOT_MET');
  if (i.n < i.minN || i.isBriefItem) return result(true, 3, 'WATCH');
  if (
    (i.sourceOfRecord || i.independentOrigins >= 2) &&
    ((i.deadlineBusinessDays !== null && i.deadlineBusinessDays <= 2) ||
      Math.abs(i.changeVsBaseline) >= 2 * i.changeThreshold)
  )
    return result(true, 5, 'ACT_NOW');
  return result(true, 4, 'ACT_THIS_WEEK', !i.sourceOfRecord && i.independentOrigins < 2);
}
export function visible<T extends { grade: number }>(items: T[], staff = false, cap = 5) {
  let high = 0;
  return [...items]
    .sort((a, b) => b.grade - a.grade)
    .filter((i) => (i.grade === 1 ? staff : i.grade >= 4 ? ++high <= cap : true));
}
