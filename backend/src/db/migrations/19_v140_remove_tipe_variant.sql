-- ==============================================================================
-- 19_v140_remove_tipe_variant.sql
-- FieldOps IT v1.4.0: Penghapusan Total Fitur Tipe Varian & Request
-- Memindahkan konfigurasi ID & mode stok langsung ke tabel `produk`,
-- memigrasikan `item`, `stok_jumlah`, `transaksi`, `transaksi_detail`,
-- serta modul WA Alert dari `tipe_id` ke `produk_id`, lalu menghapus `request`,
-- `tipe_nilai`, dan `tipe`.
-- ==============================================================================

-- 1. Hapus tabel legacy `request` (jika masih ada)
DROP TABLE IF EXISTS request;

-- 2. Tambahkan kolom mode stok & aturan ID langsung pada tabel `produk`
ALTER TABLE produk
  ADD COLUMN IF NOT EXISTS sumber_id VARCHAR(32) NOT NULL DEFAULT 'scan_sn',
  ADD COLUMN IF NOT EXISTS mode_stok VARCHAR(32) NOT NULL DEFAULT 'per_id',
  ADD COLUMN IF NOT EXISTS prefix_id VARCHAR(40) NULL,
  ADD COLUMN IF NOT EXISTS pola_id VARCHAR(255) NULL,
  ADD COLUMN IF NOT EXISTS roll_length_default DECIMAL(12,2) NULL,
  ADD COLUMN IF NOT EXISTS id_dikunci TINYINT(1) NOT NULL DEFAULT 0;

-- 3. Backfill kolom `produk` dari data `tipe` sebelum tabel `tipe` dihapus
UPDATE produk p
JOIN (
  SELECT
    produk_id,
    COALESCE(
      MAX(CASE WHEN mode_stok = 'roll_meter' THEN 'roll_meter' END),
      MAX(CASE WHEN mode_stok = 'per_id' THEN 'per_id' END),
      MAX(mode_stok),
      'per_id'
    ) AS agg_mode_stok,
    SUBSTRING_INDEX(GROUP_CONCAT(sumber_id ORDER BY aktif DESC, id ASC SEPARATOR '|||'), '|||', 1) AS agg_sumber_id,
    MAX(prefix_id) AS agg_prefix_id,
    MAX(pola_id) AS agg_pola_id,
    MAX(roll_length_default) AS agg_roll_length_default,
    MAX(COALESCE(id_dikunci, 0)) AS agg_id_dikunci
  FROM tipe
  GROUP BY produk_id
) t_agg ON p.id = t_agg.produk_id
SET
  p.mode_stok = COALESCE(NULLIF(t_agg.agg_mode_stok, ''), 'per_id'),
  p.sumber_id = COALESCE(NULLIF(t_agg.agg_sumber_id, ''), 'scan_sn'),
  p.prefix_id = t_agg.agg_prefix_id,
  p.pola_id = t_agg.agg_pola_id,
  p.roll_length_default = t_agg.agg_roll_length_default,
  p.id_dikunci = COALESCE(t_agg.agg_id_dikunci, 0);

-- 4. Migrasi tabel `item`: tipe_id -> produk_id
ALTER TABLE item ADD COLUMN IF NOT EXISTS produk_id INT UNSIGNED NULL;

UPDATE item i
JOIN tipe t ON i.tipe_id = t.id
SET i.produk_id = t.produk_id
WHERE i.produk_id IS NULL;

DELETE FROM item WHERE produk_id IS NULL;

ALTER TABLE item DROP FOREIGN KEY IF EXISTS fk_item_tipe;
DROP INDEX IF EXISTS idx_item_tipe ON item;
DROP INDEX IF EXISTS idx_item_cable_roll ON item;

ALTER TABLE item MODIFY COLUMN produk_id INT UNSIGNED NOT NULL;
CREATE INDEX IF NOT EXISTS idx_item_produk ON item(produk_id);
CREATE INDEX IF NOT EXISTS idx_item_cable_roll ON item(produk_id, roll_status, length_remaining);
ALTER TABLE item ADD CONSTRAINT fk_item_produk FOREIGN KEY (produk_id) REFERENCES produk(id) ON DELETE RESTRICT;
ALTER TABLE item DROP COLUMN IF EXISTS tipe_id;

