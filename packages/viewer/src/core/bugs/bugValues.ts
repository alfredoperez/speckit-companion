export const BUG_VERDICTS = ['valid', 'likely valid, needs reproduction', 'invalid'] as const;
export const BUG_SEVERITIES = ['critical', 'high', 'medium', 'low'] as const;
export const BUG_FIX_STATUSES = ['applied', 'partial', 'not-applied'] as const;
export const BUG_TEST_RESULTS = ['verified', 'partial', 'failed'] as const;
export const BUG_CHECK_RESULTS = ['pass', 'fail', 'not-run', 'skipped'] as const;

export type BugVerdict = typeof BUG_VERDICTS[number];
export type BugSeverity = typeof BUG_SEVERITIES[number];
export type BugFixStatus = typeof BUG_FIX_STATUSES[number];
export type BugTestResult = typeof BUG_TEST_RESULTS[number];
export type BugCheckResult = typeof BUG_CHECK_RESULTS[number];

/** Whether a fix or test report was written for the assessment as it stands. */
export type Freshness = 'current' | 'stale' | 'unknown';

export type BugStageId = 'assess' | 'fix' | 'test';

/** One stage of a bug as Companion's hooks recorded it. */
export interface RecordStage {
    id: BugStageId;
    state: 'done' | 'stopped' | 'running';
    seconds?: number;
    outcome?: string;
}
