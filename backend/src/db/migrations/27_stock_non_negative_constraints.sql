-- ==============================================================================
-- 27_stock_non_negative_constraints.sql
-- FIELDOPS IT v1.5.0 - PROTEKSI DATABASE ANTI STOK MINUS (POSTGRESQL & MARIADB)
-- PostgreSQL menghapus atribut UNSIGNED dari kolom INT saat translasi skema,
-- sehingga CHECK constraint diperlukan agar jumlah & reserved_qty tidak pernah < 0.
-- ==============================================================================

ALTER TABLE stok_jumlah
  ADD CONSTRAINT chk_stok_jumlah_non_negative CHECK (jumlah >= 0);

ALTER TABLE stok_jumlah
  ADD CONSTRAINT chk_stok_reserved_non_negative CHECK (reserved_qty >= 0);
