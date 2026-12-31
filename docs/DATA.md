# Struktur Data & Skema Database (PostgreSQL & MariaDB) - FieldOps IT (v1.5.0)

Dokumen ini menjelaskan model data relasional **tunggal (kanonik) Produk-Only (`v1.5.0`)**, seluruh skema tabel dual-driver (**PostgreSQL 16 Alpine** default Docker & **MariaDB 11.4 LTS** profil opsional) hingga migrasi **`26_drop_legacy_sessions_table.sql`**, penghapusan total tabel **`tipe`**, **`tipe_nilai`**, dan **`request`**, isolasi log aktivitas user (`USER_ACTIVITY_ACTIONS`), startup database bersih (`is_demo = 0`) vs sandbox **`DEMO_MODE` (`is_demo = 1`)**, sistem stok kabel **Roll & Meter (`roll_meter`)** beserta `cable_usage_entries`, log aktivitas integrasi tiket persisten (`ticket_integration_logs`), catatan idempotensi tiket (`ticket_consumptions` & `ticket_idempotency`), **Checklist Tas Kerja Mandiri (`Bag Check`)**, **Izin Fitur Per Akun (`FeatureKey`)**, **Dual WA Gateway**, aturan mutasi stok atomik, penghapusan langsung stok non-SN, pemindahan Box/Kategori, kebijakan **UTC ↔ WIB**, dan proteksi data pada **FieldOps IT (`v1.5.0`)**.

---

## 🗄️ 1. Skema Database Relasional (PostgreSQL 16 Alpine / MariaDB 11.4 LTS)

Penyimpanan sistem menggunakan database relasional **PostgreSQL 16 Alpine** *(default Docker Compose, migrasi diterjemahkan otomatis saat startup)* atau **MariaDB 11.4 LTS** *(profil opsional)* secara on-premises dalam zona waktu **UTC**, terbagi ke dalam beberapa kelompok skema migrasi (`01` s/d `26`):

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
| `phone` | `VARCHAR(32)` | Nomor telepon / WhatsApp staf (wajib untuk akun baru, dinormalisasi ke format angka `62...`, menjadi satu-satunya tujuan pengiriman OTP & notifikasi reset sandi) |
| `password_hash` | `VARCHAR(256)` | Hash PBKDF2 SHA-256 (100.000 iterasi) |
| `salt` | `VARCHAR(64)` | Salt acak 16-byte |
| `status` | `ENUM(...)` | Status akun: `'ACTIVE'`, `'SUSPENDED'`, `'PENDING_APPROVAL'`, `'REJECTED'` |
| `feature_permissions` | `TEXT NULL` | JSON override slider ON/OFF per fitur (`FeatureKey -> boolean`) khusus diatur `developer` *(migrasi `14`)* |
| `created_at`, `updated_at` | `TIMESTAMP` | Waktu pembuatan & pembaruan akun (UTC) |

---

### B. Skema Checklist Inspeksi, Multi-Tas Lapangan, & API Keys (`02_inventory_schema.sql`)

> **Catatan Unifikasi Model Tunggal Produk-Only (`v1.4.0`–`v1.5.0`)**: Tabel awal `categories`, `items`, `transactions` (dari `02_inventory_schema.sql`), serta tabel **`tipe`**, **`tipe_nilai`**, dan **`request`** (dihapus permanen pada migrasi **`19_v140_remove_tipe_variant.sql`**) tidak lagi dipakai dalam operasional **`v1.5.0`**. Seluruh operasional produksi membaca dan menulis **hanya** ke model kanonik aktif (`jenis`, `produk`, `box`, `item`, `stok_jumlah`, `cable_usage_entries`, `transaksi`, `transaksi_detail`, `checklists`, `sesi`, `wa_*`). Pada startup database produksi baru, tidak ada akun bawaan di repositori — buat akun admin pertama melalui `npm run setup:admin` (akun dev lokal mode memori dibaca dari `.local/dev-users.json` yang masuk `.gitignore`); seluruh contoh katalog/box/stok/transaksi kini berada di `DemoDataService` (`is_demo = 1`), dan metadata backup JSON (`BackupService`) mencatat `version: '1.5.0'`.

