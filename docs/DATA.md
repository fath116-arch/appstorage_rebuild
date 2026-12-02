# Struktur Data & Skema Database MariaDB 11.x - FieldOps IT (v1.3.1.5)

Dokumen ini menjelaskan model data relasional **tunggal (kanonik)**, seluruh skema tabel MariaDB 11.4 LTS hingga migrasi `18_v1315_demo_mode_isolation.sql`, isolasi data demo (`is_demo` & toggle `DEMO_MODE`), isolasi log aktivitas user (`USER_ACTIVITY_ACTIONS`) dari feed mutasi barang, sistem stok kabel **Roll & Meter (`roll_meter`)** beserta `cable_usage_entries`, log aktivitas integrasi tiket persisten (`ticket_integration_logs`), catatan idempotensi tiket (`ticket_consumptions` & `ticket_idempotency`), mekanisme **Reservasi, Pengembalian, Pengajuan Pembelian, Multi-Tas & Status Selesai**, **Izin Fitur Per Akun**, **Dual WA Gateway**, aturan mutasi stok atomik, penghapusan langsung stok non-SN, pemindahan Box/Kategori/Tipe, kebijakan **UTC ↔ WIB**, dan proteksi data pada **FieldOps IT (`v1.3.1.5`)**.

---

## 🗄️ 1. Skema Database Relasional MariaDB 11.4 LTS

Penyimpanan sistem menggunakan database relasional **MariaDB 11.4 LTS** on-premises (UTC) yang terbagi ke dalam beberapa kelompok skema migrasi (`01` s/d `18`):

### A. Skema Akun Pengguna (`01_auth_schema.sql` & `14_v128_rbac_wa2_and_features.sql`)

#### 1. Tabel `users`
Menyimpan akun pengguna internal kantor dengan **3 peran kanonis** (`developer`, `admin`, `technician`, serta normalisasi kompatibilitas legacy `warehouse_admin` / `supervisor` → `admin` dan `superadmin` → `developer`).

| Nama Kolom | Tipe Data | Deskripsi |
| :--- | :--- | :--- |
| `id` | `VARCHAR(36)` | Primary Key unik pengguna |
| `username` | `VARCHAR(64)` | Username unik untuk login (case-insensitive) |
| `name` | `VARCHAR(128)` | Nama lengkap pengguna |
| `email` | `VARCHAR(128)` | Alamat email unik pengguna |
| `role` | `ENUM(...)` | Peran: `'technician'`, `'warehouse_admin'`, `'admin'`, `'supervisor'`, `'developer'`, `'superadmin'` |
| `department` | `VARCHAR(128)` | Departemen / divisi kantor |
| `phone` | `VARCHAR(32)` | Nomor telepon / WhatsApp staf |
| `password_hash` | `VARCHAR(256)` | Hash PBKDF2 SHA-256 (100.000 iterasi) |
| `salt` | `VARCHAR(64)` | Salt acak 16-byte |
| `status` | `ENUM(...)` | Status akun: `'ACTIVE'`, `'SUSPENDED'`, `'PENDING_APPROVAL'`, `'REJECTED'` |
| `feature_permissions` | `TEXT NULL` | JSON override slider ON/OFF per fitur (`FeatureKey -> boolean`) khusus diatur `developer` *(migrasi `14`)* |
| `created_at`, `updated_at` | `TIMESTAMP` | Waktu pembuatan & pembaruan akun (UTC) |

---

### B. Skema Checklist Inspeksi, Multi-Tas Lapangan, & API Keys (`02_inventory_schema.sql`)

> **Catatan Unifikasi Model Tunggal (v1.2.6+)**: Tabel awal `categories`, `items`, `transactions` (dari `02_inventory_schema.sql` + migrasi transisi `10`/`11`), `sessions` (`01`), `whatsapp_config`, dan `whatsapp_logs` hanya dipertahankan pada skema migrasi historis demi kompatibilitas upgrade. Seluruh operasional produksi v1.2.9 membaca dan menulis **hanya** ke model kanonik tunggal (`jenis`, `produk`, `tipe`, `box`, `item`, `stok_jumlah`, `transaksi`, `transaksi_detail`, `request`, `sesi`, `wa_*`).

