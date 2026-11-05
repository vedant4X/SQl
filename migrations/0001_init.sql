-- Initial migration for Quro application database (quro_app)
-- Charset: utf8mb4, Collation: utf8mb4_0900_ai_ci, Engine: InnoDB

CREATE TABLE IF NOT EXISTS users (
  id CHAR(36) PRIMARY KEY,
  email VARCHAR(255) NOT NULL,
  email_normalized VARCHAR(255) NOT NULL UNIQUE,
  username VARCHAR(24) NULL,
  username_normalized VARCHAR(24) NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  display_name VARCHAR(64) NOT NULL,
  role VARCHAR(16) NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  timezone VARCHAR(64) NOT NULL DEFAULT 'UTC',
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  last_login_at DATETIME(3) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS sessions (
  id CHAR(36) PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  token_hash CHAR(64) NOT NULL UNIQUE,
  created_at DATETIME(3) NOT NULL,
  expires_at DATETIME(3) NOT NULL,
  last_seen_at DATETIME(3) NOT NULL,
  user_agent VARCHAR(255) NOT NULL,
  revoked_at DATETIME(3) NULL,
  CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS email_otps (
  id CHAR(36) PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  purpose VARCHAR(32) NOT NULL CHECK (purpose = 'password_reset'),
  code_hash CHAR(64) NOT NULL,
  expires_at DATETIME(3) NOT NULL,
  attempts INT NOT NULL DEFAULT 0,
  consumed_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL,
  CONSTRAINT fk_email_otps_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS rate_limits (
  `key` VARCHAR(191) PRIMARY KEY,
  window_start DATETIME(3) NOT NULL,
  count INT NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS user_settings (
  user_id CHAR(36) PRIMARY KEY,
  practice_mode TINYINT(1) NOT NULL DEFAULT 0,
  theme VARCHAR(16) NOT NULL DEFAULT 'dark' CHECK (theme IN ('dark', 'light', 'system')),
  updated_at DATETIME(3) NOT NULL,
  CONSTRAINT fk_user_settings_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS question_progress (
  user_id CHAR(36) NOT NULL,
  question_id VARCHAR(191) NOT NULL,
  status VARCHAR(16) NOT NULL CHECK (status IN ('attempted', 'solved')),
  attempts INT NOT NULL DEFAULT 0,
  hints_used TINYINT NOT NULL DEFAULT 0 CHECK (hints_used BETWEEN 0 AND 3),
  solution_viewed TINYINT(1) NOT NULL DEFAULT 0,
  first_solved_at DATETIME(3) NULL,
  best_runtime_ms INT NULL,
  last_solved_query MEDIUMTEXT NULL,
  last_solved_at DATETIME(3) NULL,
  last_solved_submission_id CHAR(36) NULL,
  PRIMARY KEY (user_id, question_id),
  CONSTRAINT fk_qp_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS submissions (
  id CHAR(36) PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  question_id VARCHAR(191) NOT NULL,
  query_text MEDIUMTEXT NOT NULL,
  verdict VARCHAR(16) NOT NULL CHECK (verdict IN ('correct', 'incorrect', 'error', 'timeout')),
  passed INT NOT NULL DEFAULT 0,
  total INT NOT NULL DEFAULT 3,
  runtime_ms INT NOT NULL DEFAULT 0,
  error_code VARCHAR(16) NULL,
  created_at DATETIME(3) NOT NULL,
  INDEX idx_submissions_user_created (user_id, created_at),
  CONSTRAINT fk_submissions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS xp_events (
  id CHAR(36) PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  question_id VARCHAR(191) NOT NULL,
  amount INT NOT NULL,
  created_at DATETIME(3) NOT NULL,
  UNIQUE KEY uq_xp_user_question (user_id, question_id),
  CONSTRAINT fk_xp_events_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS saved_questions (
  user_id CHAR(36) NOT NULL,
  question_id VARCHAR(191) NOT NULL,
  created_at DATETIME(3) NOT NULL,
  PRIMARY KEY (user_id, question_id),
  CONSTRAINT fk_saved_questions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS user_drafts (
  user_id CHAR(36) NOT NULL,
  question_id VARCHAR(191) NOT NULL,
  draft_text MEDIUMTEXT NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  PRIMARY KEY (user_id, question_id),
  CONSTRAINT fk_user_drafts_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS playgrounds (
  id CHAR(36) PRIMARY KEY,
  owner_type VARCHAR(8) NOT NULL CHECK (owner_type IN ('user', 'guest')),
  owner_id VARCHAR(64) NOT NULL,
  schema_name VARCHAR(64) NOT NULL UNIQUE,
  created_at DATETIME(3) NOT NULL,
  last_used_at DATETIME(3) NOT NULL,
  INDEX idx_playgrounds_owner (owner_type, owner_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