#### 1. Tabel `checklists` (Pengecekan Isi Tas & Template Multi-Tas Kerja Lapangan)
Tabel `checklists` dikelola melalui menu navbar **`Checklist Tas`** (`ChecklistView.tsx`) dengan dua jenis rekaman via kolom `inspection_type`:
- **`KEBERANGKATAN` / `KEPULANGAN` / `TOOLKIT_CHECK`**: Catatan riwayat pengecekan kelengkapan isi tas teknisi (`LENGKAP` / `KETINGGALAN` / `RUSAK`) via `GET/POST /api/checklists` tanpa memotong atau mereservasi stok gudang.
- **`BAG_TEMPLATE`**: Definisi paket **Multi-Tas Kerja Kantor** yang dikelola oleh `BagService` (`GET/POST/PUT/DELETE /api/checklists/bags`) sebagai daftar acuan isi tas kerja teknisi.

| Nama Kolom | Tipe Data | Deskripsi |
| :--- | :--- | :--- |
| `id` | `VARCHAR(36)` | Primary Key (`chk-...` atau `bag-...`) |
| `technician_id`, `technician_name` | `VARCHAR(36)` / `VARCHAR(128)` | ID & nama pembuat inspeksi atau pembuat tas kerja |
| `inspection_type` | `VARCHAR(64)` | `'TOOLKIT_CHECK'` (inspeksi) atau `'BAG_TEMPLATE'` (definisi tas kerja kantor) |
| `vehicle_or_kit_name` | `VARCHAR(128)` | Nama tas kerja / kit perlengkapan (unik pada `BAG_TEMPLATE`) |
| `notes` | `TEXT` | Keterangan tambahan tas / catatan inspeksi |
| `items_json` | `JSON` | Daftar alat/barang (`produk_id`, `nama_produk`, `kategori_barang`, `tipe_stok`, `mode_stok`, `jumlah`, `kode_id`, `catatan`) |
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

**Kunci Pengaturan Aktif (`pengaturan`, diperbarui di migrasi `22_v142_session_hardening.sql`)**:
- `ACCESS_TOKEN_TTL_DETIK = '900'` *(15 menit)*
- `IDLE_TIMEOUT_MENIT = '360'` *(6 jam)*
- `ABSOLUTE_TIMEOUT_JAM = '12'` *(12 jam)*
- `MAX_SESI_PER_AKUN = '2'` *(maksimal 2 perangkat aktif per akun: HP & laptop)*
- `REAUTH_MENIT = '15'`, `RETENSI_SAMPAH_HARI = '14'`, `CONFIRMATION_TOKEN_TTL_DETIK = '120'`
- `CONFIRMATION_TIERS`: Pemetaan JSON Tier 0–3 (`delete_kind`, `delete_attribute`, `delete_product`, `delete_box`, `delete_item`, `delete_stok_jumlah`, `cable_adjust_roll`, `cable_bulk_adjust`, `bulk_stock_out`, `bulk_stock_in`, `change_id_rule`, dsb.) *(dibersihkan dari `request_approve`, `request_reject`, & `delete_type` di migrasi `19`)*
- `SN_PATTERNS`: Array JSON `SNPatternRecord[]` untuk manajemen aturan regex & normalisasi `SCAN_SN` via `/api/sn-patterns`.
- `REPORT_APPROVAL_CONFIG`: JSON konfigurasi Kop Surat (`companyName`, `divisionName`, `companyAddress`) dan 3 penandatangan **Lembar Pengesahan** (`signers` dengan `roleLabel`, `name`, `title`, dan opsi `useCurrentUser`) yang dikelola via `/api/reports/approval-config`.

