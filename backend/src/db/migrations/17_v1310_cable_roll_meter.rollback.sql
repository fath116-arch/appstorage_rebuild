-- Rollback untuk 17_v1310_cable_roll_meter.sql
DROP INDEX IF EXISTS idx_transaksi_cable_deficit ON transaksi;
DROP INDEX IF EXISTS uq_transaksi_active_ticket ON transaksi;

ALTER TABLE transaksi
  DROP COLUMN IF EXISTS active_ticket_key,
  DROP COLUMN IF EXISTS requested_meters,
  DROP COLUMN IF EXISTS deficit_meters,
  DROP COLUMN IF EXISTS stok_minus,
  DROP COLUMN IF EXISTS tx_status,
  DROP COLUMN IF EXISTS on_behalf_of_user_id,
  DROP COLUMN IF EXISTS cable_tipe_id,
  DROP COLUMN IF EXISTS external_ref,
  DROP COLUMN IF EXISTS source;

DROP TABLE IF EXISTS cable_usage_entries;

DROP INDEX IF EXISTS idx_item_cable_roll ON item;

ALTER TABLE item
  DROP COLUMN IF EXISTS opened_at,
  DROP COLUMN IF EXISTS roll_status,
  DROP COLUMN IF EXISTS length_remaining,
  DROP COLUMN IF EXISTS length_initial;

ALTER TABLE tipe
  DROP COLUMN IF EXISTS roll_length_default;
