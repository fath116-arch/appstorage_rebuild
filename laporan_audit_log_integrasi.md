# Laporan Pemeriksaan Sistem Log & Integrasi API (FieldOps IT)

> **Status**: Pemeriksaan awal selesai — **belum ada kode aplikasi yang diubah**.  
> **Acuan**: `public/assets/aistudio/LOG_UPGRADE_GUIDE_b99cb3a5.md`  
> **Tanggal pemeriksaan**: 2026-12-22

---

## 1. Di Mana Log Ditulis dan Disimpan

### A. Log Integrasi Tiket & API Eksternal (Target Perluasan)
- **Tabel database**: `ticket_integration_logs`
  - Skema awal: `backend/src/db/migrations/15_v1210_ticket_integration_logs.sql`
  - Kolom isolasi demo (`is_demo`): `backend/src/db/migrations/18_v1315_demo_mode_isolation.sql`
  - Pemetaan PostgreSQL: `backend/src/db/postgresCompat.ts`
- **Fallback memori lokal**: `memoryStore.ticket_integration_logs` (`backend/src/db/memoryStore.ts` & `backend/src/db/memoryHandlers/legacyMemory.ts`)
  - Dibatasi maksimal **5.000 baris** di memori.
  - **Belum ada** pembersihan otomatis berdasarkan retensi **14 hari** maupun batas ukuran di MariaDB/PostgreSQL.
- **Dua helper penulis terpisah ke tabel yang sama** (saat ini keduanya non-blocking dengan `catch {}` yang menelan error):
  1. `recordTicketIntegrationLog()` di `backend/src/routes/ticketIntegration.ts` (baris 236–265)
  2. `logIntegrationEvent()` di `backend/src/routes/cableTicketIntegration.ts` (baris 235–276)

### B. Sistem Log Lain yang Sudah Ada (Tetap Dipertahankan)
- **`activity_logs`**: mencatat log aktivitas akun/sesi (login, logout, sesi, manajemen akun) dan histori mutasi barang (`aktivitas`). Diakses via `GET /api/auth/user-logs`, `GET /api/auth/activity-logs`, dan `GET /api/activities`.
- **`console.log` / `console.error`**: di `backend/src/server.ts` hanya mencatat startup server dan fatal startup error.

### C. Yang Belum Ada di Server
- Belum ada middleware pencatat setiap request HTTP (`requestId`, durasi, method, path, query, status, info klien).
- Belum ada header respons `X-Request-Id`.
- Belum ada pencatat khusus untuk route `/api/*` tidak ditemukan (`404`), body JSON rusak (`400`), maupun global error handler (`500`).
- Belum ada dukungan pengaturan `LOG_DEBUG=true`.

---

## 2. Apa yang Dicatat Saat Ini

### Kolom `ticket_integration_logs` Saat Ini
| Kolom | Keterangan |
|---|---|
| `id` | ID log (`tlog-<timestamp>-<hex>`) |
| `event_type` | Jenis event (`STOCK_READ`, `AUTH_FAILED`, `RATE_LIMITED`, dsb.) |
| `source` | `WEBHOOK` / `SIMULATOR` / `ADMIN_UI` |
| `http_status` | Kode status HTTP |
| `ticket_id`, `ticket_title` | Referensi tiket bila ada |
| `system_name`, `technician_name` | Sistem pengirim & nama teknisi |
| `api_key_id`, `api_key_name` | Identitas API Key (tanpa menyimpan key asli) |
| `actor_name` | Pelaku aksi dari UI/simulator |
| `activity_id` | Tautan ID transaksi inventori (`AKT-...`) |
| `items_json` | Daftar item mutasi (JSON string) |
| `message` | Pesan ringkas (maks. 1.000 karakter) |
| `is_demo` | Penanda partisi data demo |
| `created_at` | Waktu pembuatan (UTC di server) |

### Celah Pencatatan Saat Ini
- **Sudah tercatat**: `STOCK_READ` (`200`), `AUTH_FAILED` / `RATE_LIMITED` pada endpoint integrasi, mutasi `consume` / `refund` / `pemakaian-kabel`, `simulate`, dan perubahan API Key.
- **Belum tercatat**:
  - `requestId`, level log (`INFO` / `WARN` / `ERROR`), `method`, `path`, `query` (termasuk parameter tidak dikenali), info klien, durasi (`ms`), sumber data (`mariadb` / `postgres` / `memory`).
  - Filter efektif setelah diproses, hitungan data per tahap (`LOG_DEBUG=true`), jumlah data & nama field yang dikirim, serta alasan jika hasil pencarian kosong.
  - Penolakan dari `verifyCookieOrigin`, `requireAuth`, `requireRole`, `requireFeature`, dan `requireConfirmation` di `backend/src/middleware/authMiddleware.ts`.
  - Route `/api/*` yang tidak ditemukan (`404`), JSON rusak (`400`), kegagalan koneksi DB, dan error tak tertangani (`500` beserta pesan & stack trace).