#### 3. Tabel `transaksi` & `transaksi_detail` (Append-Only Ledger Kanonik Format `AKT-YYYYMMDD-NNNN`)
Mencatat seluruh mutasi dan aktivitas audit secara append-only (`04`, `12_unify_single_model_and_wib.sql`, & `17_v1310_cable_roll_meter.sql`) dengan penyimpanan waktu UTC penuh.

| Nama Kolom | Tipe Data | Deskripsi |
| :--- | :--- | :--- |
| `id` | `VARCHAR(36)` | Primary Key transaksi |
| `id_aktivitas` | `VARCHAR(32)` | ID Aktivitas unik harian berbasis kalender WIB (`AKT-YYYYMMDD-NNNN`) |
| `aksi` | `VARCHAR(64)` | Jenis aksi barang/operasional (`tambah_item`, `barang_keluar`, `kabel_masuk`, `kabel_keluar`, `koreksi_roll_kabel`, `koreksi_kabel_batch`, `resolusi_defisit_kabel`, `impor_katalog`, `cek_isi_tas`, `buat_tas_kerja`, `ubah_tas_kerja`, `hapus_tas_kerja`, `koreksi_transaksi`, dsb.) maupun aksi user terisolasi (`USER_ACTIVITY_ACTIONS`: `login`, `logout`, `cabut_sesi_otomatis`, `deteksi_token_reuse`, `cabut_seluruh_sesi_admin`, `buat_akun`, `setujui_akun`, `tolak_akun`, `ubah_status_akun`, `ubah_akses_fitur`, `reset_sandi`, `ubah_nomor_wa`, `hapus_akun` yang disaring keluar dari `/api/activities` & `/api/reports/weekly` dan dibaca via `/api/auth/user-logs`) |
| `pelaku_id` | `VARCHAR(36)` | Referensi pelaku utama |
| `actor_id` / `actor_nama` | `VARCHAR(36)` / `VARCHAR(160)` | Pelaku lapangan sebenarnya yang menerima/menjalankan mutasi |
| `recorded_by_id` / `recorded_by_nama` | `VARCHAR(36)` / `VARCHAR(160)` | Petugas yang mencatat transaksi di sistem |
| `is_on_behalf` / `on_behalf_reason` | `TINYINT(1)` / `TEXT NULL` | Penanda pencatatan atas nama pengguna lain dan alasannya (min. 3 karakter) |
| `occurred_at` / `recorded_at` | `DATETIME(3) NULL` | Waktu kejadian aktual (UTC) vs waktu pencatatan sistem (UTC) |
| `correction_of_id` | `VARCHAR(64) NULL` | Referensi ke transaksi asal jika entri merupakan koreksi audit append-only |
| `penyetuju_id` / `request_id` | `VARCHAR(36) NULL` | ID penyetuju dan kolom kompatibilitas historis `request_id` *(NULL sejak v1.3.5)* |
| `reference_type` / `reference_number` | `VARCHAR(64)` / `VARCHAR(120)` | Kategori & nomor referensi mutasi / tiket eksternal / tas |
| `recipient_destination` | `VARCHAR(255) NULL` | Tujuan / teknisi / nama atau ID pelanggan / box |
| `qty_total` / `tipe_mutasi` | `INT` / `VARCHAR(16)` | Total kuantitas & jenis mutasi (`MASUK`, `KELUAR`, `TRANSFER`, `SYSTEM`) |
| `box_asal` / `box_tujuan` | `VARCHAR(32) NULL` | Kode box penyimpanan asal & tujuan |
| `catatan` | `TEXT NULL` | Keterangan pekerjaan / tiket / pemasangan pelanggan |
| `source` / `external_ref` | `VARCHAR(32)` / `VARCHAR(128) NULL` | Sumber mutasi kabel (`MANUAL`, `TICKET`) & nomor tiket eksternal |
| `cable_produk_id` / `on_behalf_of_user_id` | `INT UNSIGNED NULL` / `VARCHAR(36) NULL` | ID produk kabel `roll_meter` *(menggantikan `cable_tipe_id` pada migrasi `19`)* & ID pengguna lapangan penerima pemakaian kabel |
| `tx_status` / `active_ticket_key` | `VARCHAR(24)` / `VARCHAR(190) NULL` | Status transaksi (`'AKTIF'` \| `'DIBATALKAN'`) & kunci unik anti-duplikat `(external_ref + cable_produk_id)` selama `AKTIF` |
| `stok_minus` / `deficit_meters` / `requested_meters` | `TINYINT(1)` / `DECIMAL(12,2)` | Penanda & selisih defisit meter saat pemakaian melebihi stok roll aktif serta total meter diminta *(migrasi `17`)* |
| `waktu` | `TIMESTAMP` | Timestamp kompatibilitas (selaras `occurred_at` UTC) |

