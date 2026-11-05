import type {
  RawUserSettingsRow,
  UserSettings,
  RawQuestionProgressRow,
  QuestionProgress,
} from "./types";

export * from "./pools";
export * from "./types";

/**
 * Format a JavaScript Date into a UTC MySQL DATETIME(3) string.
 * Store every time as DATETIME(3) in UTC. Single helper rule (Section 5).
 */
export function formatUtcDateTime(date: Date = new Date()): string {
  const pad = (n: number, z = 2) => String(n).padStart(z, "0");
  const year = date.getUTCFullYear();
  const month = pad(date.getUTCMonth() + 1);
  const day = pad(date.getUTCDate());
  const hours = pad(date.getUTCHours());
  const minutes = pad(date.getUTCMinutes());
  const seconds = pad(date.getUTCSeconds());
  const millis = pad(date.getUTCMilliseconds(), 3);
  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}.${millis}`;
}

/**
 * Safely parse a MySQL Date or string back to a JavaScript Date.
 */
export function toDate(val: Date | string | null | undefined): Date | null {
  if (!val) return null;
  if (val instanceof Date) return val;
  return new Date(val);
}

/**
 * Maps database UserSettings row, converting TINYINT(1) boolean to JavaScript boolean.
 */
export function mapUserSettings(row: RawUserSettingsRow): UserSettings {
  return {
    userId: row.user_id,
    practiceMode: Boolean(row.practice_mode),
    theme: row.theme,
    updatedAt: toDate(row.updated_at) || new Date(),
  };
}

/**
 * Maps database QuestionProgress row, converting TINYINT(1) boolean to JavaScript boolean.
 */
export function mapQuestionProgress(row: RawQuestionProgressRow): QuestionProgress {
  return {
    userId: row.user_id,
    questionId: row.question_id,
    status: row.status,
    attempts: Number(row.attempts),
    hintsUsed: Number(row.hints_used),
    solutionViewed: Boolean(row.solution_viewed),
    firstSolvedAt: toDate(row.first_solved_at),
    bestRuntimeMs: row.best_runtime_ms !== null ? Number(row.best_runtime_ms) : null,
    lastSolvedQuery: row.last_solved_query,
    lastSolvedAt: toDate(row.last_solved_at),
    lastSolvedSubmissionId: row.last_solved_submission_id,
  };
}

/**
 * Escapes characters with special meaning in MySQL LIKE patterns (%, _, \).
 * Required by Section 6A for safe LIKE searches with ESCAPE '\\'.
 */
export function escapeLikePattern(input: string): string {
  return input
    .replace(/\\/g, "\\\\")
    .replace(/%/g, "\\%")
    .replace(/_/g, "\\_");
}
