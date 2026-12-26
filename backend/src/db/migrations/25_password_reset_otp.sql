-- ==============================================================================
-- 25_password_reset_otp.sql
-- FIELDOPS IT v1.5.1 - RESET KATA SANDI BERBASIS OTP WHATSAPP 6 DIGIT
-- Menyimpan hash OTP (PBKDF2 + salt), batas kedaluwarsa 5 menit,
-- penghitung salah percobaan (maks 5 lalu hangus), serta riwayat kuota per akun.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS password_reset_otps (
    id VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(36) NOT NULL,
    kode_hash VARCHAR(128) NOT NULL,
    kode_salt VARCHAR(64) NOT NULL,
    salah_percobaan INT NOT NULL DEFAULT 0,
    dibuat_pada TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    kedaluwarsa_pada TIMESTAMP NOT NULL,
    dibatalkan_pada TIMESTAMP NULL,
    digunakan_pada TIMESTAMP NULL,
    request_ip VARCHAR(45) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE INDEX IF NOT EXISTS idx_pwd_otp_user_dibuat ON password_reset_otps(user_id, dibuat_pada);
CREATE INDEX IF NOT EXISTS idx_pwd_otp_user_digunakan ON password_reset_otps(user_id, digunakan_pada);
CREATE INDEX IF NOT EXISTS idx_pwd_otp_aktif ON password_reset_otps(user_id, dibatalkan_pada, digunakan_pada, kedaluwarsa_pada);