---

## 3. Endpoint Pencarian & Pembacaan Data

### A. Integrasi Eksternal (Autentikasi API Key)
| Method & Path | File | Service / Sumber |
|---|---|---|
| `GET /api/tickets/stock` | `backend/src/routes/ticketIntegration.ts` | `queryExternalIntegrationStock()` (`ticketInventoryService.ts`) |
| `GET /api/integrasi/ticket/stock` | `backend/src/routes/cableTicketIntegration.ts` | `queryExternalIntegrationStock()` (`ticketInventoryService.ts`) |
| `GET /api/integrasi/ticket/barang` | `backend/src/routes/cableTicketIntegration.ts` | `queryExternalIntegrationStock()` (`ticketInventoryService.ts`) |
| `GET /api/integrasi/ticket/produk` | `backend/src/routes/cableTicketIntegration.ts` | `queryExternalIntegrationStock()` (`ticketInventoryService.ts`) |
| `GET /api/integrasi/ticket/jenis-kabel` | `backend/src/routes/cableTicketIntegration.ts` | `listActiveCableProduks()` atau `queryExternalIntegrationStock()` (bila `?include_all=true` / `?mode_stok=...`) |

### B. Endpoint Internal (Autentikasi Sesi Login)
- **Stok & Item**: `GET /api/stock/search`, `GET /api/stock/check-id/:kode_id`, `GET /api/stock/products/:id/items`, `GET /api/stock/cable/products/:produkId/rolls`, `GET /api/stock/cable/rolls/:itemId`, `GET /api/stock/cable/alerts/deficit`
- **Katalog**: `GET /api/catalog/jenis`, `GET /api/catalog/jenis/:id`, `GET /api/catalog/jenis/:id/attributes`, `GET /api/catalog/products`, `GET /api/catalog/products/:id`, `GET /api/catalog/labels`
- **Aktivitas & Laporan**: `GET /api/activities`, `GET /api/activities/:id/details`, `GET /api/reports/weekly`, `GET /api/reports/export/csv`
- **Integrasi & Audit**: `GET /api/tickets/keys`, `GET /api/tickets/logs`, `GET /api/auth/user-logs`, `GET /api/auth/activity-logs`, `GET /api/auth/actors`, `GET /api/auth/users`, `GET /api/whatsapp/logs`

---

## 4. Sumber Data Aktif

Dikelola terpusat di `backend/src/db/database.ts` melalui `executeQuery()` dan dapat dibaca lewat `getDbRuntimeStatus()` (`activeDriver`):
1. **`mariadb`**: MariaDB pool (`isSqlDbActive = true`)
2. **`postgres`**: PostgreSQL pool (`isSqlDbActive = true`, diterjemahkan via `translateRuntimeSqlToPg`)
3. **`memory`**: Fallback in-memory (`memoryStore`, aktif bila SQL tidak terkonfigurasi atau gagal terhubung)

---

## 5. Temuan Bug & Catatan Keamanan (Tidak Diubah Tanpa Persetujuan)

1. **Perbedaan aturan akses `GET /api/tickets/logs`**:
   - Saat ini dijaga `requireFeature('integration_tickets')`.
   - Di `backend/src/utils/permissions.ts` (baris 150–155), `defaultRoles` untuk `integration_tickets` **hanya `['developer']`**, sehingga `admin` secara default tidak bisa melihat log kecuali fitur tersebut diaktifkan manual oleh developer.
   - Panduan meminta log hanya dapat dilihat oleh **`admin` dan `developer`**, dicek di backend.
2. **Parameter `tracking` / `mode_stok` salah ketik diam-diam diabaikan**:
   - `parseExternalModeFilter()` di `backend/src/services/ticketInventoryService.ts` (baris 103–128) mengembalikan `null` saat nilai tidak dikenali (mis. `?tracking=foobar`), sehingga server diam-diam mengembalikan **seluruh** data seolah tanpa filter.
3. **Parameter `jenisId` non-numerik diam-diam diabaikan**:
   - Mis. `?jenisId=abc` menghasilkan `NaN` lalu diubah menjadi `undefined` tanpa peringatan.
4. **Error `catch` (`500` / DB mati) pada route baca integrasi tidak dicatat ke log**:
   - `GET /api/tickets/stock`, `GET /api/integrasi/ticket/stock` (`/barang`, `/produk`), dan `GET /api/integrasi/ticket/jenis-kabel` langsung mengirim respons HTTP 500 di blok `catch` tanpa memanggil helper log.