*(Catatan `transaksi_detail`: kolom `produk_id INT UNSIGNED NULL` menggantikan `tipe_id` pada migrasi `19` agar seluruh rincian mutasi langsung merujuk ke `produk(id)`).*

#### 4. Tabel `sampah_hapus` (Retensi 14 Hari)
Menyimpan snapshot data terhapus permanen (`jenis_objek`: `'item'`, `'stok_jumlah'`, `'produk'`, `'jenis'`, `'box'`, `'akun'`) beserta `snapshot` JSON, `dihapus_oleh`, `aktivitas_id`, `purge_setelah` (+14 hari), dan `status` (`'menunggu'`, `'dipulihkan'`, `'dibersihkan'`).

#### 5. Tabel `token_konfirmasi` (Konfirmasi Sensitif Bertingkat)
Menyimpan token verifikasi sekali pakai (*single-use*, TTL 120 detik) berisi `token_hash`, `user_id`, `action_type`, `target_id`, `tier` (`2` atau `3`), `expires_at`, dan `used_at`.

---

### D. Skema Katalog Produk-Only (`05_v2_catalog_schema.sql`, `08`, `12`, `19_v140_remove_tipe_variant.sql`)

Hierarki kanonik `v1.5.0`: **`jenis` (Kategori)** → **`produk` (SKU + Aturan ID + Mode Stok)** → **`item` / `stok_jumlah`**. *(Tabel `tipe`, `tipe_nilai`, & `request` telah dihapus permanen melalui migrasi `19`).*

1. **`jenis`** *(Kategori Katalog)*: `id`, `nama`, `sumber_id_bawaan` (`scan_sn`, `otomatis`, `manual`, `tanpa_id`), `prefix_id_bawaan`, `aktif`, `is_demo`, `dibuat_pada`. Dapat diubah via `PUT /api/catalog/jenis/:id` dan dihapus ke Kotak Sampah via `DELETE /api/catalog/jenis/:id` dengan pilihan `mode: 'move_products'` (memindahkan produk aktif ke kategori tujuan) atau `mode: 'cascade'` (ditolak bila masih terdapat stok aktif/dipesan/rusak).
2. **`atribut` & `atribut_opsi`**: Dipertahankan opsional pada metadata kategori (`GET/POST/PUT/DELETE /api/catalog/attributes`), tanpa lapisan tabel `tipe`/`tipe_nilai`.
3. **`produk`** *(Entitas SKU Tunggal dengan Ringkasan 3 Kondisi)*:

