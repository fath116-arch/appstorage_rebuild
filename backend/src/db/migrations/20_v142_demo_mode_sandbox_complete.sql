-- ==============================================================================
-- 20_v142_demo_mode_sandbox_complete.sql
-- FieldOps IT v1.4.2: Pemisahan Penuh Mode Demo Sandbox (Checklist & Sampah Hapus)
-- Menambahkan kolom is_demo TINYINT(1) DEFAULT 0 secara idempoten (zero-reset)
-- pada tabel checklists (Bag Check) dan sampah_hapus (Trash Retensi 14 Hari)
-- serta menyetel default DEMO_MODE = false bila belum pernah dikonfigurasi.
-- ==============================================================================

ALTER TABLE checklists ADD COLUMN IF NOT EXISTS is_demo TINYINT(1) NOT NULL DEFAULT 0;
ALTER TABLE sampah_hapus ADD COLUMN IF NOT EXISTS is_demo TINYINT(1) NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_checklists_is_demo ON checklists(is_demo);
CREATE INDEX IF NOT EXISTS idx_sampah_hapus_is_demo ON sampah_hapus(is_demo);
