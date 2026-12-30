# Peran, Hak Akses & Keamanan Sesi - FieldOps IT (v1.5.0)

Dokumen ini mendefinisikan **Role-Based Access Control (RBAC)** server-authoritative, sistem **Izin Fitur Per Akun** (`feature_permissions`), audit **Activity Logs** terpisah (`GET /api/auth/user-logs`), alur autentikasi PBKDF2, manajemen sesi cookie server (`sesi`), serta mekanisme konfirmasi bertingkat (*Tier 0–3*) pada **FieldOps IT (`v1.5.0`)**.

---

## 👥 1. Peran Kanonis & Matriks Hak Akses (RBAC Matrix)

Definisi hak akses dipusatkan di `backend/src/utils/permissions.ts` dan disinkronkan di UI oleh `frontend/src/utils/permissions.ts`. Mulai `v1.2.8`, peran `admin` dan `warehouse_admin` dilebur menjadi satu peran **`admin`** sehingga sistem menggunakan **3 peran kanonis** *(nilai legacy `warehouse_admin`, `supervisor`, dan `superadmin` dinormalisasi otomatis untuk kompatibilitas migrasi)*:

- **`developer`** *(termasuk alias legacy `superadmin`)*: Pemegang kendali teknis penuh atas seluruh fitur dan akun (termasuk akun `developer` lain), pengaturan sistem `.env`, setup PostgreSQL/MariaDB, Cloudflare Tunnel, **Atur Fitur Slider ON/OFF per akun**, **Dual WhatsApp Gateway (`gateway1` & `gateway2`)**, API Key tiket, dan audit keamanan.
- **`admin`** *(melebur `admin`, `warehouse_admin`, dan `supervisor`)*: Administrator operasional utama dengan wewenang bawaan untuk pekerjaan operasional harian: **Gudang** (stok masuk/keluar/roll kabel/transfer/arsip/restore), **Katalog & Impor Excel/Spreadsheet** (termasuk hapus massal terproteksi), **Checklist Tas**, **Kelola Akun terbatas hanya `admin` & `technician`**, **WA Alert 4 slot penerima & ambang** *(tanpa akses Gateway)*, **Pola Serial Number (SN)**, serta **Laporan & Aktifitas + Koreksi Audit**.
- **`technician`**: Teknisi lapangan untuk melihat katalog/stok/log aktifitas barang (*read-only*), memakai tombol **`Input` → Scan Cari Barang & Box** di mobile, melakukan pengecekan & manajemen isi tas kerja (`Checklist Tas`), serta melihat/mengekspor laporan.

