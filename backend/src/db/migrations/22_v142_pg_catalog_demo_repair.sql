-- ==============================================================================
-- 22_v142_pg_catalog_demo_repair.sql
-- FieldOps IT v1.4.2: Pemulihan Idempoten Katalog, Item Standar, & Partisi Demo
-- Lintas Provider (PostgreSQL & MariaDB, Zero-Reset)
-- ==============================================================================

-- 1. Pastikan kolom flag aktif & is_demo pada entitas inti tidak bernilai NULL
UPDATE jenis SET aktif = 1 WHERE aktif IS NULL;
UPDATE produk SET aktif = 1 WHERE aktif IS NULL;
UPDATE box SET aktif = 1 WHERE aktif IS NULL;

UPDATE jenis SET is_demo = 0 WHERE is_demo IS NULL;
UPDATE produk SET is_demo = 0 WHERE is_demo IS NULL;
UPDATE box SET is_demo = 0 WHERE is_demo IS NULL;
UPDATE item SET is_demo = 0 WHERE is_demo IS NULL;
UPDATE stok_jumlah SET is_demo = 0 WHERE is_demo IS NULL;
UPDATE checklists SET is_demo = 0 WHERE is_demo IS NULL;
UPDATE sampah_hapus SET is_demo = 0 WHERE is_demo IS NULL;

-- 2. Normalisasi mode_stok, sumber_id, & id_dikunci pada produk (per_id / jumlah / roll_meter)
UPDATE produk
SET mode_stok = 'roll_meter'
WHERE LOWER(TRIM(COALESCE(mode_stok, ''))) IN ('roll_meter', 'roll', 'kabel', 'cable');

UPDATE produk
SET mode_stok = 'jumlah'
WHERE LOWER(TRIM(COALESCE(mode_stok, ''))) IN ('jumlah', 'quantity', 'qty', 'tanpa_id');

UPDATE produk
SET mode_stok = CASE
  WHEN LOWER(TRIM(COALESCE(sumber_id, ''))) = 'tanpa_id' THEN 'jumlah'
  ELSE 'per_id'
END
WHERE mode_stok IS NULL
   OR TRIM(mode_stok) = ''
   OR LOWER(TRIM(mode_stok)) IN ('per_id', 'serial', 'sn', 'standard', 'unit');

UPDATE produk
SET sumber_id = CASE
  WHEN mode_stok = 'jumlah' THEN 'tanpa_id'
  WHEN mode_stok = 'roll_meter' THEN 'otomatis'
  ELSE 'scan_sn'
END
WHERE sumber_id IS NULL OR TRIM(sumber_id) = '';

UPDATE produk SET id_dikunci = 0 WHERE id_dikunci IS NULL;

-- 3. Normalisasi status, kondisi, & roll_status item standar vs kabel
UPDATE item
SET status = 'aktif'
WHERE status IS NULL OR TRIM(status) = '';

UPDATE item
SET status = LOWER(TRIM(status))
WHERE status != LOWER(TRIM(status));

UPDATE item
SET kondisi = 'Baik'
WHERE kondisi IS NOT NULL AND TRIM(kondisi) = '';

UPDATE item
SET roll_status = NULL
WHERE roll_status IS NOT NULL AND TRIM(roll_status) = '';

UPDATE item
SET roll_status = UPPER(TRIM(roll_status))
WHERE roll_status IS NOT NULL AND roll_status != UPPER(TRIM(roll_status));

-- 4. Indeks performa pembacaan item per produk & status
CREATE INDEX IF NOT EXISTS idx_item_produk_status ON item(produk_id, status);
