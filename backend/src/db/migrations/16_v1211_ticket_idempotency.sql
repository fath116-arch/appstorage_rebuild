-- ==============================================================================
-- 16_v1211_ticket_idempotency.sql
-- FieldOps IT v1.2.11: Idempotensi Konsumsi Tiket Eksternal (Aditif / Zero-Reset)
-- ==============================================================================

CREATE TABLE IF NOT EXISTS ticket_consumptions (
    ticket_id VARCHAR(128) PRIMARY KEY,
    source VARCHAR(24) NOT NULL DEFAULT 'WEBHOOK',
    system_name VARCHAR(128) NULL,
    technician_name VARCHAR(128) NULL,
    activity_ids_json TEXT NULL,
    response_json LONGTEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Backfill aman riwayat CONSUME_SUCCESS yang sudah ada sebelumnya agar ikut terlindungi
INSERT IGNORE INTO ticket_consumptions (
    ticket_id,
    source,
    system_name,
    technician_name,
    activity_ids_json,
    response_json,
    created_at
)
SELECT
    l.ticket_id,
    l.source,
    l.system_name,
    l.technician_name,
    IF(l.activity_id IS NOT NULL, JSON_ARRAY(l.activity_id), '[]'),
    CONCAT(
        '{"ok":true',
        ',"message":', JSON_QUOTE(COALESCE(l.message, '')),
        ',"ticketId":', JSON_QUOTE(l.ticket_id),
        ',"ticketTitle":', JSON_QUOTE(COALESCE(l.ticket_title, '')),
        ',"systemName":', JSON_QUOTE(COALESCE(l.system_name, '')),
        ',"technicianName":', JSON_QUOTE(COALESCE(l.technician_name, '')),
        ',"source":', JSON_QUOTE(l.source),
        ',"activityIds":', IF(l.activity_id IS NOT NULL, JSON_ARRAY(l.activity_id), '[]'),
        ',"processedItems":', IF(l.items_json IS NOT NULL AND JSON_VALID(l.items_json), l.items_json, '[]'),
        ',"lowStockAlerts":[]}'
    ),
    l.created_at
FROM ticket_integration_logs l
INNER JOIN (
    SELECT ticket_id, MIN(created_at) AS first_created_at
    FROM ticket_integration_logs
    WHERE event_type = 'CONSUME_SUCCESS' AND ticket_id IS NOT NULL AND ticket_id != ''
    GROUP BY ticket_id
) first_log ON first_log.ticket_id = l.ticket_id AND first_log.first_created_at = l.created_at
WHERE l.event_type = 'CONSUME_SUCCESS' AND l.ticket_id IS NOT NULL AND l.ticket_id != '';
