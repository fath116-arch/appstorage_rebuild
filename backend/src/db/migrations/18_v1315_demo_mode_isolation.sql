-- ==============================================================================
-- 18_v1315_demo_mode_isolation.sql
-- FieldOps IT v1.3.1.5: Penanda is_demo & Isolasi DEMO_MODE (Termasuk Kabel Roll & Meter)
-- Menambahkan kolom is_demo TINYINT(1) DEFAULT 0 secara idempoten (zero-reset)
-- pada seluruh tabel katalog, stok, kabel roll, request, ledger transaksi, dan integrasi tiket.
-- ==============================================================================

ALTER TABLE jenis ADD COLUMN IF NOT EXISTS is_demo TINYINT(1) NOT NULL DEFAULT 0;
ALTER TABLE produk ADD COLUMN IF NOT EXISTS is_demo TINYINT(1) NOT NULL DEFAULT 0;
ALTER TABLE tipe ADD COLUMN IF NOT EXISTS is_demo TINYINT(1) NOT NULL DEFAULT 0;
ALTER TABLE box ADD COLUMN IF NOT EXISTS is_demo TINYINT(1) NOT NULL DEFAULT 0;
ALTER TABLE item ADD COLUMN IF NOT EXISTS is_demo TINYINT(1) NOT NULL DEFAULT 0;
ALTER TABLE stok_jumlah ADD COLUMN IF NOT EXISTS is_demo TINYINT(1) NOT NULL DEFAULT 0;
ALTER TABLE request ADD COLUMN IF NOT EXISTS is_demo TINYINT(1) NOT NULL DEFAULT 0;
ALTER TABLE transaksi ADD COLUMN IF NOT EXISTS is_demo TINYINT(1) NOT NULL DEFAULT 0;
ALTER TABLE transaksi_detail ADD COLUMN IF NOT EXISTS is_demo TINYINT(1) NOT NULL DEFAULT 0;
ALTER TABLE cable_usage_entries ADD COLUMN IF NOT EXISTS is_demo TINYINT(1) NOT NULL DEFAULT 0;
ALTER TABLE api_keys ADD COLUMN IF NOT EXISTS is_demo TINYINT(1) NOT NULL DEFAULT 0;
ALTER TABLE ticket_consumptions ADD COLUMN IF NOT EXISTS is_demo TINYINT(1) NOT NULL DEFAULT 0;
ALTER TABLE ticket_idempotency ADD COLUMN IF NOT EXISTS is_demo TINYINT(1) NOT NULL DEFAULT 0;
ALTER TABLE ticket_integration_logs ADD COLUMN IF NOT EXISTS is_demo TINYINT(1) NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_jenis_is_demo ON jenis(is_demo);
CREATE INDEX IF NOT EXISTS idx_produk_is_demo ON produk(is_demo);
CREATE INDEX IF NOT EXISTS idx_tipe_is_demo ON tipe(is_demo);
CREATE INDEX IF NOT EXISTS idx_box_is_demo ON box(is_demo);
CREATE INDEX IF NOT EXISTS idx_item_is_demo ON item(is_demo);
CREATE INDEX IF NOT EXISTS idx_stok_jumlah_is_demo ON stok_jumlah(is_demo);
CREATE INDEX IF NOT EXISTS idx_request_is_demo ON request(is_demo);
CREATE INDEX IF NOT EXISTS idx_transaksi_is_demo ON transaksi(is_demo);
CREATE INDEX IF NOT EXISTS idx_transaksi_detail_is_demo ON transaksi_detail(is_demo);
CREATE INDEX IF NOT EXISTS idx_cable_usage_entries_is_demo ON cable_usage_entries(is_demo);
CREATE INDEX IF NOT EXISTS idx_api_keys_is_demo ON api_keys(is_demo);
CREATE INDEX IF NOT EXISTS idx_ticket_consumptions_is_demo ON ticket_consumptions(is_demo);
CREATE INDEX IF NOT EXISTS idx_ticket_idempotency_is_demo ON ticket_idempotency(is_demo);
CREATE INDEX IF NOT EXISTS idx_ticket_integration_logs_is_demo ON ticket_integration_logs(is_demo);