| Fitur / Endpoint / Modul | `technician` | `admin` | `developer` |
| :--- | :---: | :---: | :---: |
| **Lihat Katalog Data Barang, Roll Kabel, Isi Box, & Laporan Mingguan** | ✅ | ✅ | ✅ |
| **Alat Harian Dropdown Logo Utama (Mobile Access & QR PWA, Ekspor Excel, Cetak Label A4)** | ✅ | ✅ | ✅ |
| **Bag Check — Pengecekan Isi Tas, Kelola Tas Kantor, & Riwayat** (`/api/checklists/*`) | ✅ | ✅ | ✅ |
| **Ubah Kop Surat & Penandatangan Lembar Pengesahan** (`PUT /api/reports/approval-config`) | ❌ *(403)* | ✅ | ✅ |
| **Kelola Katalog, Box, & Hapus Massal Terproteksi** (`/api/catalog/*`, `/api/boxes/*`) | ❌ *(403)* | ✅ | ✅ |
| **Impor Katalog, Box, & Stok Awal Excel/Spreadsheet** (`/api/import/*`) | ❌ *(403)* | ✅ | ✅ |
| **Input Masuk/Roll, Output Keranjang/Meter, Koreksi Roll, Restore, Pindah Box, & Hapus Item** | ❌ *(403)* | ✅ | ✅ |
| **Catat Koreksi Audit Append-Only** (`POST /api/activities/:id/correct`) | ❌ *(403)* | ✅ | ✅ |
| **Batas Tanggal Mundur (`occurred_at` Backdate)** | **Maks. 7 Hari** | **Tanpa Batas** | **Tanpa Batas** |
| **Tab Settings — `WhatsApp Alerts` 4 Slot Penerima ON/OFF & Ambang** (`POST /api/whatsapp/*`) | ❌ *(403)* | ✅ *(Tanpa Gateway)* | ✅ |
| **Tab Settings — `SN Patterns` (Pola Serial Number)** (`/api/sn-patterns`) | ❌ *(403)* | ✅ | ✅ |
| **Tab Settings — `User Accounts` (Buat, Setujui, Ubah No. WA, Reset, Hapus) & Tab `Activity Logs`** (`/api/auth/users`, `PATCH /api/auth/users/:id/phone`, `GET /api/auth/user-logs`) | ❌ *(403)* | ✅ *(Kelola `admin` & `technician`; lihat seluruh log user)* | ✅ *(Termasuk `developer`)* |
| **Tab Settings — Atur Fitur Per Akun (Slider ON/OFF)** (`PUT /api/auth/users/:id/features`) | ❌ *(403)* | ❌ *(403)* | ✅ *(Khusus Developer)* |
| **Tab Settings — Dual WhatsApp Gateway 1 & 2 (URL, Token, Uji Gateway)** (`/api/whatsapp/test-gateway`) | ❌ *(403)* | ❌ *(403)* | ✅ *(Khusus Developer)* |
| **Tab Settings — `Integration Logs` (Baca-Saja Riwayat & Kendala API Tiket)** (`GET /api/tickets/logs`) | ❌ *(403)* | ✅ *(Baca-saja)* | ✅ |
| **Tab Settings — `System Check`, `Database`, `Cloudflare Tunnel`, `Ticket Integration` (API Key & Simulator), & `Security & Trash`** (`/api/setup/*`, `/api/tickets/keys*`) | ❌ *(403)* | ❌ *(403)* | ✅ *(Khusus Developer)* |

### 🎛️ Kustomisasi Fitur Per Akun (`feature_permissions`, Khusus `developer`)
Selain wewenang bawaan per peran di atas, peran **`developer`** dapat menyalakan atau mematikan masing-masing dari **19 fitur (`FEATURE_CATALOG`)** untuk akun non-developer mana pun melalui menu **Settings → User Accounts → Atur Fitur** dengan saklar slider ON/OFF (`PUT /api/auth/users/:id/features`, menerima properti `feature_permissions` maupun `featurePermissions`).
- Jika saklar disetel khusus (`true`/`false`), nilai tersebut menjadi izin efektif akun pada UI maupun middleware backend `requireFeature('<feature_key>')`.
- Tombol **Reset ke Bawaan Peran** menghapus seluruh override (`null`) agar akun kembali mengikuti hak akses bawaan perannya.
- Sejak **v1.2.8.5**, setiap aktivitas login, logout, pencabutan sesi, token reuse, dan aksi manajemen akun (`buat_akun`, `setujui_akun`, `tolak_akun`, `ubah_status_akun`, `ubah_akses_fitur`, `reset_sandi`, `ubah_nomor_wa`, `hapus_akun`) dipisahkan dari *Riwayat Barang Masuk & Keluar* ke tab **`Activity Logs`** di dalam kartu **User Accounts** (`GET /api/auth/user-logs`, memerlukan izin fitur `users_manage` — dimiliki `admin` & `developer`).
- Hak istimewa tingkat sistem (`Atur Fitur`, `Dual WA Gateway`, pengelolaan akun `developer`) **tidak** dapat didelegasikan ke peran non-developer.
- Seluruh aksi manajemen akun (`/api/auth/users` dan `/api/auth/users/:id/*`) menegakkan hierarki peran (`canManageRole()`: `technician < admin < developer`), sehingga akun `technician` yang diberi override `users_manage` tetap **tidak** dapat membuat, menyetujui, menaikkan peran, mengubah status/nomor WA, mereset sandi, mengelola sesi, atau menghapus akun `admin` maupun `developer`.
- `GET /api/whatsapp/logs` memerlukan izin fitur `wa_alert_recipients` (`admin` & `developer` secara default).