#### 1. Tabel `checklists` (Inspeksi Harian & Template Multi-Tas Kerja Lapangan)
Tabel `checklists` menjalankan dua peran melalui kolom `inspection_type`:
- **`TOOLKIT_CHECK`** *(atau tipe inspeksi non-template lainnya)*: Catatan riwayat inspeksi kelengkapan perlengkapan harian teknisi (`GET/POST /api/checklists`).
- **`BAG_TEMPLATE`**: Definisi paket **Multi-Tas Kerja Kantor** yang dikelola oleh `BagService` (`GET/POST/PUT/DELETE /api/checklists/bags`) dan terhubung langsung ke pilihan **Pilih Paket Tas** pada form request (`POST /api/requests/bag`).

| Nama Kolom | Tipe Data | Deskripsi |
| :--- | :--- | :--- |
| `id` | `VARCHAR(36)` | Primary Key (`chk-...` atau `bag-...`) |
| `technician_id`, `technician_name` | `VARCHAR(36)` / `VARCHAR(128)` | ID & nama pembuat inspeksi atau pembuat tas kerja |
| `inspection_type` | `VARCHAR(64)` | `'TOOLKIT_CHECK'` (inspeksi) atau `'BAG_TEMPLATE'` (definisi tas kerja kantor) |
| `vehicle_or_kit_name` | `VARCHAR(128)` | Nama tas kerja / kit perlengkapan (unik pada `BAG_TEMPLATE`) |
| `notes` | `TEXT` | Keterangan tambahan tas / catatan inspeksi |
| `items_json` | `JSON` | Daftar alat (`tipe_id`, `nama_produk`, `nama_tipe`, `kategori_barang`, `tipe_stok`, `mode_stok`, `jumlah`, `kode_id`, `catatan`) |
| `created_at` | `TIMESTAMP` | Waktu pembuatan (UTC) |

#### 2. Tabel `api_keys`, `ticket_consumptions`, `ticket_idempotency`, & `ticket_integration_logs` (`02_inventory_schema.sql`, `15_v1210_ticket_integration_logs.sql`, `16_v1211_ticket_integration_enhancements.sql`, & `16_v1211_ticket_idempotency.sql`)
Menyimpan kunci integrasi, rekaman idempotensi transaksi tiket, dan rekam jejak persisten sistem tiket eksternal (`GET /api/tickets/stock`, `POST /api/tickets/consume`, `POST /api/tickets/refund`, `POST /api/tickets/simulate`, `POST /api/tickets/simulate-refund`, `GET/POST/PATCH/DELETE /api/tickets/keys`, `GET /api/tickets/logs`):
- **`api_keys`**: `id` (`VARCHAR(36)`), `name` (`VARCHAR(128)`), `api_key_hash` (`VARCHAR(128)` SHA-256), `system_name` (`VARCHAR(128)`), `allowed_actions` (`JSON`: `['tickets.consume', 'tickets.refund', 'inventory.read']`), `expires_at` (`TIMESTAMP NULL`, migrasi `16`), `rate_limit_per_min` (`INT NOT NULL DEFAULT 60`, migrasi `16`), `is_active` (`BOOLEAN`), `created_at`, `last_used_at`.
- **`ticket_consumptions`** *(migrasi `16_v1211_ticket_idempotency.sql`)*: `ticket_id` (`VARCHAR(128) PRIMARY KEY`), `api_key_id`, `system_name`, `technician_name`, `activity_ids` (`LONGTEXT` JSON), `payload_json` (`LONGTEXT` JSON respons asli v1.3.0.1), `created_at` (`TIMESTAMP`), digunakan sebagai kunci idempotensi utama operasi `CONSUME` agar pengiriman ulang `ticketId` yang sama selalu mengembalikan respons asli (`ok: true`, `duplicate: true`) tanpa memotong stok kedua kali.
- **`ticket_idempotency`** *(migrasi `16`)*: `id` (`VARCHAR(64)`), `action_type` (`VARCHAR(32)`: `'CONSUME'` | `'REFUND'`), `ticket_id` (`VARCHAR(128)`), `system_name`, `api_key_id`, `activity_ids_json` (`LONGTEXT`), `response_json` (`LONGTEXT`), `created_at` (`TIMESTAMP`), dengan `UNIQUE KEY uq_ticket_idempotency_action_ticket (action_type, ticket_id)` untuk menjamin replay `REFUND` (serta fallback kompatibilitas `CONSUME`) selalu mengembalikan respons asli tanpa memotong atau mengembalikan stok dua kali.
- **`ticket_integration_logs`** *(migrasi `15`)*: `id` (`VARCHAR(64)`), `event_type` (`CONSUME_SUCCESS` | `CONSUME_FAILED` | `CONSUME_IDEMPOTENT` | `REFUND_SUCCESS` | `REFUND_FAILED` | `REFUND_IDEMPOTENT` | `STOCK_READ` | `API_KEY_CREATED` | `API_KEY_TOGGLED` | `API_KEY_UPDATED` | `API_KEY_DELETED` | `AUTH_FAILED` | `RATE_LIMITED`), `source` (`WEBHOOK` | `SIMULATOR` | `ADMIN_UI`), `http_status` (`INT`), `ticket_id`, `ticket_title`, `system_name`, `technician_name`, `api_key_id`, `api_key_name`, `actor_name`, `activity_id` (`AKT-...`), `items_json` (`LONGTEXT`), `message`, `created_at` (`TIMESTAMP`).