| Nama Kolom | Tipe Data | Deskripsi |
| :--- | :--- | :--- |
| `id` | `INT UNSIGNED AUTO_INCREMENT` | Primary Key unik produk (alias SKU fallback `PROD-<id>`) |
| `jenis_id` | `INT UNSIGNED` | Foreign Key ke `jenis(id)` (dapat dipindahkan antar kategori via `POST /api/catalog/products/move`) |
| `nama` | `VARCHAR(120)` | Nama produk (unik per kategori aktif) |
| `kategori` | `VARCHAR(32)` | Kategori perputaran: `'fast_moving'` atau `'recycle'` |
| `kategori_barang` | `VARCHAR(40)` | Klasifikasi fungsi: `'Alat'` atau `'Barang Habis Pakai'` |
| `tipe_stok` | `VARCHAR(40)` | Satuan stok (`'unit'`, `'roll'`, `'meter'`, `'pcs'`, `'box'`, `'set'`, dsb.) |
| `sumber_id` | `VARCHAR(32)` | Sumber identitas barang: `'scan_sn'`, `'otomatis'`, `'manual'`, `'tanpa_id'` *(dipindahkan dari `tipe` pada migrasi `19`)* |
| `mode_stok` | `VARCHAR(24)` | Mode pelacakan stok: `'per_id'`, `'jumlah'`, atau `'roll_meter'` *(migrasi `19`)* |
| `prefix_id`, `pola_id` | `VARCHAR(40)` / `VARCHAR(255)` | Prefix ID/SKU (`prefix_id`) & pola Regex validasi `SCAN_SN` per produk *(migrasi `19`)* |
| `roll_length_default` | `DECIMAL(10,2) NULL` | Panjang bawaan per roll baru (meter) untuk mode `roll_meter` *(migrasi `19`)* |
| `id_dikunci` | `TINYINT(1)` | `1` jika produk sudah memiliki transaksi/stok sehingga perubahan aturan ID memerlukan konfirmasi Tier-3 `change_id_rule` *(migrasi `19`)* |
| `catatan`, `aktif`, `is_demo`, `dibuat_oleh`, `dibuat_pada` | Metadata produk, penanda sandbox `is_demo`, & status soft-delete (`aktif = 0`) |

> **Ringkasan 3 Kondisi Produk (`CatalogService.computeProdukStockSummary`)**: Setiap produk menyajikan `stok_total` (seluruh unit/roll aktif + dipesan + rusak), **`stok_baru_normal`** (khusus kondisi **`Baru`** + **`Baik`**; mengecualikan *Perlu Perbaikan* dan *Rusak*), dan **`stok_rusak`** (khusus kondisi **`Rusak`**). Untuk produk `roll_meter`, `stok_tersedia` menghitung jumlah **Roll Aktif (`UTUH + TERBUKA`)** non-rusak.

---

### E. Skema Box, Item Fisik, Roll Kabel, & Stok Jumlah (`06_v2_stock_schema.sql`, `08`, `12`, `17`, `19`)

1. **`box`**: `id`, `kode` (misal `BOX-A-01`), `keterangan`, `aktif`, `is_demo`, `dibuat_pada`. Penghapusan (`DELETE /api/boxes/:id`) ditolak jika masih berisi stok aktif/dipesan.
2. **`item`** (Unit Fisik Ber-ID & Roll Kabel): `id`, `kode_id` (unik global), **`produk_id`** (`INT UNSIGNED`, menggantikan `tipe_id` di migrasi `19`), `box_id`, `status` (`'aktif'`, `'dipesan'`, `'keluar'`), `kondisi` (`'Baru'`, `'Baik'`, `'Perlu Perbaikan'`, `'Rusak'`), `catatan_kondisi`, `is_demo`, `dibuat_pada` (UTC), serta kolom roll kabel: `length_initial`, `length_remaining`, `roll_status` (`'UTUH'` \| `'TERBUKA'` \| `'HABIS'`), `opened_at`. Pengeluaran roll utuh (`POST /api/stock/cable/out-rolls`) hanya mengizinkan roll `UTUH`; roll `TERBUKA` wajib keluar via Meter FIFO.
3. **`cable_usage_entries`** *(migrasi `17`)*: `id`, `transaction_id`, `item_id` (FK ke roll `item.id`), `meters` (`DECIMAL(10,2)`), `is_demo`, `created_at` (UTC) — menyimpan jejak persis roll mana saja yang terpotong agar `revertCableUsage` dan `/api/tickets/refund` memulihkan meter ke roll asal secara akurat.
4. **`stok_jumlah`** (Mode `tanpa_id`): Composite PK **`(produk_id, box_id)`** *(menggantikan `(tipe_id, box_id)` di migrasi `19`)*, `jumlah`, `reserved_qty`, `is_demo`. Mendukung hapus langsung parsial/penuh/massal (`DELETE /api/stock/quantity` & `/quantity/bulk`) dan pemindahan antar Box dan/atau Produk `jumlah` (`POST /api/stock/move`).

