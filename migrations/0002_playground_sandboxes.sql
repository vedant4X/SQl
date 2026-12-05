-- Extend playgrounds table to support isolated per-sandbox MySQL credentials and quota tracking

ALTER TABLE playgrounds
  ADD COLUMN db_user VARCHAR(32) NULL UNIQUE AFTER schema_name,
  ADD COLUMN db_password_enc VARCHAR(512) NULL AFTER db_user,
  ADD COLUMN status VARCHAR(16) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'provisioning', 'deleting')) AFTER db_password_enc,
  ADD COLUMN storage_bytes_used BIGINT NOT NULL DEFAULT 0 AFTER status,
  ADD COLUMN table_count INT NOT NULL DEFAULT 0 AFTER storage_bytes_used,
  ADD INDEX idx_playgrounds_last_used (last_used_at);