#### 3. Tabel `audit_logs` (`03_audit_trail_schema.sql`)
Menyimpan log audit perubahan administratif (`id`, `user_id`, `action`, `table_name`, `record_id`, `before_state` JSON, `after_state` JSON, `ip_address`, `created_at`).

---

### C. Skema Fondasi Keamanan & Ledger Kanonik (`04_v2_foundation_schema.sql` & `10`–`12`)

#### 1. Tabel `sesi` (Server-Authoritative Sesi & Rotasi Token)
Menyimpan catatan sesi server dengan rotasi refresh token dan validasi perangkat (`device_id_hash`).

| Nama Kolom | Tipe Data | Deskripsi |
| :--- | :--- | :--- |
| `id` | `VARCHAR(64)` | Primary Key unik token sesi |
| `user_id` | `VARCHAR(36)` | Foreign Key ke tabel `users(id)` |
| `refresh_hash` | `VARCHAR(128)` | Hash SHA-256 token penyegar aktif |
| `device_id_hash` | `VARCHAR(128)` | Hash SHA-256 ID perangkat peramban |
| `user_agent`, `ip` | `TEXT` / `VARCHAR(45)` | Informasi peramban & alamat IP terakhir |
| `dibuat_pada`, `aktivitas_terakhir` | `TIMESTAMP` | Waktu pembuatan & aktivitas terakhir (UTC) |
| `kedaluwarsa_mutlak` | `TIMESTAMP` | Batas kedaluwarsa mutlak sesi (**30 hari / 720 jam** sejak migrasi `10`) |
| `dicabut_pada` | `TIMESTAMP NULL` | Waktu sesi dicabut (logout / kuota / deteksi token reuse) |

#### 2. Tabel `pengaturan` (Konfigurasi Dinamis & Pola Serial Number)
Menyimpan parameter konfigurasi sistem serta daftar pola ekstraksi SN (`SN_PATTERNS`):

| Nama Kolom | Tipe Data | Deskripsi |
| :--- | :--- | :--- |
| `kunci` | `VARCHAR(80)` | Primary Key nama konfigurasi |
| `nilai` | `TEXT` | Nilai konfigurasi (string/angka/JSON) |
| `keterangan` | `TEXT` | Penjelasan fungsi parameter |
| `diperbarui_pada` | `TIMESTAMP` | Waktu pembaruan terakhir |

**Kunci Pengaturan Aktif (`pengaturan`)**:
- `ACCESS_TOKEN_TTL_DETIK = '2592000'` *(30 hari — diperbarui di migrasi `10_v2_unify_stock_and_sessions.sql`)*
- `IDLE_TIMEOUT_MENIT = '43200'` *(30 hari)*
- `ABSOLUTE_TIMEOUT_JAM = '720'` *(30 hari)*
- `MAX_SESI_PER_AKUN = '50'` *(multi-perangkat diizinkan tanpa saling memutus)*
- `REAUTH_MENIT = '15'`, `RETENSI_SAMPAH_HARI = '14'`, `CONFIRMATION_TOKEN_TTL_DETIK = '120'`
- `CONFIRMATION_TIERS`: Pemetaan JSON Tier 0–3 (`delete_kind`, `delete_attribute`, `delete_product`, `delete_type`, `delete_box`, `delete_item`, `delete_stok_jumlah`, `request_approve`, `change_id_rule`, dsb.) *(diperbarui di migrasi `14` & v1.2.9)*
- `SN_PATTERNS`: Array JSON `SNPatternRecord[]` untuk manajemen aturan regex & normalisasi `SCAN_SN` via `/api/sn-patterns`.
- `REPORT_APPROVAL_CONFIG`: JSON konfigurasi Kop Surat (`companyName`, `divisionName`, `companyAddress`) dan 3 penandatangan **Lembar Pengesahan** (`signers` dengan `roleLabel`, `name`, `title`, dan opsi `useCurrentUser`) yang dikelola via `/api/reports/approval-config`.