-- 5. Migrasi tabel `stok_jumlah`: agregasi aman (tipe_id, box_id) -> (produk_id, box_id)
CREATE TABLE IF NOT EXISTS stok_jumlah_v140 (
  produk_id    INT UNSIGNED NOT NULL,
  box_id       VARCHAR(36)  NOT NULL,
  jumlah       INT UNSIGNED NOT NULL DEFAULT 0,
  reserved_qty INT UNSIGNED NOT NULL DEFAULT 0,
  is_demo      TINYINT(1)   NOT NULL DEFAULT 0,
  PRIMARY KEY (produk_id, box_id),
  INDEX idx_stok_jumlah_is_demo (is_demo),
  CONSTRAINT fk_sjumlah_produk FOREIGN KEY (produk_id) REFERENCES produk(id) ON DELETE RESTRICT,
  CONSTRAINT fk_sjumlah_box_v140 FOREIGN KEY (box_id) REFERENCES box(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO stok_jumlah_v140 (produk_id, box_id, jumlah, reserved_qty, is_demo)
SELECT
  t.produk_id,
  sj.box_id,
  SUM(COALESCE(sj.jumlah, 0)),
  SUM(COALESCE(sj.reserved_qty, 0)),
  MAX(COALESCE(sj.is_demo, 0))
FROM stok_jumlah sj
JOIN tipe t ON sj.tipe_id = t.id
GROUP BY t.produk_id, sj.box_id;

DROP TABLE IF EXISTS stok_jumlah;
RENAME TABLE stok_jumlah_v140 TO stok_jumlah;

-- 6. Migrasi tabel WA Alert (`wa_thresholds` & `wa_alert_status`) ke level produk
INSERT INTO wa_thresholds (id, level, produk_id, tipe_id, low_stock_threshold, early_warning_threshold, is_watchlist)
SELECT
  CONCAT('prod-mig-', t.produk_id),
  'produk',
  t.produk_id,
  NULL,
  MAX(wt.low_stock_threshold),
  MAX(wt.early_warning_threshold),
  MAX(wt.is_watchlist)
FROM wa_thresholds wt
JOIN tipe t ON wt.tipe_id = t.id
WHERE wt.level = 'tipe'
  AND NOT EXISTS (
    SELECT 1 FROM wa_thresholds wp
    WHERE wp.level = 'produk' AND wp.produk_id = t.produk_id
  )
GROUP BY t.produk_id;

DELETE FROM wa_thresholds WHERE level = 'tipe';
ALTER TABLE wa_thresholds MODIFY COLUMN level ENUM('produk') NOT NULL DEFAULT 'produk';
DROP INDEX IF EXISTS idx_wa_thresh_tipe ON wa_thresholds;
ALTER TABLE wa_thresholds DROP COLUMN IF EXISTS tipe_id;

DELETE FROM wa_alert_status WHERE target_type = 'tipe';
ALTER TABLE wa_alert_status MODIFY COLUMN target_type ENUM('item', 'produk') NOT NULL;

-- 7. Migrasi tabel `transaksi` & `transaksi_detail`
ALTER TABLE transaksi ADD COLUMN IF NOT EXISTS cable_produk_id INT UNSIGNED NULL;

UPDATE transaksi tr
JOIN tipe t ON tr.cable_tipe_id = t.id
SET tr.cable_produk_id = t.produk_id
WHERE tr.cable_produk_id IS NULL AND tr.cable_tipe_id IS NOT NULL;

DROP INDEX IF EXISTS idx_transaksi_cable_deficit ON transaksi;
CREATE INDEX IF NOT EXISTS idx_transaksi_cable_deficit ON transaksi(stok_minus, tx_status, cable_produk_id);
DROP INDEX IF EXISTS idx_transaksi_request_id ON transaksi;
ALTER TABLE transaksi DROP COLUMN IF EXISTS cable_tipe_id;
ALTER TABLE transaksi DROP COLUMN IF EXISTS request_id;

ALTER TABLE transaksi_detail ADD COLUMN IF NOT EXISTS produk_id INT UNSIGNED NULL;

UPDATE transaksi_detail td
JOIN tipe t ON td.tipe_id = t.id
SET td.produk_id = t.produk_id
WHERE td.produk_id IS NULL AND td.tipe_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_tdetail_produk_id ON transaksi_detail(produk_id);
ALTER TABLE transaksi_detail DROP COLUMN IF EXISTS tipe_id;

-- 8. Kolom tabel legacy `transactions` bila masih ada
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS produk_id INT UNSIGNED NULL;
DROP INDEX IF EXISTS idx_transactions_tipe_id ON transactions;
ALTER TABLE transactions DROP COLUMN IF EXISTS tipe_id;

-- 9. Bersihkan kunci confirmation tier `request_*` dan `delete_type` dari pengaturan
UPDATE pengaturan
SET nilai = '{"stock_move_single":0,"notes_update":0,"stock_out_single":1,"restore_single":1,"bulk_stock_out":2,"bulk_stock_in":2,"permanent_delete":3,"delete_product":3,"delete_kind":3,"delete_box":3,"delete_attribute":3,"delete_item":3,"correct_item_id":3,"change_role":3,"change_id_rule":3}'
WHERE kunci = 'CONFIRMATION_TIERS';

-- 10. Hapus permanen tabel `tipe_nilai` dan `tipe`
DROP TABLE IF EXISTS tipe_nilai;
DROP TABLE IF EXISTS tipe;