---

### F. Penghapusan Tabel Historis `request`, `tipe`, & `tipe_nilai` (`19_v140_remove_tipe_variant.sql`)

> **Status Skema (`v1.4.0`–`v1.5.0`)**: Migrasi `19_v140_remove_tipe_variant.sql` secara atomik memindahkan aturan ID dan referensi stok/transaksi/tiket dari `tipe_id` ke **`produk_id`** (termasuk membuat produk baru otomatis bagi baris yang sebelumnya memiliki lebih dari 1 varian tipe aktif agar zero data loss pada DB eksisting), lalu **menghapus permanen tabel `tipe_nilai`, `tipe`, dan `request`**. Metadata ekspor `BackupService` pada rilis **`v1.5.0`** mencantumkan `version: '1.5.0'` dengan menjaga paritas model Produk-Only.

---

### G. Skema WA Alert Otomatis, Dual Gateway, & Ambang Berjenjang (`09_v125_paket6_wa_alert.sql`, `13`, `14`, `19`)

1. **`wa_config`**: Pengaturan utama WhatsApp Gateway (`id = 'main'`, `is_enabled`, `cooldown_minutes` default `15`, `last_sent_at`, `active_hours_start/end`, toggle alert `out_of_stock` / `low_stock` / `early_warning`, `global_low_stock_threshold`, `global_early_warning_threshold`, `recipients_json`, `recipient_slots_json`, `api_url`, `api_token`, `gateways_json`, `gateway_mode`). Pada startup database bersih pertama kali, `wa_config` diinisialisasi tanpa token/nomor hardcoded (kredensial diisi via `.env` atau UI/CLI).
2. **`wa_thresholds`**: Konfigurasi ambang berjenjang per **`produk_id`** (`level = 'produk'`, `produk_id` UNIQUE KEY `uq_wa_threshold_produk`, `low_stock_threshold`, `early_warning_threshold`, `is_watchlist`). Resolusi prioritas: **Produk > Global**. Untuk produk kabel `roll_meter`, nilai ambang dievaluasi berdasarkan **jumlah Roll aktif (`UTUH + TERBUKA`)** dan pesan WA menampilkan jumlah roll beserta **Total meter tersisa**.
3. **`wa_alert_status`**: Status anti-duplikat per target (`target_type`: `'item'` | `'produk'`, `target_id`).
4. **`wa_delivery_logs`**: Riwayat pengiriman alert (`id`, `sent_at`, `trigger_type`, `recipients`, `message_snippet`, `summary_counts`, `fonnte_status`, `fonnte_response`, `operator_id`).

---

### H. Skema Isolasi Data Demo & Sandbox Eksklusif (`18_v1315_demo_mode_isolation.sql`, `20_v142_demo_mode_sandbox_complete.sql`, & `DemoDataService`)