#### 3. Tabel `transaksi` & `transaksi_detail` (Append-Only Ledger Kanonik Format `AKT-YYYYMMDD-NNNN`)
Mencatat seluruh mutasi dan aktivitas audit secara append-only (`04` & `12_unify_single_model_and_wib.sql`) dengan penyimpanan waktu UTC penuh.

| Nama Kolom | Tipe Data | Deskripsi |
| :--- | :--- | :--- |
| `id` | `VARCHAR(36)` | Primary Key transaksi |
| `id_aktivitas` | `VARCHAR(32)` | ID Aktivitas unik harian berbasis kalender WIB (`AKT-YYYYMMDD-NNNN`) |
| `aksi` | `VARCHAR(64)` | Jenis aksi barang/operasional (`tambah_item`, `tambah_roll_kabel`, `keluar_roll_kabel`, `pemakaian_kabel`, `batal_pemakaian_kabel`, `migrasi_kabel_legacy`, `barang_keluar`, `impor_katalog`, `ambil_request`, `ajukan_pengembalian`, `kembali_alat`, `kembalikan_request`, `selesai_request`, `buat_tas_kerja`, `ubah_tas_kerja`, `hapus_tas_kerja`, `koreksi_transaksi`, dsb.) maupun aksi user terisolasi (`USER_ACTIVITY_ACTIONS`: `login`, `logout`, `cabut_sesi_otomatis`, `deteksi_token_reuse`, `cabut_seluruh_sesi_admin`, `buat_akun`, `setujui_akun`, `tolak_akun`, `ubah_status_akun`, `ubah_akses_fitur`, `reset_sandi`, `hapus_akun` yang disaring keluar dari `/api/activities` & `/api/reports/weekly` dan dibaca via `/api/auth/user-logs`) |
| `pelaku_id` | `VARCHAR(36)` | Referensi pelaku utama |
| `actor_id` / `actor_nama` | `VARCHAR(36)` / `VARCHAR(160)` | Pelaku lapangan sebenarnya yang menerima/menjalankan mutasi |
| `recorded_by_id` / `recorded_by_nama` | `VARCHAR(36)` / `VARCHAR(160)` | Petugas yang mencatat transaksi di sistem |
| `is_on_behalf` / `on_behalf_reason` | `TINYINT(1)` / `TEXT NULL` | Penanda pencatatan atas nama pengguna lain dan alasannya (min. 3 karakter) |
| `occurred_at` / `recorded_at` | `DATETIME(3) NULL` | Waktu kejadian aktual (UTC) vs waktu pencatatan sistem (UTC) |
| `correction_of_id` | `VARCHAR(64) NULL` | Referensi ke transaksi asal jika entri merupakan koreksi audit append-only |
| `penyetuju_id` / `request_id` | `VARCHAR(36) NULL` | ID penyetuju dan referensi permohonan teknisi |
| `reference_type` / `reference_number` | `VARCHAR(64)` / `VARCHAR(120)` | Kategori & nomor referensi mutasi / tiket / tas |
| `recipient_destination` | `VARCHAR(255) NULL` | Tujuan / teknisi / nama atau ID pelanggan / box |
| `qty_total` / `tipe_mutasi` | `INT` / `VARCHAR(16)` | Total kuantitas & jenis mutasi (`MASUK`, `KELUAR`, `TRANSFER`, `SYSTEM`); saat dibaca lewat feed kanonik, aksi roll masuk/keluar utuh (`tambah_roll_kabel`, `keluar_roll_kabel`, `migrasi_kabel_legacy`) dinormalisasi *read-time* ke satuan `roll` dengan `meter_total` sebagai `sub_info`, sedangkan konsumsi meter FIFO (`pemakaian_kabel`, tiket kabel) tampil dalam satuan `meter` |
| `box_asal` / `box_tujuan` | `VARCHAR(32) NULL` | Kode box penyimpanan asal & tujuan |
| `catatan` | `TEXT NULL` | Keterangan pekerjaan / tiket / pemasangan pelanggan |
| `source` / `external_ref` | `VARCHAR(32)` / `VARCHAR(128) NULL` | Sumber mutasi kabel (`MANUAL`, `REQUEST`, `TICKET`, `MIGRASI`) & nomor tiket eksternal |
| `cable_tipe_id` / `on_behalf_of_user_id` | `INT UNSIGNED NULL` / `VARCHAR(36) NULL` | ID varian kabel `roll_meter` & ID pengguna lapangan penerima pemakaian kabel |
| `tx_status` / `active_ticket_key` | `VARCHAR(24)` / `VARCHAR(190) NULL` | Status transaksi (`'AKTIF'` \| `'DIBATALKAN'`) & kunci unik anti-duplikat `(external_ref + cable_tipe_id)` selama `AKTIF` *(migrasi `17`)* |
| `stok_minus` / `deficit_meters` / `requested_meters` | `TINYINT(1)` / `DECIMAL(12,2)` | Penanda & selisih defisit meter saat pemakaian melebihi stok roll aktif serta total meter diminta *(migrasi `17`)* |
| `waktu` | `TIMESTAMP` | Timestamp kompatibilitas (selaras `occurred_at` UTC) |