> **Catatan Aturan Khusus**:
> - Penghapusan tunggal maupun massal **Kategori (`jenis`)**, **Atribut**, **Produk**, dan **Storage Box** selalu melalui pengecekan prasyarat di backend: sistem **menolak hapus (HTTP 400)** jika masih terdapat stok aktif atau produk aktif yang memakainya.

---

## 🔐 2. Alur Autentikasi, Hashing PBKDF2, & Sesi Cookie Server-Authoritative

### A. Kriptografi Kata Sandi & Kebijakan Pembuatan Akun (Registrasi Publik Ditutup)
1. Seluruh kata sandi di-hash dengan **PBKDF2** (`crypto.pbkdf2Sync`) menggunakan **100.000 iterasi SHA-256** dan **16-byte random salt** (`authService.ts` & `frontend/src/utils/security.ts`).
2. **Pendaftaran publik ditutup total sejak `v1.2.8`**: Halaman login hanya menampilkan formulir **Masuk** dan **Lupa Kata Sandi**. Endpoint `POST /api/auth/register` menolak seluruh permintaan dengan **`HTTP 403 Forbidden`**.
3. Akun baru hanya dapat dibuat dari:
   - **Dalam Aplikasi Web**: melalui panel **Manajemen Pengguna** oleh `developer` (semua peran) atau `admin` (terbatas peran `admin` & `technician`).
   - **Terminal Server**: melalui CLI `npm run setup:admin` oleh administrator server.
4. **Pemulihan Kata Sandi Mandiri via OTP WhatsApp (`PasswordResetService`, migrasi `25_password_reset_otp.sql`)**:
   - Pembuatan akun baru wajib mencantumkan nomor WhatsApp valid (dinormalisasi ke `62...`); akun lama dapat diperbarui melalui `PATCH /api/auth/users/:id/phone` (Admin tidak dapat mengubah nomor akun `developer`).
   - `POST /api/auth/reset-password/request` dan `POST /api/auth/reset-password` menerapkan pelindung banjir IP lapisan luar sekaligus batas ketat **per akun di database**: kode 6 digit acak di-hash (`PBKDF2 100.000 iterasi SHA-256 + 16-byte salt`), diverifikasi dengan `timingSafeEqual`, berlaku **5 menit**, sekali pakai, kode baru membatalkan kode aktif lama, maksimal **5 salah percobaan** langsung hangus, jeda kirim ulang **60 detik**, batas **3 kode/1 jam**, **7 kode/24 jam**, dan **3 perubahan sandi/24 jam**.
   - Respons permintaan maupun kegagalan verifikasi selalu **seragam** (anti-enumerasi untuk username tidak terdaftar, belum punya nomor WA, atau terkena batas kuota). Khusus bila **Gateway WhatsApp belum dikonfigurasi atau sedang gangguan**, kesiapan gateway dicek **sebelum** memeriksa username sehingga mengembalikan `503` netral untuk semua input dan mencatat detail teknis di `wa_delivery_logs`.
   - Seluruh percobaan OTP dicatat di `wa_delivery_logs` termasuk yang ditahan beserta alasan teknisnya (`DITAHAN: ...`), dan endpoint **`GET /api/auth/reset-password/status/:trackingId`** hanya mengembalikan status netral (`queued`/`sent`/`failed`/`neutral`) tanpa membocorkan username, nomor tujuan, ataupun alasan penahanan (ID tidak dikenal/kedaluwarsa selalu mengembalikan `neutral`).
   - Kode OTP dan notifikasi perubahan sandi hanya dikirim ke nomor tersimpan pada akun lewat antrean latar belakang (**simulasi ketikan 60–84 KPM** dengan penerjemahan **Format Nomor Tujuan per gateway: `08`/`62`/`+62`**) melalui **Gateway WA 1 (Utama)** lalu **failover otomatis ke Gateway WA 2 (Cadangan)**. Kode OTP selalu disamarkan (`******`) pada `wa_delivery_logs`. Setelah sandi diganti, seluruh sesi aktif (`sesi` dan `sessions`) dicabut seketika dan aktivitas dicatat sebagai `reset_sandi`.

