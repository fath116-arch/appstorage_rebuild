-- ==============================================================================
-- 17_v1310_cable_roll_meter.sql
-- FieldOps IT v1.3.1: Sistem Stok Kabel Roll-Meter, Multi-Roll Consumption,
-- Migrasi Legacy, & Integrasi Pemakaian Kabel dari Web Ticket
-- ==============================================================================

-- 1. Kolom panjang standar per roll pada tabel tipe
ALTER TABLE tipe
  ADD COLUMN IF NOT EXISTS roll_length_default DECIMAL(10,2) NULL;

-- 2. Kolom pelacakan panjang per roll pada tabel item
ALTER TABLE item
  ADD COLUMN IF NOT EXISTS length_initial DECIMAL(10,2) NULL,
  ADD COLUMN IF NOT EXISTS length_remaining DECIMAL(10,2) NULL,
  ADD COLUMN IF NOT EXISTS roll_status VARCHAR(16) NULL,
  ADD COLUMN IF NOT EXISTS opened_at DATETIME(3) NULL;

CREATE INDEX IF NOT EXISTS idx_item_cable_roll ON item(tipe_id, roll_status, length_remaining);

-- 3. Tabel rincian potongan per roll untuk setiap transaksi pemakaian / koreksi kabel
CREATE TABLE IF NOT EXISTS cable_usage_entries (
  id VARCHAR(36) PRIMARY KEY,
  transaction_id VARCHAR(64) NOT NULL,
  item_id VARCHAR(36) NOT NULL,
  meters DECIMAL(10,2) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX idx_cue_tx (transaction_id),
  INDEX idx_cue_item (item_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Kolom konteks pemakaian kabel, status aktif/dibatalkan, stok minus, & idempotensi ticket
ALTER TABLE transaksi
  ADD COLUMN IF NOT EXISTS source VARCHAR(32) NULL,
  ADD COLUMN IF NOT EXISTS external_ref VARCHAR(128) NULL,
  ADD COLUMN IF NOT EXISTS cable_tipe_id INT UNSIGNED NULL,
  ADD COLUMN IF NOT EXISTS on_behalf_of_user_id VARCHAR(36) NULL,
  ADD COLUMN IF NOT EXISTS tx_status VARCHAR(20) NOT NULL DEFAULT 'AKTIF',
  ADD COLUMN IF NOT EXISTS stok_minus TINYINT(1) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS deficit_meters DECIMAL(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS requested_meters DECIMAL(10,2) NULL,
  ADD COLUMN IF NOT EXISTS active_ticket_key VARCHAR(180) NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_transaksi_active_ticket ON transaksi(active_ticket_key);
CREATE INDEX IF NOT EXISTS idx_transaksi_cable_deficit ON transaksi(stok_minus, tx_status, cable_tipe_id);

-- 5. Pastikan transaksi_detail.jumlah mendukung meter desimal presisi
ALTER TABLE transaksi_detail
  MODIFY COLUMN jumlah DECIMAL(10,2) NOT NULL DEFAULT 1;