#### 4. Tabel `sampah_hapus` (Retensi 14 Hari)
Menyimpan snapshot data terhapus permanen (`jenis_objek`: `'item'`, `'stok_jumlah'`, `'produk'`, `'jenis'`, `'tipe'`, `'box'`, `'akun'`) beserta `snapshot` JSON, `dihapus_oleh`, `aktivitas_id`, `purge_setelah` (+14 hari), dan `status` (`'menunggu'`, `'dipulihkan'`, `'dibersihkan'`).

#### 5. Tabel `token_konfirmasi` (Konfirmasi Sensitif Bertingkat)
Menyimpan token verifikasi sekali pakai (*single-use*, TTL 120 detik) berisi `token_hash`, `user_id`, `action_type`, `target_id`, `tier` (`2` atau `3`), `expires_at`, dan `used_at`.

---

### D. Skema Katalog Bertingkat (`05_v2_catalog_schema.sql`, `08_v125_paket4_schema.sql`, `12`)

Hierarki kanonik: **`jenis` (Kategori)** → **`atribut` / `atribut_opsi`** → **`produk`** → **`tipe` / `tipe_nilai`** → **`item` / `stok_jumlah`**.

1. **`jenis`** *(Kategori Katalog)*: `id`, `nama`, `sumber_id_bawaan` (`scan_sn`, `otomatis`, `manual`, `tanpa_id`), `prefix_id_bawaan`, `aktif`, `dibuat_pada`. Dapat diubah via `PUT /api/catalog/jenis/:id` dan dihapus ke Kotak Sampah via `DELETE /api/catalog/jenis/:id` dengan pilihan `mode: 'move_products'` (memindahkan produk aktif ke kategori tujuan) atau `mode: 'cascade'` (ditolak bila masih terdapat stok aktif/dipesan/rusak atau request terbuka).
2. **`atribut` & `atribut_opsi`**: Dipertahankan pada skema DB untuk kompatibilitas mundur (`tipe_nilai`), sementara pembuatan varian sejak `v1.2.9` mendukung penamaan manual penuh tanpa atribut dan keanggotaan produk per kategori dikelola manual di subtab `Kelola & Pengaturan`.
3. **`produk`**:

| Nama Kolom | Tipe Data | Deskripsi |
| :--- | :--- | :--- |
| `id` | `INT UNSIGNED AUTO_INCREMENT` | Primary Key unik produk |
| `jenis_id` | `INT UNSIGNED` | Foreign Key ke `jenis(id)` (dapat dipindahkan antar kategori via `POST /api/catalog/products/move`) |
| `nama` | `VARCHAR(120)` | Nama produk (unik per kategori) |
| `kategori` | `VARCHAR(32)` | Kategori perputaran: `'fast_moving'` atau `'recycle'` |
| `kategori_barang` | `VARCHAR(40)` | Klasifikasi fungsi (`08` & `12`): `'Alat'` (wajib kembali) atau `'Barang Habis Pakai'` (bisa selesai terpakai pelanggan) |
| `tipe_stok` | `VARCHAR(40)` | Satuan stok (`'unit'`, `'roll'`, `'meter'`, `'pcs'`, `'box'`, `'set'`, dsb.) |
| `catatan`, `aktif`, `dibuat_oleh`, `dibuat_pada` | Metadata produk & status soft-delete (`aktif = 0`) |