### B. Manajemen Sesi Server (`sesi`) & Cookie `HttpOnly` Adaptif
Sistem **tidak lagi menyimpan sesi atau peran di `localStorage`**. Validasi otentikasi sepenuhnya dilakukan di server melalui tabel `sesi` (`SessionService`):
- **Cookie Sesi Adaptif (Iframe vs Tab Langsung)**:
  - **HTTP lokal**: `HttpOnly; SameSite=Lax`.
  - **HTTPS di dalam iframe lintas-situs** (terdeteksi via header `X-FieldOps-Embed: 1` dari `httpClient.ts` saat `window.self !== window.top`, atau `Sec-Fetch-Dest: iframe` / `Sec-Fetch-Site: cross-site` / `Referer` lintas host): `HttpOnly; Secure; SameSite=None; Partitioned`.
  - **HTTPS pada tab langsung** (mis. Safari macOS): `HttpOnly; Secure; SameSite=Lax` (mencegah karantina cookie CHIPS saat prompt simpan sandi macOS muncul). Saat logout, kedua varian atribut dibersihkan.
  - Cookie aktif: `fieldops_access`, `fieldops_refresh`, dan `fieldops_device` (`device_id_hash`).
- **Parameter Sesi Aktif (`pengaturan`, migrasi `22_v142_session_hardening.sql`)**:
  - `ACCESS_TOKEN_TTL_DETIK = 900` (15 menit)
  - `IDLE_TIMEOUT_MENIT = 360` (6 jam)
  - `ABSOLUTE_TIMEOUT_JAM = 12` (12 jam)
  - `MAX_SESI_PER_AKUN = 2` (maksimal 2 perangkat aktif per akun: HP dan laptop)
  - `REAUTH_MENIT = 15` (batas waktu verifikasi ulang kata sandi untuk konfirmasi Tingkat 3)
- **Rotasi Refresh Token & Anti-Replay**: Setiap pemanggilan `POST /api/auth/refresh` merotasi `refresh_hash` (dengan `single-flight` di klien). Jika terdeteksi pemakaian ulang (*token reuse*) atau ketidaksesuaian perangkat, server otomatis mencabut sesi dan mencatat aktivitas `deteksi_token_reuse`.

---

## 🛡️ 3. Penegakan Konfirmasi Sensitif Bertingkat (Tier 0–3)

Untuk melindungi aksi berisiko tinggi dari eksekusi tidak sengaja atau pemanggilan API langsung tanpa validasi UI, `ConfirmationService` menerapkan verifikasi bertingkat berbasis token sekali pakai di tabel `token_konfirmasi` (`TTL = 120 detik`, dikonsumsi atomik melalui header `X-Confirmation-Token` atau `confirmation_token` di body):

| Tingkat | Mekanisme Validasi | Contoh Aksi (`CONFIRMATION_TIERS`) |
| :---: | :--- | :--- |
| **Tier 0** | Tanpa dialog tambahan | Pemindahan box tunggal (`stock_move_single`), pembaruan catatan (`notes_update`). |
| **Tier 1** | Konfirmasi dialog UI standar | Output barang tunggal (`stock_out_single`), restore tunggal dari arsip (`restore_single`). |
| **Tier 2** | Wajib mengetik kata **`approve`** | Penyesuaian/koreksi sisa meter roll kabel (`adjust_cable_rolls`, 1 atau 2+ roll simultan), input/output stok massal (`bulk_stock_in`, `bulk_stock_out`). |
| **Tier 3 (Hapus)** | Wajib mengetik kata **`delete`** *(efisien untuk hapus tunggal maupun multi-pilih)* + **re-autentikasi kata sandi** jika login melewati `REAUTH_MENIT` (15 menit) | Hapus permanen (`permanent_delete`), hapus kategori (`delete_kind`), atribut (`delete_attribute`), produk (`delete_product`), storage box (`delete_box`), item fisik ber-ID (`delete_item`), dan stok jumlah non-SN (`delete_stok_jumlah`). |
| **Tier 3 (Non-Hapus)** | Wajib mengetik **nilai target/konfirmasi** + **re-autentikasi kata sandi** jika login melewati `REAUTH_MENIT` (15 menit) | Koreksi aturan ID produk yang sudah dikunci (`change_id_rule`), koreksi ID item (`correct_item_id`), perubahan peran (`change_role`). |

