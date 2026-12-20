-- ==============================================================================
-- 22_v142_session_hardening.sql
-- FIELDOPS IT v1.4.2 - PENGUATAN KEAMANAN SESI & KUOTA 2 PERANGKAT
-- Menambah access_token_hash, mencabut sesi lama tanpa hash penuh,
-- dan menyetel ulang kebijakan sesi (Access 15 menit, Idle 6 jam, Absolut 12 jam, Maks 2 perangkat).
-- ==============================================================================

-- 1. Kolom hash penuh untuk access token (format: SHA-256 dari "sessionId.randomSecret")
ALTER TABLE sesi
  ADD COLUMN IF NOT EXISTS access_token_hash VARCHAR(128) NULL;

CREATE INDEX IF NOT EXISTS idx_sesi_access_hash ON sesi(access_token_hash);

-- 2. Cabut seluruh sesi lama yang belum memiliki access_token_hash agar wajib login ulang sekali
UPDATE sesi
  SET dicabut_pada = NOW()
  WHERE dicabut_pada IS NULL
    AND (access_token_hash IS NULL OR access_token_hash = '');

-- 3. Perbarui konfigurasi sesi (Access 15 menit, Idle 6 jam, Absolut 12 jam, Maks 2 perangkat)
UPDATE pengaturan SET nilai = '900', keterangan = 'Masa berlaku access token (15 menit)' WHERE kunci = 'ACCESS_TOKEN_TTL_DETIK';
UPDATE pengaturan SET nilai = '360', keterangan = 'Sesi mati bila tidak ada aktivitas (6 jam)' WHERE kunci = 'IDLE_TIMEOUT_MENIT';
UPDATE pengaturan SET nilai = '12', keterangan = 'Sesi mati mutlak setelah 12 jam' WHERE kunci = 'ABSOLUTE_TIMEOUT_JAM';
UPDATE pengaturan SET nilai = '2', keterangan = 'Batas sesi aktif per akun (maksimal 2 perangkat: HP dan laptop)' WHERE kunci = 'MAX_SESI_PER_AKUN';

INSERT IGNORE INTO pengaturan (kunci, nilai, keterangan) VALUES
('ACCESS_TOKEN_TTL_DETIK', '900', 'Masa berlaku access token (15 menit)'),
('IDLE_TIMEOUT_MENIT', '360', 'Sesi mati bila tidak ada aktivitas (6 jam)'),
('ABSOLUTE_TIMEOUT_JAM', '12', 'Sesi mati mutlak setelah 12 jam'),
('MAX_SESI_PER_AKUN', '2', 'Batas sesi aktif per akun (maksimal 2 perangkat: HP dan laptop)');
