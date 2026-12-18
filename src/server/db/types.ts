export interface UserRow {
  id: string;
  email: string;
  email_normalized: string;
  username: string | null;
  username_normalized: string | null;
  password_hash: string | null;
  google_subject: string | null;
  display_name: string;
  role: "user" | "admin";
  timezone: string;
  created_at: Date | string;
  updated_at: Date | string;
  last_login_at: Date | string | null;
}

export interface SessionRow {
  id: string;
  user_id: string;
  token_hash: string;
  created_at: Date | string;
  expires_at: Date | string;
  last_seen_at: Date | string;
  user_agent: string;
  revoked_at: Date | string | null;
}

export interface EmailOtpRow {
  id: string;
  user_id: string;
  purpose: "password_reset";
  code_hash: string;
  expires_at: Date | string;
  attempts: number;
  consumed_at: Date | string | null;
  created_at: Date | string;
}

export interface RateLimitRow {
  key: string;
  window_start: Date | string;
  count: number;
}

export interface RawUserSettingsRow {
  user_id: string;
  practice_mode: number;
  theme: "dark" | "light" | "system";
  updated_at: Date | string;
}

export interface UserSettings {
  userId: string;
  practiceMode: boolean;
  theme: "dark" | "light" | "system";
  updatedAt: Date;
}

export interface RawQuestionProgressRow {
  user_id: string;
  question_id: string;
  status: "attempted" | "solved";
  attempts: number;
  hints_used: number;
  solution_viewed: number;
  first_solved_at: Date | string | null;
  best_runtime_ms: number | null;
  last_solved_query: string | null;
  last_solved_at: Date | string | null;
  last_solved_submission_id: string | null;
}

export interface QuestionProgress {
  userId: string;
  questionId: string;
  status: "attempted" | "solved";
  attempts: number;
  hintsUsed: number;
  solutionViewed: boolean;
  firstSolvedAt: Date | null;
  bestRuntimeMs: number | null;
  lastSolvedQuery: string | null;
  lastSolvedAt: Date | null;
  lastSolvedSubmissionId: string | null;
}

export interface SubmissionRow {
  id: string;
  user_id: string;
  question_id: string;
  query_text: string;
  verdict: "correct" | "incorrect" | "error" | "timeout";
  passed: number;
  total: number;
  runtime_ms: number;
  error_code: string | null;
  created_at: Date | string;
}

export interface XpEventRow {
  id: string;
  user_id: string;
  question_id: string;
  amount: number;
  created_at: Date | string;
}

export interface UserDraftRow {
  user_id: string;
  question_id: string;
  draft_text: string;
  updated_at: Date | string;
}

export interface PlaygroundRow {
  id: string;
  owner_type: "user" | "guest";
  owner_id: string;
  schema_name: string;
  db_user: string | null;
  db_password_enc: string | null;
  status: "active" | "provisioning" | "deleting";
  storage_bytes_used: number;
  table_count: number;
  created_at: Date | string;
  last_used_at: Date | string;
}

export interface AdminAuditLogRow {
  id: string;
  admin_user_id: string;
  action: string;
  target_type: string;
  target_id: string;
  details_json: string | Record<string, unknown>;
  created_at: Date | string;
}
