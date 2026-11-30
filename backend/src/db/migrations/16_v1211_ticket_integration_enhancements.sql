-- ==============================================================================
-- 16_v1211_ticket_integration_enhancements.sql
-- FieldOps IT: API Key Expiry, Rate Limit, & Ticket Idempotency Ledger
-- ==============================================================================

ALTER TABLE api_keys ADD COLUMN IF NOT EXISTS expires_at TIMESTAMP NULL DEFAULT NULL;
ALTER TABLE api_keys ADD COLUMN IF NOT EXISTS rate_limit_per_min INT NOT NULL DEFAULT 60;

CREATE TABLE IF NOT EXISTS ticket_idempotency (
    id VARCHAR(64) PRIMARY KEY,
    action_type VARCHAR(24) NOT NULL,
    ticket_id VARCHAR(128) NOT NULL,
    system_name VARCHAR(128) NULL,
    api_key_id VARCHAR(64) NULL,
    activity_ids_json TEXT NULL,
    response_json LONGTEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_ticket_idempotency_action_ticket (action_type, ticket_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE INDEX IF NOT EXISTS idx_ticket_idempotency_ticket ON ticket_idempotency(ticket_id);