5. **`GET /api/integrasi/ticket/jenis-kabel` tanpa `include_all=true` tidak memfilter `search` / `sku`**:
   - Jika klien mengirim `?search=...` tanpa `include_all=true` atau `mode_stok=...`, query diproses lewat `listActiveCableProduks()` yang mengabaikan parameter pencarian.
6. **Tidak ada retensi otomatis di database SQL**:
   - `ticket_integration_logs` hanya dipangkas di mode memori (maks. 5.000 baris), belum ada penghapusan otomatis > 14 hari atau batas ukuran di MariaDB/PostgreSQL.

---

## 6. Tampilan Log yang Sudah Ada

Sudah tersedia di **`frontend/src/components/TicketIntegrationHub.tsx`** → tab **`Activity Logs`**:
- **Filter yang sudah ada**:
  - Pencarian teks (`logSearch`)
  - Sumber (`ALL` / `WEBHOOK` / `SIMULATOR` / `ADMIN_UI`)
  - Status (`all` / `success` 2xx / `failed` 4xx–5xx)
  - Batch tampil (`10` / `25` / `50` / `100` per halaman) & pagination
- **Belum ada**:
  - Filter **`level`** (`INFO` / `WARN` / `ERROR`)
  - Filter **`path`**
  - Filter **tanggal** (`dateFrom` / `dateTo`)
  - Filter **`requestId`**
  - Tampilan **detail per request**
  - Tombol **Ekspor JSON**

---

## 7. Rencana Perluasan (Menunggu Persetujuan)

1. **Perluas satu sistem log (`ticket_integration_logs`)**:
   - Tambahkan migrasi idempoten baru (mis. `23_v142_integration_log_upgrade.sql`) dengan kolom opsional: `request_id`, `level`, `method`, `path`, `query_json`, `client_info`, `duration_ms`, `data_source`, `empty_reason`, `debug_json`, `error_stack`.
   - Jaga paritas penuh pada `backend/src/db/memoryHandlers/legacyMemory.ts` dan `backend/src/db/postgresCompat.ts`.
2. **Satukan helper penulis log & tambah keamanan + retensi**:
   - Gabungkan `recordTicketIntegrationLog()` dan `logIntegrationEvent()` ke satu layanan/helper terpusat.
   - Samarkan token, API key, cookie, dan password; jangan pernah mencatat body login.
   - Gagal menulis log tidak boleh menggagalkan request.
   - Tambahkan pembersihan otomatis log lebih dari **14 hari** beserta batas jumlah baris/ukuran.
3. **Middleware `X-Request-Id`, request logger, 404, JSON rusak, dan error handler global**:
   - Pasang di `backend/src/server.ts` (semua route `/api/*`, termasuk penolakan 401/403 dari `authMiddleware.ts`, route tidak ditemukan `404`, JSON rusak `400`, serta error DB / tak tertangani `500` lengkap dengan `requestId` & stack).
4. **Instrumentasi pencarian & pembacaan data**:
   - Lacak parameter yang diterima (termasuk yang tidak dikenali sebagai `WARN`), filter efektif, sumber data (`mariadb`/`postgres`/`memory`), jumlah data & nama field yang dikirim, serta alasan hasil kosong.
   - Hitungan per tahap & detail query hanya aktif bila `LOG_DEBUG=true`.
   - **URL, parameter, format respons, dan logika bisnis tidak diubah.**
5. **Perluas backend `GET /api/tickets/logs` & akses role**:
   - Tambahkan dukungan filter `level`, `path`, `dateFrom`, `dateTo`, dan `requestId`.
   - Terapkan pengecekan role `admin` dan `developer` di backend sesuai konfirmasi.
6. **Upgrade UI tab `Activity Logs` di `TicketIntegrationHub.tsx`**:
   - Tambahkan filter `level`, `path`, tanggal, `requestId`, panel/modal detail per request, dan tombol ekspor JSON (tetap mematuhi token warna semantik & `lint:colors`).

---

## 8. Poin Konfirmasi Sebelum Implementasi

1. Apakah disetujui memperluas **`ticket_integration_logs`** (tanpa membuat sistem log kedua) seperti rencana di atas?
2. Untuk **`GET /api/tickets/logs`**, apakah aksesnya langsung dibuka bagi **kedua peran `admin` dan `developer`** (tanpa mengubah izin manajemen API Key lainnya)?
3. Untuk **temuan bug #2–#5**, apakah tetap **tidak diubah perilakunya** (hanya dilaporkan & dicatat di log) sesuai aturan *"jangan ubah logika bisnis"*?
