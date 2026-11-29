-- ==============================================================================
-- 15_v1210_ticket_integration_logs.sql
-- FieldOps IT v1.2.10: Log Aktivitas Persisten Integrasi Tiket & Webhook
-- ==============================================================================

CREATE TABLE IF NOT EXISTS ticket_integration_logs (
    id VARCHAR(64) PRIMARY KEY,
    event_type VARCHAR(40) NOT NULL,
    source VARCHAR(24) NOT NULL DEFAULT 'WEBHOOK',
    http_status INT NOT NULL DEFAULT 200,
    ticket_id VARCHAR(128) NULL,
    ticket_title VARCHAR(255) NULL,
    system_name VARCHAR(128) NULL,
    technician_name VARCHAR(128) NULL,
    api_key_id VARCHAR(64) NULL,
    api_key_name VARCHAR(128) NULL,
    actor_name VARCHAR(128) NULL,
    activity_id VARCHAR(64) NULL,
    items_json LONGTEXT NULL,
    message TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE INDEX IF NOT EXISTS idx_ticket_logs_created_at ON ticket_integration_logs(created_at);
CREATE INDEX IF NOT EXISTS idx_ticket_logs_source ON ticket_integration_logs(source);
CREATE INDEX IF NOT EXISTS idx_ticket_logs_event ON ticket_integration_logs(event_type);
CREATE INDEX IF NOT EXISTS idx_ticket_logs_ticket_id ON ticket_integration_logs(ticket_id);