4. **`tipe` & `tipe_nilai`**:
   - `tipe`: `id`, `produk_id` (dapat dipindahkan antar produk via `POST /api/catalog/types/:id/move`), `nama_tipe` (input manual maupun rename langsung via `PUT /api/catalog/types/:id/id-rule`), `catatan`, `sumber_id`, `mode_stok` (`per_id` / `jumlah` / `roll_meter`), `prefix_id`, `pola_id`, `roll_length_default` (`DECIMAL(10,2) NULL` — panjang default roll baru dalam meter, migrasi `17`), `id_dikunci`, `aktif`. Dapat dihapus ke Kotak Sampah (`DELETE /api/catalog/types/:id` & `/types/bulk`) saat kosong stok/request.
   - `tipe_nilai`: Nilai EAV opsional (`tipe_id`, `atribut_id`, `nilai_angka`, `opsi_id`, `nilai_teks`).

---

### E. Skema Box, Item Fisik, Roll Kabel, & Stok Jumlah (`06_v2_stock_schema.sql`, `08`, `12`, `17`)

1. **`box`**: `id`, `kode` (misal `BOX-A-01`), `keterangan`, `aktif`, `dibuat_pada`. Penghapusan (`DELETE /api/boxes/:id`) ditolak jika masih berisi stok aktif/dipesan atau request terbuka.
2. **`item`** (Unit Fisik Ber-ID & Roll Kabel): `id`, `kode_id` (unik global), `tipe_id`, `box_id`, `status` (`'aktif'`, `'dipesan'`, `'keluar'`), `kondisi` (`'Baru'`, `'Baik'`, `'Perlu Perbaikan'`, `'Rusak'`), `catatan_kondisi`, `reserved_for_request_id`, `reserved_for_user_id`, `dibuat_pada` (UTC), serta kolom roll kabel *(migrasi `17`)*: `length_initial` (`DECIMAL(10,2) NULL`), `length_remaining` (`DECIMAL(10,2) NULL`), `roll_status` (`'UTUH'` \| `'TERBUKA'` \| `'HABIS'`), `opened_at` (`DATETIME(3) NULL`). Item berkondisi `Rusak` tidak masuk stok tersedia; untuk varian `roll_meter`, stok utama katalog, sebaran/isi Box, serta evaluasi ambang WA Alert menghitung jumlah roll aktif (**`UTUH` + `TERBUKA`**, mengecualikan `HABIS` dan `Rusak`) dengan `total_meter` dan `roll_length_default` sebagai sub-info, sedangkan konsumsi/refund tiket dan request teknisi berjalan dalam satuan **meter** tanpa mengubah baris stok legacy. Unit `per_id` `aktif` dapat dipindahkan antar Box/Tipe (`POST /api/stock/move`).
3. **`cable_usage_entries`** *(migrasi `17_v1310_cable_roll_meter.sql` & `18_v1315_demo_mode_isolation.sql`)*: `id`, `transaction_id`, `item_id` (FK ke roll `item.id`), `meters` (`DECIMAL(10,2)`, positif saat pemotongan/penyesuaian turun dan negatif saat pengembalian/penyesuaian naik), `is_demo` (`TINYINT(1) DEFAULT 0`), `created_at` (UTC) — menyimpan jejak persis roll mana saja yang terpotong agar `revertCableUsage` dan `/api/tickets/refund` memulihkan meter ke roll asal secara akurat serta terisolasi saat `DEMO_MODE=false`.
4. **`stok_jumlah`** (Mode `tanpa_id`): Composite PK (`tipe_id`, `box_id`), `jumlah`, `reserved_qty`, `is_demo` *(migrasi `18`)*. Sejak `v1.2.9` mendukung hapus langsung parsial/penuh/massal (`DELETE /api/stock/quantity` & `/quantity/bulk` dengan menjaga `reserved_qty` -> `sampah_hapus`) dan pemindahan antar Box dan/atau Tipe `jumlah` (`POST /api/stock/move`).
5. **Isolasi Data Demo (`18_v1315_demo_mode_isolation.sql`)**: Seluruh tabel operasional utama (`jenis`, `produk`, `tipe`, `box`, `item`, `stok_jumlah`, `request`, `transaksi`, `transaksi_detail`, `cable_usage_entries`, `api_keys`, `ticket_consumptions`, `ticket_idempotency`, `ticket_integration_logs`) memiliki kolom penanda `is_demo TINYINT(1) NOT NULL DEFAULT 0` beserta indeks; kunci `pengaturan.DEMO_MODE` mengatur visibilitas tanpa penghapusan.

