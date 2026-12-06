-- Widen submissions.error_code for longer judge codes (e.g. GROUP_BY_VIOLATION, TOO_MANY_STATEMENTS)
-- and add indexes for dashboard, admin lookup, OTP verification, and cron cleanup queries.

ALTER TABLE submissions
  MODIFY COLUMN error_code VARCHAR(32) NULL;

CREATE INDEX idx_users_created_at ON users (created_at);
CREATE INDEX idx_sessions_expires_at ON sessions (expires_at);
CREATE INDEX idx_sessions_revoked_expires ON sessions (revoked_at, expires_at);
CREATE INDEX idx_email_otps_lookup ON email_otps (user_id, purpose, consumed_at, expires_at, created_at);
CREATE INDEX idx_email_otps_expires_at ON email_otps (expires_at);
CREATE INDEX idx_rate_limits_window_start ON rate_limits (window_start);
CREATE INDEX idx_qp_user_status_solved ON question_progress (user_id, status, last_solved_at);
CREATE INDEX idx_submissions_created_at ON submissions (created_at);
CREATE INDEX idx_submissions_verdict_created ON submissions (verdict, created_at);
CREATE INDEX idx_playgrounds_owner_status ON playgrounds (owner_type, owner_id, status);
CREATE INDEX idx_playgrounds_status_last_used ON playgrounds (status, last_used_at);
