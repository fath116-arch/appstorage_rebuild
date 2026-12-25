-- ==============================================================================
-- 24_v151_simplify_sn_modes.sql
-- FieldOps IT v1.5.1: Penyederhanaan mode ID stok ke scan_sn & otomatis
-- - Migrasi jenis.sumber_id_bawaan ('manual', 'tanpa_id') -> 'otomatis'
-- - Migrasi produk.sumber_id ('manual', 'tanpa_id') -> 'otomatis'
-- - Non-kabel (mode_stok != 'roll_meter') menjadi mode_stok = 'per_id'
-- - Kabel (mode_stok = 'roll_meter') tetap dipertahankan dengan sumber_id = 'otomatis'
-- Catatan: Konversi baris stok_jumlah > 0 menjadi item ber-SN aktif dijalankan
-- secara atomik dan idempoten oleh SnModeMigrationService saat startup server.
-- ==============================================================================

UPDATE jenis
SET sumber_id_bawaan = 'otomatis'
WHERE sumber_id_bawaan IN ('manual', 'tanpa_id');

UPDATE produk
SET sumber_id = 'otomatis'
WHERE mode_stok = 'roll_meter'
  AND sumber_id IN ('manual', 'tanpa_id');

UPDATE produk
SET sumber_id = 'otomatis',
    mode_stok = 'per_id'
WHERE (mode_stok IS NULL OR mode_stok != 'roll_meter')
  AND (sumber_id IN ('manual', 'tanpa_id') OR mode_stok = 'jumlah');