Migrasi `18_v1315_demo_mode_isolation.sql` dan `20_v142_demo_mode_sandbox_complete.sql` menambahkan kolom terindeks **`is_demo TINYINT(1) NOT NULL DEFAULT 0`** pada **14 tabel operasional, checklist, sampah, & integrasi aktif**: `jenis`, `produk`, `box`, `item`, `stok_jumlah`, `transaksi`, `transaksi_detail`, `cable_usage_entries`, `checklists`, `sampah_hapus`, `api_keys`, `ticket_consumptions`, `ticket_idempotency`, dan `ticket_integration_logs`.
- **Startup Database Bersih (`is_demo = 0`, Bawaan `DEMO_MODE=false`)**: Saat server dijalankan pada database kosong, `initDatabase()` hanya mengisi tabel pengaturan sistem (`pengaturan`, `wa_config`) tanpa akun seed di repositori (akun dev lokal mode memori berada di `.local/dev-users.json` yang masuk `.gitignore`; produksi membuat akun admin lewat `npm run setup:admin`). Tidak ada barang, kategori, box, maupun transaksi bawaan di mode produksi.
- **Sandbox Eksklusif (`DEMO_MODE=true`) via Saklar ON/OFF Developer (`Settings -> System Check`)**: Saat Developer mengaktifkan saklar Mode Demo (`POST /api/setup/demo-mode` dengan `enabled: true`), server otomatis memanggil `DemoDataService.seedDemoData()` bila belum ada data demo (`is_demo = 1`). Selama aktif, **hanya** data demo (`is_demo = 1`) yang ditampilkan dan dapat diubah; seluruh data asli (`is_demo = 0`) disembunyikan & diblokir dari mutasi, dan seluruh entitas/mutasi baru otomatis dicap `is_demo = 1`.
- **Nonaktif (`DEMO_MODE=false`) & Pembersihan Selektif (`npm run demo:clean`)**: Mematikan saklar Mode Demo langsung menyembunyikan seluruh data dan perubahan selama Mode Demo aktif (`is_demo = 1`) dan mengembalikan tampilan ke data nyata (`is_demo = 0`) tanpa menghapus data produksi. Sisa data demo (`is_demo = 1`) tetap dapat dihapus bersih kapan saja lewat `npm run demo:clean` (`--dry-run` / `--allow-production`).

### I. Paritas Provider & Normalisasi Integrasi (`21_v142_integration_pg_parity.sql`)

Migrasi `21_v142_integration_pg_parity.sql` menstandarkan nilai lintas MariaDB dan PostgreSQL agar pembacaan stok standar maupun kabel `roll_meter` berjalan identik:
- Menormalkan kolom `produk.mode_stok` (`'per_id'`, `'jumlah'`, `'roll_meter'`), `produk.sumber_id`, serta flag `aktif = 1`.
- Membersihkan `item.roll_status = ''` menjadi `NULL` dan menormalkan `item.status` huruf kecil agar unit standar tidak terlewat dari kueri box/SN integrasi maupun konsumsi tiket.
- Menambahkan indeks komposit `idx_produk_aktif_mode_stok (aktif, mode_stok)` dan memperluas peta `TABLE_CONFLICT_KEYS` di `postgresCompat.ts` untuk `ticket_consumptions`, `ticket_idempotency`, dan `ticket_integration_logs`.

### J. Tabel `password_reset_otps` & Penyederhanaan Mode SN (`24_v151_simplify_sn_modes.sql`, `25_password_reset_otp.sql`)

Kedua berkas terdaftar di `MIGRATION_FILES` (`backend/src/db/migrator.ts`) dan dijalankan otomatis secara idempoten saat server start/restart pada MariaDB maupun PostgreSQL (dicatat di `_schema_migrations`).

- **`24_v151_simplify_sn_modes.sql`**: Menyederhanakan mode stok non-kabel menjadi **`Scan SN` (`scan_sn`)** dan **`Auto Generate SN` (`otomatis`)** sementara kabel **`roll_meter`** tetap dipertahankan.
- **`25_password_reset_otp.sql`** — Tabel **`password_reset_otps`** (paritas MariaDB, PostgreSQL `TABLE_CONFLICT_KEYS`, dan `memoryStore` / `authMemory.ts`):

