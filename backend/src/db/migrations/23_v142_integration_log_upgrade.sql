-- ==============================================================================
-- 23_v142_integration_log_upgrade.sql
-- FieldOps IT v1.4.2: Perluasan Skema ticket_integration_logs (Non-Destruktif)
-- Menambah kolom opsional untuk pelacakan request, level log, durasi, sumber data,
-- alasan hasil kosong, debug trace (LOG_DEBUG=true), dan stack error.
-- Tidak menghapus atau mengubah data log lama.
-- ==============================================================================

ALTER TABLE ticket_integration_logs ADD COLUMN IF NOT EXISTS request_id VARCHAR(64) NULL;
ALTER TABLE ticket_integration_logs ADD COLUMN IF NOT EXISTS level VARCHAR(16) NULL DEFAULT 'INFO';
ALTER TABLE ticket_integration_logs ADD COLUMN IF NOT EXISTS method VARCHAR(12) NULL;
ALTER TABLE ticket_integration_logs ADD COLUMN IF NOT EXISTS path VARCHAR(255) NULL;
ALTER TABLE ticket_integration_logs ADD COLUMN IF NOT EXISTS query_json LONGTEXT NULL;
ALTER TABLE ticket_integration_logs ADD COLUMN IF NOT EXISTS client_info VARCHAR(255) NULL;
ALTER TABLE ticket_integration_logs ADD COLUMN IF NOT EXISTS duration_ms INT NULL;
ALTER TABLE ticket_integration_logs ADD COLUMN IF NOT EXISTS data_source VARCHAR(24) NULL;
ALTER TABLE ticket_integration_logs ADD COLUMN IF NOT EXISTS empty_reason VARCHAR(255) NULL;
ALTER TABLE ticket_integration_logs ADD COLUMN IF NOT EXISTS debug_json LONGTEXT NULL;
ALTER TABLE ticket_integration_logs ADD COLUMN IF NOT EXISTS error_stack LONGTEXT NULL;

CREATE INDEX IF NOT EXISTS idx_ticket_logs_request_id ON ticket_integration_logs(request_id);
CREATE INDEX IF NOT EXISTS idx_ticket_logs_level ON ticket_integration_logs(level);
CREATE INDEX IF NOT EXISTS idx_ticket_logs_path ON ticket_integration_logs(path);
