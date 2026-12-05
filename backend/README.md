# FieldOps IT Backend Service

Backend Express 5 server-authoritative dengan database MariaDB 11.x (Model Kanonik Produk-Only `v1.4.1`) untuk sistem inventaris data barang IT kantor ISP.

## Fitur Utama
1. **Otentikasi Server**: Sesi aman via HTTP-only cookie, hashing kata sandi PBKDF2 (SHA-256 100.000 iterasi + 16-byte random salt).
2. **Skema Database Terisolasi & Produk-Only (`01` s/d `19`)**:
   - `01_auth_schema.sql` & `04`–`14`: Khusus akun, sesi server `sesi`, konfirmasi bertingkat, & RBAC 3 peran.
   - `05`–`19` (`19_v140_remove_tipe_variant.sql`): Katalog Produk-Only (`jenis` → `produk` → `item` / `stok_jumlah`), kabel `roll_meter`, mutasi atomik, checklist tas, WA Alert, & isolasi `is_demo`.
   - `03_audit_trail_schema.sql`: Log perubahan audit trail.
3. **Backup Terpisah**: File backup data barang (`version: '1.4.1'`) 100% bebas dari akun, hash, dan salt kata sandi.

## Menjalankan Backend
```bash
# Inisialisasi akun Master Admin pertama
npm run setup:admin

# Menjalankan pengujian backup & restore
npm run test:backup

# Mode Development
npm run dev
```
