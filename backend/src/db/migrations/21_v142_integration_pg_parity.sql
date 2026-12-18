-- ==============================================================================
-- 21_v142_integration_pg_parity.sql
-- FieldOps IT v1.4.2: Paritas Data Katalog & Integrasi Lintas Provider (PostgreSQL / MariaDB)
-- Menormalkan nilai mode_stok, sumber_id, roll_status, dan status item standar
-- secara idempoten agar item serial (per_id) dan kuantitas (jumlah) terbaca seragam.
-- ==============================================================================

-- 1. Pastikan flag aktif pada jenis & produk tidak bernilai NULL
UPDATE jenis SET aktif = 1 WHERE aktif IS NULL;
UPDATE produk SET aktif = 1 WHERE aktif IS NULL;

-- 2. Normalisasi mode_stok agar konsisten ('per_id' | 'jumlah' | 'roll_meter')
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

-- 3. Normalisasi sumber_id bila NULL atau kosong
UPDATE produk
SET sumber_id = CASE
  WHEN mode_stok = 'jumlah' THEN 'tanpa_id'
  WHEN mode_stok = 'roll_meter' THEN 'otomatis'
  ELSE 'scan_sn'
END
WHERE sumber_id IS NULL OR TRIM(sumber_id) = '';

-- 4. Bersihkan roll_status string kosong pada item standar agar NULL konsisten lintas MariaDB & PostgreSQL
UPDATE item
SET roll_status = NULL
WHERE roll_status IS NOT NULL AND TRIM(roll_status) = '';

-- 5. Normalisasi casing status item ('aktif', 'dipesan', 'keluar')
UPDATE item
SET status = LOWER(TRIM(status))
WHERE status IS NOT NULL AND status != LOWER(TRIM(status));

-- 6. Indeks komposit untuk filter integrasi mode_stok & aktif
CREATE INDEX IF NOT EXISTS idx_produk_aktif_mode_stok ON produk(aktif, mode_stok);