---

### F. Skema Siklus Request Teknisi (`07_v2_request_schema.sql`, `12` & `13_purchase_wa4_and_report_config.sql`)

Tabel `request` mengelola seluruh siklus:
- **Alur Ambil (`request_type = 'ambil'`)**: `diajukan` *(atau `menunggu`)* → `disetujui` *(reservasi)* → `diambil` → `dikembalikan` *(wajib untuk `Alat`)* | `selesai` *(khusus `Barang Habis Pakai` terpakai pelanggan)* | `ditolak` | `dibatalkan`.
- **Alur Pengajuan Pengembalian (`request_type = 'kembalikan'`)**: Pengajuan mengacu ke request pengambilan asal via kolom `transaction_out_id` (`req-...`) dengan `return_condition` terpetakan (`Baru` / `Baik` / `Rusak`) dan `return_box_id` tujuan; saat gudang menjalankan `POST /api/requests/:id/return`, baik request pengajuan maupun request asal ditutup ke status `'dikembalikan'`.
- **Alur Pengajuan Pembelian Barang (`request_type = 'beli'`)**: Pengajuan pembelian dari katalog (`tipe_id`) maupun barang baru non-katalog (`tipe_id = NULL`, mengisi `purchase_item_name` & opsional `purchase_estimated_price`). Alur status `diajukan` → `disetujui` *(persetujuan admin/gudang tanpa memotong/mereservasi stok fisik)* → `selesai` (`return_condition = 'Dibeli'`, via `POST /api/requests/:id/complete`). Hanya jenis `beli` yang memicu notifikasi WhatsApp.
- **Alur `Selesai (Terpakai Pelanggan)` (`POST /api/requests/:id/complete`)**: Mengubah status menjadi `'selesai'`, mengisi `returned_at` (UTC), `returned_by_id`, `return_condition = 'Terpakai'`, dan `return_notes = 'Pelanggan: <Nama/ID> | Pemasangan: <Catatan>'`.

| Nama Kolom | Tipe Data | Deskripsi |
| :--- | :--- | :--- |
| `id` | `VARCHAR(36)` | Primary Key permohonan |
| `pemohon_id` / `actor_id` / `recorded_by_id` | `VARCHAR(36)` | Teknisi pemohon, pelaku lapangan, & petugas pencatat |
| `penyetuju_id` | `VARCHAR(36) NULL` | Pengelola yang menyetujui / menolak / memverifikasi |
| `request_type` | `VARCHAR(16)` | Jenis request: `'ambil'`, `'kembalikan'`, atau `'beli'` *(migrasi `13`)* |
| `tipe_id` / `box_id` / `kode_id` / `jumlah` | `INT NULL` / `VARCHAR` | Target varian tipe (`NULL` jika pembelian barang baru), box, SN opsional, & kuantitas |
| `purchase_item_name` / `purchase_estimated_price` | `VARCHAR(200) NULL` / `DECIMAL(14,2) NULL` | Nama barang baru non-katalog & estimasi harga satuan/pengajuan opsional *(migrasi `13`)* |
| `alasan` / `catatan_penolakan` | `TEXT` | Alasan permohonan (memuat tag `[Tas: <Nama>]` untuk paket tas) & catatan penolakan |
| `status` | `VARCHAR(32)` | `'diajukan'`, `'menunggu'`, `'disetujui'`, `'diambil'`, `'dikembalikan'`, `'selesai'`, `'ditolak'`, `'dibatalkan'` |
| `taken_at` / `returned_at` | `DATETIME(3) NULL` | Waktu serah terima (`diambil`) & waktu kembali / selesai pemakaian (UTC) |
| `returned_by_id` | `VARCHAR(36) NULL` | ID petugas/teknisi yang memverifikasi pengembalian atau menyelesaikan pemakaian |
| `return_condition` / `return_notes` / `return_box_id` | `VARCHAR(32)` / `TEXT` / `VARCHAR(36)` | Kondisi kembali (`Baru`/`Baik`/`Perlu Perbaikan`/`Rusak`), `'Terpakai'`, atau `'Dibeli'`, catatan, & box tujuan |
| `allocated_item_ids` / `transaction_out_id` / `transaction_in_id` | `TEXT` / `VARCHAR(64)` | JSON ID item dialokasi, referensi transaksi keluar (atau `origin_request_id` pada pengajuan `kembalikan`), & referensi transaksi kembali |