| Nama Kolom | Tipe Data | Deskripsi |
| :--- | :--- | :--- |
| `id` | `VARCHAR(64)` | Primary Key (`otp-<uuid>`) |
| `user_id` | `VARCHAR(36)` | ID akun tujuan (relasi ke `users.id`) |
| `kode_hash` | `VARCHAR(128)` | Hash PBKDF2 SHA-256 (100.000 iterasi) dari kode OTP 6 digit |
| `kode_salt` | `VARCHAR(64)` | Salt acak 16-byte unik per kode OTP |
| `salah_percobaan` | `INT` | Penghitung kesalahan verifikasi (hangus otomatis pada angka `5`) |
| `dibuat_pada` | `TIMESTAMP` | Waktu pembuatan (UTC) — dasar hitung cooldown 60 detik, batas 3/jam, & 7/24 jam |
| `kedaluwarsa_pada` | `TIMESTAMP` | Batas masa berlaku (`dibuat_pada + 5 menit`, UTC) |
| `dibatalkan_pada` | `TIMESTAMP NULL` | Terisi bila dibatalkan oleh kode baru, kedaluwarsa, atau terkunci 5 salah |
| `digunakan_pada` | `TIMESTAMP NULL` | Terisi atomik saat kode berhasil dipakai (sekali pakai & dasar hitung batas 3 ganti sandi/24 jam) |
| `request_ip` | `VARCHAR(45) NULL` | Alamat IP peminta untuk keperluan audit ringan |

- **Indeks**: `idx_pwd_otp_user_dibuat (user_id, dibuat_pada)`, `idx_pwd_otp_user_digunakan (user_id, digunakan_pada)`, dan `idx_pwd_otp_aktif (user_id, dibatalkan_pada, digunakan_pada, kedaluwarsa_pada)`.

### K. Penghapusan Tabel Sesi Lama `sessions` (`26_drop_legacy_sessions_table.sql`)

Migrasi `26_drop_legacy_sessions_table.sql` menghapus tabel warisan **`sessions`** (`DROP TABLE IF EXISTS sessions;`) karena seluruh manajemen sesi login, rotasi *refresh token*, pengikat perangkat, dan pencabutan sesi kini hanya menggunakan tabel kanonik **`sesi`** melalui `SessionService`. Sesi aktif pengguna di tabel `sesi` tidak terpengaruh oleh migrasi ini.

### L. Constraint Anti Stok Minus (`27_stock_non_negative_constraints.sql`)

Migrasi `27_stock_non_negative_constraints.sql` menambahkan constraint `CHECK` pada tabel **`stok_jumlah`**:
- `chk_stok_jumlah_non_negative`: `CHECK (jumlah >= 0)`
- `chk_stok_reserved_non_negative`: `CHECK (reserved_qty >= 0)`

Constraint ini menjadi jaring pengaman di level database bagi **PostgreSQL 16** (karena atribut `UNSIGNED` pada kolom `INT` dihapus saat translasi migrasi MariaDB → PostgreSQL) sekaligus memperkuat integritas pada **MariaDB 11.4**.

---

## 📐 2. Aturan Mutasi Stok Atomik & Kebijakan Zona Waktu (UTC ↔ WIB)

1. **Mutasi Barang Masuk (`IN`)**:
   $$\text{Stok Tersedia Baru} = \text{Stok Lama} + \text{Jumlah Masuk}$$
2. **Mutasi Barang Keluar (`OUT`), Pemindahan, & Penghapusan**:
   $$\text{Stok Tersedia} = \text{Total Fisik Non-Rusak} - \text{Reservasi (`dipesan` / `reserved_qty`)}$$
   - **Invarian Validasi & Anti Race Condition**: Seluruh jalur mutasi di `stockService.ts` (`barangKeluarSingle`, `barangKeluarBulk`, `pindahBox`, `pindahUnit`, `deleteStokJumlah`, `deleteStokJumlahBulk`), `cableStockService.ts`, dan `ticketIntegration/consumeService.ts` memakai transaksi atomik dengan *row-level lock* (`FOR UPDATE` / `FOR UPDATE OF i`), pembaruan bersyarat (`AND status = 'aktif'` / `AND (jumlah - COALESCE(reserved_qty, 0)) >= ?`), serta verifikasi `affectedRows === 1`. Item berstatus `keluar`, berkondisi `Rusak`, atau sedang `dipesan` (tanpa kecocokan `request_id`) ditolak secara atomik; untuk `TANPA_ID`, $\text{Jumlah Keluar} \le \text{Stok Tersedia}$.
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