---

### G. Skema WA Alert Otomatis, Dual Gateway, & Ambang Berjenjang (`09_v125_paket6_wa_alert.sql`, `13` & `14`)

1. **`wa_config`**: Pengaturan utama WhatsApp Gateway (`id = 'main'`, `is_enabled`, `cooldown_minutes` default `15`, `last_sent_at`, `active_hours_start/end`, toggle alert `out_of_stock` / `low_stock` / `early_warning`, `global_low_stock_threshold`, `global_early_warning_threshold`, `recipients_json`, `recipient_slots_json`, `api_url`, `api_token`, `gateways_json`, `gateway_mode`).
   - Kolom `recipient_slots_json` *(migrasi `13`)* menyimpan maksimal **4 slot penerima** (`slot`, `label`, `number`, `enabled`) dengan saklar ON/OFF individual; hanya slot aktif yang masuk ke `recipients_json`.
   - Kolom `gateways_json` & `gateway_mode` *(migrasi `14`)* menyimpan konfigurasi **2 Gateway (`gateway1` & `gateway2`)** bersaklar ON/OFF (`failover` | `primary_only` | `broadcast_both`). Kredensial & URL gateway hanya dapat dilihat dan diubah oleh peran **`developer`**.
2. **`wa_thresholds`**: Konfigurasi ambang berjenjang (`level`: `'produk'` | `'tipe'`, `produk_id`, `tipe_id`, `low_stock_threshold`, `early_warning_threshold`, `is_watchlist`). Resolusi prioritas: **Tipe > Produk > Global**.
3. **`wa_alert_status`**: Status anti-duplikat per target (`target_type`: `'item'` | `'tipe'` | `'produk'`, `target_id`, `current_status`, `last_alert_status`, `last_alert_sent_at`, `pending_in_queue`).
4. **`wa_delivery_logs`**: Riwayat pengiriman alert (`id`, `sent_at`, `trigger_type`, `recipients`, `message_snippet`, `summary_counts`, `fonnte_status`, `fonnte_response`, `operator_id`).

---

## 📐 2. Aturan Mutasi Stok Atomik & Kebijakan Zona Waktu (UTC ↔ WIB)

1. **Mutasi Barang Masuk (`IN`)**:
   $$\text{Stok Tersedia Baru} = \text{Stok Lama} + \text{Jumlah Masuk}$$
2. **Mutasi Barang Keluar (`OUT`)**:
   $$\text{Stok Tersedia} = \text{Total Fisik Non-Rusak} - \text{Reservasi (`dipesan` / `reserved_qty`)}$$
   - **Invarian Validasi**: Item berstatus `keluar`, berkondisi `Rusak`, atau sedang `dipesan` (tanpa kecocokan `request_id`) ditolak secara atomik; untuk `TANPA_ID`, $\text{Jumlah Keluar} \le \text{Stok Tersedia}$.
3. **Penyimpanan UTC & Tampilan WIB (`Asia/Jakarta`)**:
   - Server menjalankan `process.env.TZ = 'UTC'`. Seluruh datetime disimpan UTC di MariaDB, diformat `DD/MM/YYYY HH:mm WIB` di antarmuka, dan direkap mingguan dari Senin `00:00:00.000 WIB` hingga Minggu `23:59:59.999 WIB`.

---

## 🛡️ 3. Kebijakan Keamanan Ekspor Data (CWE-1236)

Setiap nilai string yang diekspor ke format CSV, Excel, atau PDF wajib melalui fungsi pembersih:
```typescript
export function sanitizeFormulaInput(value: unknown): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    return "'" + str;
  }
  return str;
}
```
Karakter pemicu formula eksekusi spreadsheet (`=`, `+`, `-`, `@`, `\t`, `\r`) diprefiks tanda petik tunggal (`'`).
